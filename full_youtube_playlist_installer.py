#!/usr/bin/env python3
"""YouTube Ultra Downloader v3.0 - adaptiv Tkinter interfeysi."""
import datetime
import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

import core

TITLE = "YouTube Ultra Downloader v3.0"
LOG_FILE = core.DATA_DIR / "log.txt"
SETTINGS = core.DATA_DIR / "settings.json"
STATUS = {"queued": "Gözləyir", "running": "Yüklənir", "done": "✅ Bitdi",
          "error": "❌ Xəta", "stopped": "Dayandırılıb"}
THEMES = {"light": ("#f5f5f7", "#1d1d1f", "#ffffff"), "dark": ("#202124", "#e8eaed", "#2d2e31")}


def log(text):
    try:
        core.DATA_DIR.mkdir(parents=True, exist_ok=True)
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"[{datetime.datetime.now():%Y-%m-%d %H:%M:%S}] {text}\n")
    except OSError:
        pass


def load_settings():
    try:
        data = json.loads(SETTINGS.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


class App:
    def __init__(self, root):
        self.root = root
        self.manager = core.Manager(log)
        self.ui_queue = queue.Queue()  # arxa plandan GUI-yə
        self.items, self.ytdlp, self.busy, self.layout = {}, None, False, None
        s = load_settings()
        self.url = tk.StringVar()
        self.folder = tk.StringVar(value=s.get("folder") or os.path.expanduser("~/Downloads"))
        self.fmt = tk.StringVar(value=s.get("format", "mp4"))
        self.quality = tk.StringVar(value=s.get("quality", "best"))
        self.workers = tk.StringVar(value=str(s.get("workers", 3)))
        self.dark = tk.BooleanVar(value=s.get("dark", False))
        self.status = tk.StringVar(value="Hazır")

        root.title(TITLE)
        w = min(900, root.winfo_screenwidth() - 40)
        h = min(680, root.winfo_screenheight() - 80)
        root.geometry(f"{w}x{h}")
        root.minsize(420, 460)
        self.build()
        self.apply_theme()
        root.bind("<Configure>", self.on_resize)
        root.protocol("WM_DELETE_WINDOW", self.close)
        self.set_busy(False)
        self.poll()

    def build(self):
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(3, weight=1)

        top = ttk.Frame(self.root, padding=(10, 10, 10, 4))
        top.grid(row=0, column=0, sticky="ew")
        top.columnconfigure(0, weight=1)
        ttk.Label(top, text="Playlist və ya video linki:").grid(row=0, column=0, sticky="w")
        entry = ttk.Entry(top, textvariable=self.url)
        entry.grid(row=1, column=0, sticky="ew", padx=(0, 6))
        entry.bind("<Return>", lambda _e: self.load())
        entry.focus()
        ttk.Button(top, text="📋 Yapışdır", command=self.paste).grid(row=1, column=1)

        opts = ttk.Frame(self.root, padding=(10, 4))
        opts.grid(row=1, column=0, sticky="ew")
        self.option_cells = []
        for label, widget in (
            ("Format", lambda p: ttk.Combobox(p, textvariable=self.fmt, values=core.FORMATS, state="readonly", width=8)),
            ("Keyfiyyət (MP4)", lambda p: ttk.Combobox(p, textvariable=self.quality, values=core.QUALITIES, state="readonly", width=8)),
            ("Paralel (1-10)", lambda p: ttk.Spinbox(p, textvariable=self.workers, from_=1, to=10, width=6)),
        ):
            cell = ttk.Frame(opts)
            ttk.Label(cell, text=label).pack(anchor="w")
            widget(cell).pack(fill="x")
            self.option_cells.append(cell)
        cell = ttk.Frame(opts)
        ttk.Label(cell, text="Qovluq").pack(anchor="w")
        ttk.Button(cell, text="Seç", command=self.choose).pack(side="right", padx=(6, 0))
        ttk.Entry(cell, textvariable=self.folder, width=10).pack(side="left", fill="x", expand=True)
        self.option_cells.append(cell)
        self.opts = opts

        bar = ttk.Frame(self.root, padding=(10, 4))
        bar.grid(row=2, column=0, sticky="ew")
        self.bar = bar
        self.buttons = {}
        for key, text, cmd in (("load", "🔍 Siyahını al", self.load), ("start", "🚀 Yüklə", self.start),
                               ("pause", "⏸ Pauza", self.pause), ("stop", "⛔ Dayandır", self.stop),
                               ("log", "🗒 Log", self.open_log)):
            self.buttons[key] = ttk.Button(bar, text=text, command=cmd)
        self.theme_box = ttk.Checkbutton(bar, text="Tünd rejim", variable=self.dark, command=self.apply_theme)

        table = ttk.Frame(self.root, padding=(10, 4))
        table.grid(row=3, column=0, sticky="nsew")
        table.columnconfigure(0, weight=1)
        table.rowconfigure(0, weight=1)
        self.tree = ttk.Treeview(table, columns=("title", "status", "percent", "speed", "eta"), show="headings")
        for col, text, width in (("title", "Başlıq", 200), ("status", "Status", 100), ("percent", "%", 60),
                                 ("speed", "Sürət", 110), ("eta", "Qalıb", 70)):
            self.tree.heading(col, text=text)
            self.tree.column(col, width=width, minwidth=width if col != "title" else 120,
                             stretch=col == "title", anchor="w" if col == "title" else "center")
        self.tree.grid(row=0, column=0, sticky="nsew")
        scroll = ttk.Scrollbar(table, orient="vertical", command=self.tree.yview)
        scroll.grid(row=0, column=1, sticky="ns")
        self.tree.configure(yscrollcommand=scroll.set)

        bottom = ttk.Frame(self.root, padding=(10, 4, 10, 10))
        bottom.grid(row=4, column=0, sticky="ew")
        bottom.columnconfigure(0, weight=1)
        self.progress = ttk.Progressbar(bottom)
        self.progress.grid(row=0, column=0, sticky="ew")
        ttk.Label(bottom, textvariable=self.status).grid(row=1, column=0, sticky="w", pady=(4, 0))

    def on_resize(self, event):
        if event.widget is not self.root:
            return
        layout = "wide" if event.width >= 760 else "medium" if event.width >= 560 else "narrow"
        if layout == self.layout:
            return
        self.layout = layout
        # Seçimlər: geniş - 1 sıra, orta/dar - 2 sıra
        for i in range(4):
            self.opts.columnconfigure(i, weight=0)
        for i, cell in enumerate(self.option_cells):
            if layout == "wide":
                cell.grid(row=0, column=i, columnspan=1, sticky="ew", padx=4, pady=2)
            elif i < 3:
                cell.grid(row=0, column=i, columnspan=1, sticky="ew", padx=4, pady=2)
            else:
                cell.grid(row=1, column=0, columnspan=3, sticky="ew", padx=4, pady=2)
        for i in ([3] if layout == "wide" else [0, 1, 2]):
            self.opts.columnconfigure(i, weight=1)
        per_row = {"wide": 6, "medium": 3, "narrow": 2}[layout]
        widgets = [*self.buttons.values(), self.theme_box]
        for i in range(6):
            self.bar.columnconfigure(i, weight=1 if i < per_row else 0)
        for i, widget in enumerate(widgets):
            widget.grid(row=i // per_row, column=i % per_row, sticky="ew", padx=3, pady=3)
        self.tree.configure(displaycolumns={
            "wide": ("title", "status", "percent", "speed", "eta"),
            "medium": ("title", "status", "percent", "speed"),
            "narrow": ("title", "status", "percent")}[layout])

    def apply_theme(self):
        bg, fg, field = THEMES["dark" if self.dark.get() else "light"]
        style = ttk.Style()
        style.theme_use("clam")
        style.configure(".", background=bg, foreground=fg, fieldbackground=field, insertcolor=fg)
        style.configure("Treeview", background=field, fieldbackground=field, foreground=fg)
        style.configure("Treeview.Heading", background=bg, foreground=fg)
        style.map("TButton", background=[("active", field)])
        style.map("TCheckbutton", background=[("active", bg)])
        style.map("Treeview", background=[("selected", "#3b76d6")], foreground=[("selected", "#ffffff")])
        for name in ("TCombobox", "TSpinbox"):
            style.map(name, fieldbackground=[("readonly", field)], foreground=[("readonly", fg)])
        self.root.configure(bg=bg)

    def set_busy(self, busy, downloading=False):
        self.busy = busy
        for key in ("load", "start"):
            self.buttons[key].configure(state="disabled" if busy else "normal")
        for key in ("pause", "stop"):
            self.buttons[key].configure(state="normal" if downloading else "disabled")
        self.buttons["pause"].configure(text="⏸ Pauza")

    def paste(self):
        try:
            self.url.set(self.root.clipboard_get().strip())
        except tk.TclError:
            self.status.set("Clipboard boşdur.")

    def choose(self):
        path = filedialog.askdirectory(initialdir=self.folder.get())
        if path:
            self.folder.set(path)

    def load(self, then_start=False):
        url = self.url.get().strip()
        if self.busy:
            return
        if not url.startswith(("http://", "https://")):
            messagebox.showwarning("Link", "Düzgün link daxil edin (https://...).")
            return
        self.set_busy(True)
        self.status.set("Siyahı oxunur...")

        def job():
            try:
                self.ytdlp = self.ytdlp or core.find_ytdlp()
                self.ui_queue.put(("list", url, core.fetch_entries(self.ytdlp, url), then_start))
            except Exception as exc:  # istənilən xəta istifadəçiyə göstərilir
                log(f"Siyahı xətası: {exc}")
                self.ui_queue.put(("fail", str(exc)))

        threading.Thread(target=job, daemon=True).start()

    def show_list(self, url, entries, then_start):
        self.tree.delete(*self.tree.get_children())
        self.items = {}
        self.loaded_url = url
        for n, (title, link) in enumerate(entries, 1):
            iid = str(n)
            self.items[iid] = {"url": link, "status": "queued", "percent": 0.0}
            self.tree.insert("", "end", iid=iid, values=(f"{n}. {title}", STATUS["queued"], "0%", "", ""))
        self.set_busy(False)
        self.update_total()
        if then_start and entries:
            self.start()

    def start(self):
        """Bitməmiş (o cümlədən xətalı) videoları yükləyir."""
        if self.busy:
            return
        if not self.items or self.url.get().strip() != self.loaded_url:
            self.load(then_start=True)
            return
        if shutil.which("ffmpeg") is None:
            messagebox.showerror("ffmpeg", "ffmpeg tapılmadı. README-dəki qurma addımlarına baxın.")
            return
        try:
            workers = int(self.workers.get())
            os.makedirs(self.folder.get(), exist_ok=True)
        except (ValueError, OSError) as exc:
            messagebox.showerror("Xəta", f"Paralel sayı və ya qovluq yanlışdır:\n{exc}")
            return
        jobs = []
        for iid, item in self.items.items():
            if item["status"] != "done":
                number = int(iid) if len(self.items) > 1 else None
                jobs.append((iid, core.build_command(self.ytdlp, item["url"], self.folder.get(),
                                                     self.fmt.get(), self.quality.get(), number)))
        if jobs and self.manager.start(jobs, workers):
            self.set_busy(True, downloading=True)

    def pause(self):
        paused = not self.manager.paused
        self.manager.set_paused(paused)
        self.buttons["pause"].configure(text="▶ Davam et" if paused else "⏸ Pauza")

    def stop(self):
        self.manager.stop()
        for iid, item in self.items.items():
            if item["status"] in ("queued", "running"):
                item["status"] = "stopped"
                self.tree.set(iid, "status", STATUS["stopped"])

    def update_total(self):
        total = len(self.items)
        done = sum(i["status"] == "done" for i in self.items.values())
        errors = sum(i["status"] == "error" for i in self.items.values())
        part = sum(100 if i["status"] == "done" else i["percent"] for i in self.items.values())
        self.progress["value"] = part / total if total else 0
        self.status.set(f"{done}/{total} tamamlandı" + (f", {errors} xəta" if errors else ""))

    def poll(self):
        while not self.ui_queue.empty():
            message = self.ui_queue.get()
            if message[0] == "list":
                self.show_list(*message[1:])
            else:
                self.set_busy(False)
                self.status.set("Xəta")
                messagebox.showerror("Xəta", message[1])
        changed = False
        while not self.manager.events.empty():
            iid, kind, data = self.manager.events.get()
            changed = True
            if kind == "finished":
                self.set_busy(False)
                self.root.bell()
                continue
            item = self.items.get(iid)
            if not item:
                continue
            if kind == "progress":
                item["percent"], speed, eta = data
                self.tree.set(iid, "percent", f"{item['percent']:.0f}%")
                self.tree.set(iid, "speed", speed)
                self.tree.set(iid, "eta", eta)
            else:
                item["status"] = kind
                self.tree.set(iid, "status", STATUS[kind])
                if kind == "done":
                    item["percent"] = 100.0
                    self.tree.set(iid, "percent", "100%")
                    self.tree.set(iid, "eta", "")
        if changed:
            self.update_total()
        self.root.after(150, self.poll)

    def open_log(self):
        log("Log açıldı.")
        try:
            if core.WINDOWS:
                os.startfile(LOG_FILE)
            else:
                subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(LOG_FILE)])
        except OSError as exc:
            messagebox.showerror("Log", f"{LOG_FILE}\n{exc}")

    def close(self):
        if self.manager.active and not messagebox.askokcancel("Çıxış", "Yükləmələr dayandırılsın?"):
            return
        self.manager.stop()
        try:
            core.DATA_DIR.mkdir(parents=True, exist_ok=True)
            SETTINGS.write_text(json.dumps({"folder": self.folder.get(), "format": self.fmt.get(),
                                            "quality": self.quality.get(), "workers": self.workers.get(),
                                            "dark": self.dark.get()}), encoding="utf-8")
        except OSError as exc:
            log(f"Ayarlar saxlanmadı: {exc}")
        self.root.destroy()


def main():
    root = tk.Tk()
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
