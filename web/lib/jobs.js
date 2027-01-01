"use strict";

const { spawn, execFile } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const core = require("./core");
const providers = require("./providers");
const { resolveYtDlp, checkDiskSpace, classifyError } = require("./providers/common");
const zip = require("./zip");
const { DownloadHistory } = require("./history");

const DEFAULT_DOWNLOAD_ROOT = core.getDefaultDownloadRoot();
const FILE_TTL_MS = 30 * 60 * 1000; // 30 minutes (for cleanup of stale queue entries)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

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
    this.cookiesEnabled = opts.cookiesEnabled !== false;
    this.history = opts.history || new DownloadHistory();
    this.queuePausedReason = "";
    this.downloadRoot = downloadRoot;
    try {
      fs.mkdirSync(this.downloadRoot, { recursive: true });
    } catch {
      this.downloadRoot = path.join(os.tmpdir(), "yt_ultra_downloader_web");
      fs.mkdirSync(this.downloadRoot, { recursive: true });
    }
    this.jobs = new Map();
    this.batches = new Map();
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
      platform: job.platform || "youtube",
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
      historyWarning: job.historyWarning || "",
    };
  }

  serializeBatch(batch) {
    return {
      id: batch.id,
      platform: batch.platform,
      zipName: batch.zipName,
      status: batch.status,
      total: batch.jobIds.length,
      readyCount: batch.readyCount,
      errorCount: batch.errorCount,
      summary: batch.summary,
      error: batch.error,
      createdAt: batch.createdAt,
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

    const batches = Array.from(this.batches.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((b) => this.serializeBatch(b));

    return {
      concurrency: this.concurrency,
      downloadRoot: this.downloadRoot,
      queuePausedReason: this.queuePausedReason || "",
      stats: { total, completed, failed, active, avgPercent },
      jobs,
      batches,
    };
  }

  emitJob(job) {
    this.broadcast("job", this.serializeJob(job));
    this.broadcast("stats", this.getSnapshot().stats);
  }

  enqueue(items, options = {}) {
    const opts = core.normalizeOptions(options);
    this.concurrency = opts.concurrency;
    this.queuePausedReason = "";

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

    const disk = checkDiskSpace(targetDir);
    if (!disk.ok) {
      return { error: disk.error, created: [] };
    }

    const maxIndex = items.reduce(
      (max, item, i) => Math.max(max, Number.parseInt(item.index, 10) || i + 1),
      items.length
    );
    const padWidth = String(maxIndex).length >= 2 ? String(maxIndex).length : 2;
    const created = [];
    const baseTime = Date.now();
    const archiveDir = path.join(this.downloadRoot, ".archives");

    const wantsZip = Boolean(options.zip);
    const batchId = wantsZip ? crypto.randomBytes(6).toString("hex") : "";
    const batchJobIds = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const check = providers.validateAnyUrl(item.url);
      if (!check.ok) continue;

      const id = crypto.randomBytes(6).toString("hex");
      const seqNum = Number.parseInt(item.index, 10) || i + 1;
      const prefix = useNumbering && (items.length > 1 || Number.isInteger(Number.parseInt(item.index, 10)))
        ? `${String(seqNum).padStart(padWidth, "0")} -`
        : "";

      const archiveFile = options.useArchive !== false
        ? path.join(archiveDir, `${check.platform}_archive.txt`)
        : "";
      if (archiveFile) {
        try {
          fs.mkdirSync(archiveDir, { recursive: true });
        } catch {
          /* ignore */
        }
      }

      const job = {
        id,
        batchId,
        platform: check.platform,
        index: seqNum,
        prefix,
        videoId: String(item.id || id),
        title: String(item.title || `${check.provider.label} Media`),
        author: String(item.channel || options.username || ""),
        url: check.url,
        thumbnail: typeof item.thumbnail === "string" ? item.thumbnail : "",
        duration: String(item.duration || ""),
        format: opts.format,
        quality: opts.quality,
        audioBitrate: options.audioBitrate || "192",
        cutStart: typeof options.cutStart === "string" ? options.cutStart : "",
        cutEnd: typeof options.cutEnd === "string" ? options.cutEnd : "",
        subtitlesEnabled: options.subtitlesEnabled === true,
        subtitleLanguage: typeof options.subtitleLanguage === "string" ? options.subtitleLanguage : "all",
        subtitleMode: options.subtitleMode === "embed" ? "embed" : "srt",
        cookiesFile: this.cookiesEnabled ? (options.cookiesFile || "") : "",
        cookiesFromBrowser: this.cookiesEnabled ? (options.cookiesFromBrowser || "") : "",
        archiveFile,
        mediaType: item.mediaType || check.type || "video",
        status: "queued",
        percent: 0,
        size: "",
        speed: "",
        eta: "",
        error: "",
        retries: 0,
        maxRetries: 3,
        dir: targetDir,
        filePath: "",
        finalFilePath: "",
        fileName: "",
        fileSize: 0,
        createdAt: baseTime + i,
        finishedAt: null,
      };

      this.jobs.set(id, job);
      created.push(this.serializeJob(job));
      if (batchId) batchJobIds.push(id);
    }

    if (batchId && batchJobIds.length) {
      const firstPlatform = created[0].platform || options.platform || "media";
      const zipName = zip.buildZipName(
        firstPlatform,
        options.username || "export",
        options.section || (opts.format === "mp3" ? "mp3" : "media")
      );
      const batch = {
        id: batchId,
        platform: firstPlatform,
        zipName,
        zipPath: path.join(this.downloadRoot, zipName),
        jobIds: batchJobIds,
        status: "downloading",
        readyCount: 0,
        errorCount: 0,
        summary: "",
        error: "",
        createdAt: baseTime,
      };
      this.batches.set(batchId, batch);
      this.broadcast("batch", this.serializeBatch(batch));
    }

    this.broadcast("snapshot", this.getSnapshot());
    this.pump();
    return created;
  }

  pump() {
    if (this.queuePausedReason) return;
    let running = 0;
    let runningIg = 0;
    let runningTt = 0;
    for (const j of this.jobs.values()) {
      if (j.status === "downloading" || j.status === "paused") {
        running++;
        if (j.platform === "instagram") runningIg++;
        if (j.platform === "tiktok") runningTt++;
      }
    }
    if (running >= this.concurrency) return;

    for (const job of this.jobs.values()) {
      if (running >= this.concurrency) break;
      if (job.status !== "queued") continue;
      if (job.platform === "instagram" && runningIg >= 1) continue;
      if (job.platform === "tiktok" && runningTt >= 3) continue;
      running++;
      if (job.platform === "instagram") runningIg++;
      if (job.platform === "tiktok") runningTt++;
      this.startJob(job);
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

    const provider = providers.getProvider(job.platform) || providers.resolveProvider(job.url);
    if (!provider) {
      job.status = "error";
      job.error = "Dəstəklənməyən platforma.";
      job.finishedAt = Date.now();
      this.emitJob(job);
      this.pump();
      return;
    }

    let cmdSpec;
    try {
      cmdSpec = provider.buildDownload(job, {
        format: job.format,
        quality: job.quality,
        audioBitrate: job.audioBitrate,
        outputDir: job.workDir,
        prefix: job.prefix || "",
        cookiesEnabled: this.cookiesEnabled,
        cookiesFile: job.cookiesFile,
        cookiesFromBrowser: job.cookiesFromBrowser,
        archiveFile: job.archiveFile,
        cutStart: job.cutStart,
        cutEnd: job.cutEnd,
        subtitlesEnabled: job.subtitlesEnabled,
        subtitleLanguage: job.subtitleLanguage,
        subtitleMode: job.subtitleMode,
      });
    } catch (err) {
      job.status = "error";
      job.error = err.message || "Yükləmə parametrləri düzgün deyil.";
      job.finishedAt = Date.now();
      this.emitJob(job);
      this.pump();
      return;
    }

    let child;
    try {
      child = spawn(cmdSpec.bin, cmdSpec.args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      job.status = "error";
      job.error = `${cmdSpec.tool} başladılmadı: ${err.message}`;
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
        const parsed = provider.parseProgress(line);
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
        const errInfo = classifyError(lastErrLine);
        if (errInfo.pauseQueue) {
          job.status = "error";
          job.error = errInfo.message;
          this.queuePausedReason = errInfo.message;
          this.broadcast("queue_paused", { reason: errInfo.message });
        } else if (
          job.retries < (job.maxRetries || 3) &&
          errInfo.code === "UNKNOWN" &&
          !/unsupported|not found|404/i.test(lastErrLine)
        ) {
          job.retries += 1;
          const delayMs = Math.min(16000, Math.pow(2, job.retries) * 1000);
          job.status = "queued";
          job.speed = `Yenidən cəhd (${job.retries}/${job.maxRetries || 3})…`;
          job.error = "";
          this.emitJob(job);
          setTimeout(() => this.pump(), delayMs);
          return;
        } else {
          job.status = "error";
          job.error =
            errInfo.message ||
            lastErrLine ||
            (signal ? `Proses dayandırıldı (${signal})` : `${cmdSpec.tool} xəta kodu: ${code}`);
        }
      }
      job.finishedAt = Date.now();
      if (job.status === "completed") {
        try {
          job.historyEntryId = this.history.record(job).id;
        } catch (err) {
          job.historyWarning = `Tarixçəyə yazılmadı: ${err.message}`;
          this.broadcast("history_error", { message: job.historyWarning });
        }
      }
      this.emitJob(job);
      if (job.batchId) {
        this.checkBatchCompletion(job.batchId);
      }
      this.pump();
    });
  }

  async checkBatchCompletion(batchId) {
    const batch = this.batches.get(batchId);
    if (!batch || batch.status === "zipping") return;
    const jobs = batch.jobIds.map((id) => this.jobs.get(id)).filter(Boolean);
    const allDone = jobs.every((j) => j.status === "completed" || j.status === "error" || j.status === "cancelled");
    if (!allDone) return;

    batch.status = "zipping";
    batch.summary = "ZIP hazırlanır…";
    this.broadcast("batch", this.serializeBatch(batch));

    const manifest = [];
    const zipEntries = [];
    let readyCount = 0;
    let errorCount = 0;

    for (const j of jobs) {
      if (j.status === "completed" && j.filePath && fs.existsSync(j.filePath)) {
        readyCount++;
        const folder = zip.categorizeMediaFolder(j.filePath);
        const relName = `${folder}/${j.fileName || path.basename(j.filePath)}`;
        zipEntries.push({ zipPath: relName, filePath: j.filePath });
        manifest.push({
          originalUrl: j.url,
          author: j.author || "",
          date: new Date(j.finishedAt || Date.now()).toISOString(),
          fileName: relName,
          status: "completed",
          errorReason: "",
        });
      } else {
        errorCount++;
        manifest.push({
          originalUrl: j.url,
          author: j.author || "",
          date: new Date(j.finishedAt || Date.now()).toISOString(),
          fileName: "",
          status: j.status,
          errorReason: j.error || "Yüklənmədi",
        });
      }
    }

    zipEntries.push({
      zipPath: "manifest.json",
      buffer: Buffer.from(JSON.stringify(manifest, null, 2), "utf8"),
    });

    try {
      await zip.createStreamingZip(batch.zipPath, zipEntries);
      batch.status = "completed";
      batch.readyCount = readyCount;
      batch.errorCount = errorCount;
      batch.summary = errorCount
        ? `${readyCount}/${jobs.length} hazır, ${errorCount} xəta`
        : `${readyCount}/${jobs.length} hazır`;
    } catch (err) {
      batch.status = "error";
      batch.error = err.message;
      batch.summary = `ZIP xətası: ${err.message}`;
    }
    this.broadcast("batch", this.serializeBatch(batch));
  }

  getBatchFile(batchId) {
    const batch = this.batches.get(batchId);
    if (!batch || batch.status !== "completed" || !batch.zipPath) return null;
    if (!fs.existsSync(batch.zipPath)) return null;
    return { filePath: batch.zipPath, fileName: batch.zipName };
  }

  retryBatchFailed(batchId) {
    const batch = this.batches.get(batchId);
    if (!batch) return false;
    let retried = 0;
    for (const id of batch.jobIds) {
      const j = this.jobs.get(id);
      if (j && (j.status === "error" || j.status === "cancelled")) {
        j.status = "queued";
        j.error = "";
        j.retries = 0;
        j.percent = 0;
        retried++;
        this.emitJob(j);
      }
    }
    if (retried > 0) {
      batch.status = "downloading";
      batch.summary = "";
      this.broadcast("batch", this.serializeBatch(batch));
      this.pump();
      return true;
    }
    return false;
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

  async fetchInfo(rawUrl, options = {}) {
    const check = providers.validateAnyUrl(rawUrl);
    if (!check.ok) {
      throw new Error(check.error);
    }
    return check.provider.list(check.url, {
      ...options,
      cookiesEnabled: this.cookiesEnabled,
    });
  }
}

module.exports = { JobManager, checkBinary, resolveYtDlp };
