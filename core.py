"""GUI-dən asılı olmayan məntiq: yt-dlp, növbə və yükləmə."""
import json
import os
import queue
import shutil
import signal
import subprocess
import sys
import threading
import urllib.request
from pathlib import Path

WINDOWS = os.name == "nt"
APP_DIR = Path(__file__).resolve().parent
DATA_DIR = Path.home() / ".yt_ultra_downloader"
FORMATS = ("mp4", "mp3", "wav")
QUALITIES = ("best", "1080", "720", "480")
MARK = "PROGRESS|"
# Pəncərəsiz rejim (Windows) və ayrıca proses qrupu (ffmpeg-i də dayandırmaq üçün)
POPEN_KW = {"creationflags": 0x08000000} if WINDOWS else {"start_new_session": True}


def find_ytdlp():
    """PATH, proqram qovluğu və ya data qovluğu; tapılmasa rəsmi buraxılışdan endirir."""
    name = "yt-dlp.exe" if WINDOWS else "yt-dlp"
    for path in (shutil.which("yt-dlp"), APP_DIR / name, DATA_DIR / name):
        if path and Path(path).is_file():
            return str(path)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    target, part = DATA_DIR / name, DATA_DIR / (name + ".tmp")
    asset = "yt-dlp.exe" if WINDOWS else "yt-dlp_macos" if sys.platform == "darwin" else "yt-dlp"
    urllib.request.urlretrieve(f"https://github.com/yt-dlp/yt-dlp/releases/latest/download/{asset}", part)
    part.chmod(0o755)
    part.replace(target)
    return str(target)


def parse_entries(info, url):
    """yt-dlp -J nəticəsini [(başlıq, url)] siyahısına çevirir."""
    if "entries" not in info:
        return [(info.get("title") or "Video", url)]
    result = []
    for n, e in enumerate(info["entries"] or [], 1):
        if not e:
            continue
        link = e.get("url") or (e.get("id") and f"https://www.youtube.com/watch?v={e['id']}")
        if link:
            result.append((e.get("title") or f"Video {n}", link))
    return result


def fetch_entries(ytdlp, url):
    run = subprocess.run([ytdlp, "-J", "--flat-playlist", "--", url], capture_output=True,
                         encoding="utf-8", errors="replace", timeout=180, **POPEN_KW)
    if run.returncode != 0:
        raise RuntimeError(run.stderr.strip()[-600:] or "yt-dlp xətası")
    return parse_entries(json.loads(run.stdout), url)


def build_command(ytdlp, url, folder, fmt, quality="best", number=None):
    prefix = f"{number:03d} - " if number else ""
    # Qovluq adındakı % işarəsi şablon kimi oxunmasın
    template = os.path.join(folder.replace("%", "%%"), prefix + "%(title).180B.%(ext)s")
    cmd = [ytdlp, "--newline", "--no-playlist", "--progress", "--progress-template",
           "download:" + MARK + "%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
           "-o", template]
    if fmt == "mp4":
        limit = "" if quality == "best" else f"[height<={quality}]"
        cmd += ["-f", f"bv*{limit}[ext=mp4]+ba[ext=m4a]/b{limit}[ext=mp4]/bv*{limit}+ba/b{limit}",
                "--merge-output-format", "mp4", "--remux-video", "mp4", "--embed-metadata"]
    else:
        cmd += ["-f", "ba/b", "-x", "--audio-format", fmt, "--audio-quality", "0", "--embed-metadata"]
    return cmd + ["--", url]


def parse_progress(line):
    """(faiz, sürət, qalan vaxt) və ya None."""
    if not line.startswith(MARK):
        return None
    try:
        pct, speed, eta = (p.strip() for p in line[len(MARK):].split("|"))
        return float(pct.rstrip("%")), speed, eta
    except ValueError:
        return None


def kill_tree(proc):
    if proc.poll() is not None:
        return
    try:
        if WINDOWS:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True, **POPEN_KW)
        else:
            os.killpg(proc.pid, signal.SIGTERM)
    except OSError:
        proc.kill()
    proc.interrupted = True


class Manager:
    """İşçi thread-lər. GUI-yə toxunmur, yalnız events növbəsinə yazır.

    Pauza gedən prosesləri dayandırıb işi növbəyə qaytarır;
    davam edəndə yt-dlp .part faylından davam edir.
    """

    def __init__(self, log=print):
        self.events = queue.Queue()
        self.log = log
        self.cond = threading.Condition()
        self.jobs, self.procs = [], {}
        self.paused = self.stopped = False
        self.active = 0

    def start(self, jobs, workers):
        """jobs: [(id, komanda)]"""
        with self.cond:
            if self.active:
                return False
            self.jobs, self.paused, self.stopped = list(jobs), False, False
            self.active = max(1, min(workers, 10, len(self.jobs)))
            count = self.active
        for _ in range(count):
            threading.Thread(target=self._worker, daemon=True).start()
        return True

    def set_paused(self, value):
        with self.cond:
            self.paused = value
            if value:
                for proc in self.procs.values():
                    kill_tree(proc)
            self.cond.notify_all()

    def stop(self):
        with self.cond:
            self.stopped, self.paused, self.jobs = True, False, []
            for proc in self.procs.values():
                kill_tree(proc)
            self.cond.notify_all()

    def _worker(self):
        try:
            while True:
                with self.cond:
                    while self.paused:
                        self.cond.wait()
                    if self.stopped or not self.jobs:
                        return
                    job_id, cmd = self.jobs.pop(0)
                    try:
                        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                                encoding="utf-8", errors="replace", **POPEN_KW)
                    except OSError as exc:
                        self.log(f"Başlamadı: {exc}")
                        self.events.put((job_id, "error", None))
                        continue
                    self.procs[job_id] = proc
                self.events.put((job_id, "running", None))
                self._follow(job_id, cmd, proc)
        finally:
            with self.cond:
                self.active -= 1
                if not self.active:
                    self.events.put((None, "finished", None))

    def _follow(self, job_id, cmd, proc):
        with proc:
            for line in proc.stdout:
                progress = parse_progress(line)
                if progress:
                    self.events.put((job_id, "progress", progress))
                elif "ERROR" in line:
                    self.log(line.strip())
        with self.cond:
            self.procs.pop(job_id, None)
            if proc.returncode == 0:
                status = "done"
            elif self.stopped:
                status = "stopped"
            elif getattr(proc, "interrupted", False):
                status = "queued"
                self.jobs.insert(0, (job_id, cmd))
            else:
                status = "error"
        self.events.put((job_id, status, None))
