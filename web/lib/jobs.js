"use strict";

const { spawn, execFile } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const core = require("./core");

const DEFAULT_DOWNLOAD_ROOT = path.join(os.homedir(), "Downloads", "YouTube Ultra");
const FILE_TTL_MS = 30 * 60 * 1000; // 30 minutes (for cleanup of stale queue entries)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

function resolveYtDlp() {
  const ext = process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp";
  const localBin = path.join(__dirname, "..", "bin", ext);
  try {
    if (fs.existsSync(localBin) && fs.statSync(localBin).isFile()) {
      return localBin;
    }
  } catch {
    /* ignore */
  }
  return "yt-dlp";
}

function checkBinary(name, args = ["--version"]) {
  return new Promise((resolve) => {
    execFile(name, args, { timeout: 4000 }, (err, stdout) => {
      if (err) {
        resolve({ ok: false, version: "" });
        return;
      }
      const firstLine = String(stdout || "").split(/\r?\n/)[0].trim();
      resolve({ ok: true, version: firstLine });
    });
  });
}

class JobManager {
  constructor(downloadRoot = DEFAULT_DOWNLOAD_ROOT, opts = {}) {
    this.platform = opts.platform || process.platform;
    this.downloadRoot = downloadRoot;
    try {
      fs.mkdirSync(this.downloadRoot, { recursive: true });
    } catch {
      this.downloadRoot = path.join(os.tmpdir(), "yt_ultra_downloader_web");
      fs.mkdirSync(this.downloadRoot, { recursive: true });
    }
    this.jobs = new Map();
    this.processes = new Map();
    this.concurrency = 2;
    this.sseClients = new Set();
    this.cleanupTimer = setInterval(() => this.cleanupExpired(), CLEANUP_INTERVAL_MS);
    if (this.cleanupTimer.unref) this.cleanupTimer.unref();
  }

  setDownloadRoot(rawDir) {
    const check = core.resolveOutputDir(rawDir, this.downloadRoot);
    if (!check.ok) return check;
    try {
      fs.mkdirSync(check.dir, { recursive: true });
      this.downloadRoot = check.dir;
      return { ok: true, dir: this.downloadRoot };
    } catch (err) {
      return { ok: false, error: `Qovluq yaradılmadı: ${err.message}` };
    }
  }

  addSseClient(res) {
    this.sseClients.add(res);
    this.sendSnapshotTo(res);
  }

  removeSseClient(res) {
    this.sseClients.delete(res);
  }

  broadcast(event, payload) {
    const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of this.sseClients) {
      try {
        res.write(msg);
      } catch {
        this.sseClients.delete(res);
      }
    }
  }

  sendSnapshotTo(res) {
    try {
      res.write(`event: snapshot\ndata: ${JSON.stringify(this.getSnapshot())}\n\n`);
    } catch {
      this.sseClients.delete(res);
    }
  }

  serializeJob(job) {
    return {
      id: job.id,
      videoId: job.videoId,
      title: job.title,
      url: job.url,
      thumbnail: job.thumbnail,
      duration: job.duration,
      format: job.format,
      quality: job.quality,
      status: job.status,
      percent: job.percent,
      size: job.size,
      speed: job.speed,
      eta: job.eta,
      error: job.error,
      fileName: job.fileName,
      fileSize: job.fileSize,
      index: job.index || null,
      prefix: job.prefix || "",
      dir: job.dir,
      createdAt: job.createdAt,
      finishedAt: job.finishedAt,
    };
  }

  getSnapshot() {
    const jobs = Array.from(this.jobs.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((j) => this.serializeJob(j));

    const total = jobs.length;
    const completed = jobs.filter((j) => j.status === "completed").length;
    const failed = jobs.filter((j) => j.status === "error").length;
    const active = jobs.filter((j) => j.status === "downloading" || j.status === "paused").length;
    const avgPercent = total
      ? Math.round(
          jobs.reduce((sum, j) => sum + (j.status === "completed" ? 100 : j.percent), 0) / total
        )
      : 0;

    return {
      concurrency: this.concurrency,
      downloadRoot: this.downloadRoot,
      stats: { total, completed, failed, active, avgPercent },
      jobs,
    };
  }

  emitJob(job) {
    this.broadcast("job", this.serializeJob(job));
    this.broadcast("stats", this.getSnapshot().stats);
  }

  enqueue(items, options = {}) {
    const opts = core.normalizeOptions(options);
    this.concurrency = opts.concurrency;

    if (options.outputDir) {
      const dirRes = this.setDownloadRoot(options.outputDir);
      if (!dirRes.ok) {
        return { error: dirRes.error, created: [] };
      }
    }

    const useNumbering = options.numberPrefix !== false;
    const rawPlaylistTitle = typeof options.playlistTitle === "string" ? options.playlistTitle.trim() : "";
    const targetDir = rawPlaylistTitle && items.length > 1
      ? path.join(this.downloadRoot, core.sanitizeFilename(rawPlaylistTitle, "Playlist"))
      : this.downloadRoot;
    fs.mkdirSync(targetDir, { recursive: true });

    const maxIndex = items.reduce(
      (max, item, i) => Math.max(max, Number.parseInt(item.index, 10) || i + 1),
      items.length
    );
    const padWidth = String(maxIndex).length >= 2 ? String(maxIndex).length : 2;
    const created = [];
    const baseTime = Date.now();

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const check = core.validateYouTubeUrl(item.url);
      if (!check.ok) continue;

      const id = crypto.randomBytes(6).toString("hex");
      const seqNum = Number.parseInt(item.index, 10) || i + 1;
      const prefix = useNumbering && (items.length > 1 || Number.isInteger(Number.parseInt(item.index, 10)))
        ? `${String(seqNum).padStart(padWidth, "0")} -`
        : "";

      const job = {
        id,
        index: seqNum,
        prefix,
        videoId: String(item.id || id),
        title: String(item.title || "YouTube Video"),
        url: check.url,
        thumbnail: typeof item.thumbnail === "string" ? item.thumbnail : "",
        duration: String(item.duration || ""),
        format: opts.format,
        quality: opts.quality,
        status: "queued",
        percent: 0,
        size: "",
        speed: "",
        eta: "",
        error: "",
        dir: targetDir,
        filePath: "",
        fileName: "",
        fileSize: 0,
        createdAt: baseTime + i,
        finishedAt: null,
      };

      this.jobs.set(id, job);
      created.push(this.serializeJob(job));
    }

    this.broadcast("snapshot", this.getSnapshot());
    this.pump();
    return created;
  }

  pump() {
    let running = 0;
    for (const j of this.jobs.values()) {
      if (j.status === "downloading" || j.status === "paused") running++;
    }
    if (running >= this.concurrency) return;

    for (const job of this.jobs.values()) {
      if (running >= this.concurrency) break;
      if (job.status === "queued") {
        running++;
        this.startJob(job);
      }
    }
  }

  startJob(job) {
    job.status = "downloading";
    job.error = "";
    job.speed = "";
    job.eta = "";
    if (!job.workDir) {
      job.workDir = path.join(job.dir, `.job-${job.id}`);
    }
    fs.mkdirSync(job.workDir, { recursive: true });
    this.emitJob(job);

    const args = core.buildDownloadArgs({
      url: job.url,
      format: job.format,
      quality: job.quality,
      outputDir: job.workDir,
      title: job.title,
      prefix: job.prefix || "",
    });

    const ytBin = resolveYtDlp();
    let child;
    try {
      child = spawn(ytBin, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      job.status = "error";
      job.error = `yt-dlp başladılmadı: ${err.message}`;
      job.finishedAt = Date.now();
      this.emitJob(job);
      this.pump();
      return;
    }

    this.processes.set(job.id, child);
    let lastErrLine = "";
    let buf = "";

    const handleText = (chunk) => {
      buf += chunk.toString("utf8");
      const lines = buf.split(/\r?\n|\r/);
      buf = lines.pop() || "";
      for (const line of lines) {
        const parsed = core.parseProgressLine(line);
        if (!parsed) continue;
        if (parsed.type === "progress") {
          job.percent = parsed.percent;
          job.size = parsed.size;
          job.speed = parsed.speed;
          job.eta = parsed.eta;
          this.emitJob(job);
        } else if (parsed.type === "file") {
          if (parsed.final) {
            job.finalFilePath = parsed.filePath;
          }
          job.filePath = parsed.filePath;
        }
      }
    };

    child.stdout.on("data", handleText);
    child.stderr.on("data", (chunk) => {
      const txt = chunk.toString("utf8").trim();
      if (txt) lastErrLine = txt.split(/\r?\n/).pop().slice(0, 240);
    });

    child.on("close", (code, signal) => {
      this.processes.delete(job.id);
      if (job.status === "paused") {
        this.emitJob(job);
        return;
      }
      if (job.status === "cancelled") {
        this.cleanupWorkDir(job);
        job.finishedAt = Date.now();
        this.emitJob(job);
        this.pump();
        return;
      }

      if (code === 0) {
        const finalFile = this.locateOutputFile(job);
        if (finalFile) {
          const movedFile = this.moveFromWorkDir(job, finalFile);
          const stat = fs.statSync(movedFile);
          job.filePath = movedFile;
          job.fileName = path.basename(movedFile);
          job.fileSize = stat.size;
          job.percent = 100;
          job.speed = "";
          job.eta = "";
          job.status = "completed";
        } else {
          job.status = "error";
          job.error = "Yükləmə bitdi, amma çıxış faylı tapılmadı.";
        }
      } else {
        job.status = "error";
        job.error =
          lastErrLine || (signal ? `Proses dayandırıldı (${signal})` : `yt-dlp xəta kodu: ${code}`);
      }
      job.finishedAt = Date.now();
      this.emitJob(job);
      this.pump();
    });
  }

  cleanupWorkDir(job) {
    if (!job.workDir) return;
    try {
      fs.rmSync(job.workDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  moveFromWorkDir(job, filePath) {
    if (!job.workDir || !filePath.startsWith(job.workDir + path.sep)) {
      return filePath;
    }
    const baseName = path.basename(filePath);
    let destPath = path.join(job.dir, baseName);
    if (fs.existsSync(destPath)) {
      const ext = path.extname(baseName);
      const stem = path.basename(baseName, ext);
      destPath = path.join(job.dir, `${stem} (${job.id.slice(0, 4)})${ext}`);
    }
    try {
      fs.renameSync(filePath, destPath);
    } catch {
      fs.copyFileSync(filePath, destPath);
      fs.unlinkSync(filePath);
    }
    this.cleanupWorkDir(job);
    return destPath;
  }

  locateOutputFile(job) {
    for (const candidate of [job.finalFilePath, job.filePath]) {
      if (candidate && fs.existsSync(candidate) && !candidate.endsWith(".part") && !candidate.endsWith(".ytdl")) {
        try {
          if (fs.statSync(candidate).isFile()) return candidate;
        } catch {
          /* ignore */
        }
      }
    }
    if (!job.workDir || !fs.existsSync(job.workDir)) {
      return "";
    }
    try {
      const files = fs
        .readdirSync(job.workDir)
        .filter((f) => !f.endsWith(".part") && !f.endsWith(".ytdl"))
        .map((f) => path.join(job.workDir, f))
        .filter((p) => fs.statSync(p).isFile());
      if (!files.length) return "";
      files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      return files[0];
    } catch {
      return "";
    }
  }

  pauseJob(id) {
    const job = this.jobs.get(id);
    if (!job || job.status !== "downloading") return false;
    const child = this.processes.get(id);
    if (!child) return false;
    if (this.platform === "win32") {
      job.status = "paused";
      job.speed = "Pauzada";
      job.eta = "";
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    } else {
      try {
        child.kill("SIGSTOP");
        job.status = "paused";
        job.speed = "Pauzada";
        job.eta = "";
      } catch {
        return false;
      }
    }
    this.emitJob(job);
    return true;
  }

  resumeJob(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (job.status === "paused") {
      const child = this.processes.get(id);
      if (child) {
        try {
          child.kill("SIGCONT");
          job.status = "downloading";
          job.speed = "";
          this.emitJob(job);
          return true;
        } catch {
          return false;
        }
      }
      // Windows (or exited process): re-queue to resume from .part via --continue
      job.status = "queued";
      job.speed = "";
      job.eta = "";
      this.emitJob(job);
      this.pump();
      return true;
    }
    if (job.status === "cancelled" || job.status === "error") {
      job.status = "queued";
      job.error = "";
      this.emitJob(job);
      this.pump();
      return true;
    }
    return false;
  }

  cancelJob(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (job.status === "completed") return false;
    job.status = "cancelled";
    job.speed = "";
    job.eta = "";
    const child = this.processes.get(id);
    if (child) {
      try {
        child.kill("SIGCONT");
      } catch {
        /* ignore */
      }
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }
    this.emitJob(job);
    this.pump();
    return true;
  }

  retryJob(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (job.status !== "error" && job.status !== "cancelled") return false;
    job.status = "queued";
    job.error = "";
    job.percent = 0;
    job.speed = "";
    job.eta = "";
    this.emitJob(job);
    this.pump();
    return true;
  }

  deleteJob(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    this.cancelJob(id);
    this.jobs.delete(id);
    this.broadcast("snapshot", this.getSnapshot());
    return true;
  }

  clearFinished() {
    for (const [id, job] of Array.from(this.jobs.entries())) {
      if (job.status === "completed" || job.status === "cancelled" || job.status === "error") {
        this.jobs.delete(id);
      }
    }
    this.broadcast("snapshot", this.getSnapshot());
  }

  getDownloadFile(id) {
    const job = this.jobs.get(id);
    if (!job || job.status !== "completed" || !job.filePath) return null;
    if (!fs.existsSync(job.filePath)) return null;
    return { filePath: job.filePath, fileName: job.fileName || path.basename(job.filePath) };
  }

  cleanupExpired() {
    // Keep downloaded files safe inside the user's target folder.
    // Only clear stale finished entries older than 6 hours from the UI list.
    const now = Date.now();
    const maxAge = 6 * 60 * 60 * 1000;
    let changed = false;
    for (const [id, job] of Array.from(this.jobs.entries())) {
      if (job.finishedAt && now - job.finishedAt > maxAge) {
        this.jobs.delete(id);
        changed = true;
      }
    }
    if (changed) this.broadcast("snapshot", this.getSnapshot());
  }

  fetchInfo(rawUrl) {
    return new Promise((resolve, reject) => {
      const check = core.validateYouTubeUrl(rawUrl);
      if (!check.ok) {
        reject(new Error(check.error));
        return;
      }
      const args = core.buildFetchArgs(check.url);
      const ytBin = resolveYtDlp();
      execFile(ytBin, args, { maxBuffer: 25 * 1024 * 1024, timeout: 60000 }, (err, stdout, stderr) => {
        if (err && !stdout) {
          const msg = String(stderr || err.message).split(/\r?\n/).filter(Boolean).pop() || "Məlumat alınmadı.";
          reject(new Error(msg));
          return;
        }
        try {
          resolve(core.parsePlaylistJson(stdout, check.url));
        } catch (parseErr) {
          reject(new Error(`Playlist məlumatı oxunmadı: ${parseErr.message}`));
        }
      });
    });
  }
}

module.exports = { JobManager, checkBinary, resolveYtDlp };
