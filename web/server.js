"use strict";

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn, execFile } = require("node:child_process");
const core = require("./lib/core");
const providers = require("./lib/providers");
const converter = require("./lib/converter");
const whatsapp = require("./lib/whatsapp");
const { resolveYtDlp, resolveGalleryDl } = require("./lib/providers/common");
const { JobManager, checkBinary } = require("./lib/jobs");
const { version } = require("./package.json");

const PORT = Number.parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function isLoopbackBindHost(bindHost = HOST) {
  return LOOPBACK_HOSTS.has(String(bindHost || "").trim().toLowerCase());
}

const COOKIE_FEATURES_ENABLED = isLoopbackBindHost(HOST);

function validateRequestSecurity(req, { bindHost = HOST, port = PORT, pathname = "/" } = {}) {
  const rawHost = String(req.headers.host || "").trim().toLowerCase();
  if (!rawHost) {
    return { ok: false, status: 403, error: "Host başlığı tələb olunur." };
  }

  const loopback = isLoopbackBindHost(bindHost);
  const allowedLoopback = new Set([
    `127.0.0.1:${port}`,
    `localhost:${port}`,
    `[::1]:${port}`,
  ]);

  if (loopback && !allowedLoopback.has(rawHost)) {
    return { ok: false, status: 403, error: "İcazəsiz Host başlığı (DNS rebinding qoruması)." };
  }

  const originHeader = req.headers.origin;
  if (originHeader !== undefined) {
    let originUrl;
    try {
      originUrl = new URL(String(originHeader));
    } catch {
      return { ok: false, status: 403, error: "Yanlış Origin başlığı." };
    }
    if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
      return { ok: false, status: 403, error: "İcazəsiz Origin protokolu." };
    }
    const originHost = originUrl.host.toLowerCase();
    if (loopback ? !allowedLoopback.has(originHost) : originHost !== rawHost) {
      return { ok: false, status: 403, error: "Xarici Origin bloklandı (CSRF qoruması)." };
    }
  }

  const method = String(req.method || "GET").toUpperCase();
  if (method === "POST") {
    const ct = String(req.headers["content-type"] || "")
      .toLowerCase()
      .split(";")[0]
      .trim();
    const allowMultipart = (
      pathname === "/api/convert" ||
      pathname === "/api/cut" ||
      pathname === "/api/whatsapp/status" ||
      pathname === "/api/whatsapp/sticker" ||
      pathname === "/api/whatsapp/voice"
    ) && ct === "multipart/form-data";
    if (!allowMultipart && ct !== "application/json") {
      return {
        ok: false,
        status: 415,
        error: "POST sorğuları üçün Content-Type: application/json tələb olunur.",
      };
    }
  }

  return { ok: true };
}

const manager = new JobManager(undefined, { cookiesEnabled: COOKIE_FEATURES_ENABLED });
const whatsappBatches = new Map();
const cutOutputs = new Map();
let activeConversions = 0;

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Sorğu ölçüsü çox böyükdür."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Yanlış JSON formatı."));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const resolved = path.resolve(PUBLIC_DIR, rel);
  if (resolved !== PUBLIC_DIR && !resolved.startsWith(PUBLIC_DIR + path.sep)) {
    sendJson(res, 403, { error: "Giriş qadağandır." });
    return;
  }
  fs.stat(resolved, (err, stat) => {
    if (err || !stat.isFile()) {
      sendJson(res, 404, { error: "Səhifə tapılmadı." });
      return;
    }
    res.writeHead(200, {
      "Content-Type": core.getMimeType(resolved),
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(resolved).pipe(res);
  });
}

function pickFolderNative(startDir) {
  return new Promise((resolve, reject) => {
    const safeStart = startDir && fs.existsSync(startDir) ? startDir : os.homedir();

    const tryCmds =
      process.platform === "darwin"
        ? [["osascript", ["-e", 'POSIX path of (choose folder with prompt "Hədəf qovluğu seçin")']]]
        : process.platform === "win32"
          ? [
              [
                "powershell",
                [
                  "-NoProfile",
                  "-Command",
                  "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description = 'Hədəf qovluğu seçin'; if ($f.ShowDialog() -eq 'OK') { $f.SelectedPath }",
                ],
              ],
            ]
          : [
              ["zenity", ["--file-selection", "--directory", "--title=Hədəf qovluğu seçin", `--filename=${safeStart}${path.sep}`]],
              ["kdialog", ["--getexistingdirectory", safeStart, "--title", "Hədəf qovluğu seçin"]],
              [
                "python3",
                [
                  "-c",
                  "import sys, tkinter as tk; from tkinter import filedialog; r = tk.Tk(); r.withdraw(); r.attributes('-topmost', True); p = filedialog.askdirectory(title='Hədəf qovluğu seçin', initialdir=sys.argv[1]); r.destroy(); print(p or '')",
                  safeStart,
                ],
              ],
            ];

    let i = 0;
    const next = () => {
      if (i >= tryCmds.length) {
        reject(new Error("Bu sistemdə qovluq seçmə pəncərəsi tapılmadı. Yolu əl ilə yazın."));
        return;
      }
      const [cmd, args] = tryCmds[i++];
      execFile(cmd, args, { timeout: 120000 }, (err, stdout) => {
        if (err) {
          // User cancelled dialog (exit code 1 for zenity/kdialog)
          if (err.code === 1 && (cmd === "zenity" || cmd === "kdialog" || cmd === "osascript")) {
            resolve({ cancelled: true, dir: "" });
            return;
          }
          // Missing tool (ENOENT) or runtime issue — try next fallback
          next();
          return;
        }
        const chosen = String(stdout || "").trim();
        if (!chosen) {
          resolve({ cancelled: true, dir: "" });
          return;
        }
        resolve({ cancelled: false, dir: chosen });
      });
    };
    next();
  });
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method || "GET";

  if (method === "GET" && pathname === "/api/health") {
    const [ytdlp, gallerydl, ffmpeg, ffprobe, libwebp, deno] = await Promise.all([
      checkBinary(resolveYtDlp(), ["--version"]),
      checkBinary(resolveGalleryDl(), ["--version"]),
      checkBinary("ffmpeg", ["-version"]),
      checkBinary("ffprobe", ["-version"]),
      whatsapp.probeLibWebp(),
      checkBinary("deno", ["--version"]),
    ]);
    sendJson(res, 200, {
      ok: ytdlp.ok,
      platform: process.platform,
      node: process.version,
      cookiesEnabled: COOKIE_FEATURES_ENABLED,
      tools: { ytdlp, gallerydl, ffmpeg, ffprobe, libwebp, deno },
      stats: manager.getSnapshot().stats,
    });
    return;
  }

  if (method === "GET" && pathname === "/api/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Content-Type-Options": "nosniff",
    });
    res.write(": connected\n\n");
    manager.addSseClient(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);
    req.on("close", () => {
      clearInterval(keepAlive);
      manager.removeSseClient(res);
    });
    return;
  }

  if (method === "GET" && pathname === "/api/config") {
    const home = os.homedir();
    sendJson(res, 200, {
      downloadRoot: manager.downloadRoot,
      presets: {
        downloads: core.getDefaultDownloadRoot(home),
        desktop: path.join(home, "Desktop", "Ultra Media Downloader"),
        music: path.join(home, "Music", "Ultra Media Downloader"),
        videos: path.join(home, "Videos", "Ultra Media Downloader"),
      },
    });
    return;
  }

  if (method === "POST" && pathname === "/api/config") {
    const body = await readJsonBody(req);
    const result = manager.setDownloadRoot(body.downloadRoot);
    if (!result.ok) {
      sendJson(res, 400, { error: result.error });
      return;
    }
    sendJson(res, 200, { ok: true, downloadRoot: result.dir });
    return;
  }

  if (method === "POST" && pathname === "/api/pick-folder") {
    try {
      const result = await pickFolderNative(manager.downloadRoot);
      if (result.cancelled) {
        sendJson(res, 200, { ok: true, cancelled: true, downloadRoot: manager.downloadRoot });
        return;
      }
      const saved = manager.setDownloadRoot(result.dir);
      if (!saved.ok) {
        sendJson(res, 400, { error: saved.error });
        return;
      }
      sendJson(res, 200, { ok: true, cancelled: false, downloadRoot: saved.dir });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  if (method === "POST" && pathname === "/api/open-folder") {
    const body = await readJsonBody(req);
    const target = body.dir
      ? core.resolveOutputDir(body.dir, manager.downloadRoot)
      : { ok: true, dir: manager.downloadRoot };
    if (!target.ok) {
      sendJson(res, 400, { error: target.error });
      return;
    }
    if (!fs.existsSync(target.dir)) {
      fs.mkdirSync(target.dir, { recursive: true });
    }
    const opener =
      process.platform === "win32"
        ? "explorer"
        : process.platform === "darwin"
          ? "open"
          : "xdg-open";
    try {
      const child = spawn(opener, [target.dir], { detached: true, stdio: "ignore", shell: false });
      child.unref();
      sendJson(res, 200, { ok: true, dir: target.dir });
    } catch (err) {
      sendJson(res, 500, { error: `Qovluq açılmadı: ${err.message}` });
    }
    return;
  }

  if (method === "GET" && pathname === "/api/jobs") {
    sendJson(res, 200, manager.getSnapshot());
    return;
  }

  if (method === "GET" && pathname === "/api/history") {
    try {
      sendJson(res, 200, {
        entries: manager.history.list({
          query: urlObj.searchParams.get("q") || "",
          platform: urlObj.searchParams.get("platform") || "",
        }),
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message || "Yükləmə tarixçəsi oxunmadı." });
    }
    return;
  }

  if (method === "POST" && pathname === "/api/history/clear") {
    try {
      manager.history.clear();
      sendJson(res, 200, { ok: true, entries: [] });
    } catch (err) {
      sendJson(res, 500, { error: err.message || "Yükləmə tarixçəsi təmizlənmədi." });
    }
    return;
  }

  const historyRetryMatch = pathname.match(/^\/api\/history\/([^/]+)\/retry$/);
  if (historyRetryMatch && method === "POST") {
    let entry;
    try {
      entry = manager.history.find(decodeURIComponent(historyRetryMatch[1]));
    } catch (err) {
      sendJson(res, 500, { error: err.message || "Tarixçə oxunmadı." });
      return;
    }
    if (!entry) {
      sendJson(res, 404, { error: "Tarixçə elementi tapılmadı." });
      return;
    }
    const check = providers.validateAnyUrl(entry.url);
    if (!check.ok) {
      sendJson(res, 400, { error: "Tarixçədə saxlanmış media linki artıq düzgün deyil." });
      return;
    }
    try {
      const item = {
        id: entry.id,
        title: entry.title,
        url: check.url,
        duration: entry.duration,
        platform: check.platform,
        mediaType: check.type === "video" ? "video" : check.type,
      };
      if (check.provider.id === "tiktok" || check.provider.id === "instagram") {
        await check.provider.assertPublicItem(item, { cookiesEnabled: false });
      }
      const created = manager.enqueue([item], {
        format: "mp4",
        outputDir: manager.downloadRoot,
        useArchive: false,
        numberPrefix: false,
        concurrency: 2,
      });
      if (created && created.error) {
        sendJson(res, 400, { error: created.error });
        return;
      }
      sendJson(res, 201, { created, snapshot: manager.getSnapshot() });
    } catch (err) {
      sendJson(res, 400, { error: err.message || "Yenidən yükləmə növbəyə əlavə edilmədi." });
    }
    return;
  }

  if (method === "POST" && pathname === "/api/info") {
    const body = await readJsonBody(req);
    const check = providers.validateAnyUrl(body.url);
    if (!check.ok) {
      sendJson(res, 400, { error: check.error });
      return;
    }
    const info = await manager.fetchInfo(check.url, {
      cookiesFile: body.cookiesFile,
      cookiesFromBrowser: body.cookiesFromBrowser,
      limit: body.limit,
      cursor: body.cursor,
    });
    sendJson(res, 200, info);
    return;
  }

  if (method === "POST" && pathname === "/api/subtitles") {
    const body = await readJsonBody(req);
    const check = providers.validateAnyUrl(body.url);
    if (!check.ok) {
      sendJson(res, 400, { error: check.error });
      return;
    }
    if (typeof check.provider.getSubtitles !== "function") {
      sendJson(res, 400, { error: "Bu platform üçün subtitr siyahısı dəstəklənmir." });
      return;
    }
    try {
      const languages = await check.provider.getSubtitles(check.url, {
        cookiesEnabled: manager.cookiesEnabled,
        cookiesFile: body.cookiesFile,
        cookiesFromBrowser: body.cookiesFromBrowser,
      });
      sendJson(res, 200, languages);
    } catch (err) {
      sendJson(res, 400, { error: err.message || "Subtitrlər yoxlanılmadı." });
    }
    return;
  }

  if (method === "POST" && pathname === "/api/profile/list") {
    const body = await readJsonBody(req);
    const check = providers.validateAnyUrl(body.url);
    if (!check.ok) {
      sendJson(res, 400, { error: check.error });
      return;
    }
    const allowedSections = new Set(["posts", "highlights", "reposts", "avatar"]);
    const section = allowedSections.has(body.section) ? body.section : undefined;
    const info = await manager.fetchInfo(check.url, {
      section,
      limit: body.limit,
      cursor: body.cursor,
      cookiesFile: body.cookiesFile,
      cookiesFromBrowser: body.cookiesFromBrowser,
    });
    sendJson(res, 200, info);
    return;
  }

  if (method === "POST" && pathname === "/api/jobs") {
    const body = await readJsonBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) {
      sendJson(res, 400, { error: "Ən azı bir element seçin." });
      return;
    }
    const ytCount = items.filter((it) => {
      const p = providers.resolveProvider(it && it.url);
      return p && p.id === "youtube";
    }).length;
    if (ytCount > 200) {
      sendJson(res, 400, { error: "Bir dəfəyə maksimum 200 YouTube videosu əlavə edilə bilər." });
      return;
    }
    const opts = { ...(body.options || {}) };
    if (body.platform) opts.platform = body.platform;
    if (body.zip !== undefined) opts.zip = Boolean(body.zip);
    if (opts.cutStart || opts.cutEnd) {
      const range = core.validateTimeRange(opts.cutStart, opts.cutEnd);
      if (!range.ok) {
        sendJson(res, 400, { error: range.error });
        return;
      }
      if (items.some((item) => item && ["image", "photo", "avatar", "highlight"].includes(String(item.mediaType || "")))) {
        sendJson(res, 400, { error: "Vaxt aralığı kəsmə yalnız video/audio media üçün mümkündür." });
        return;
      }
    }
    if (opts.subtitlesEnabled) {
      if (opts.format && opts.format !== "mp4") {
        sendJson(res, 400, { error: "Subtitrlər yalnız MP4 video ilə istifadə edilə bilər." });
        return;
      }
      if (opts.subtitleMode && !["srt", "embed"].includes(opts.subtitleMode)) {
        sendJson(res, 400, { error: "Subtitr çıxış növü düzgün deyil." });
        return;
      }
      if (opts.subtitleLanguage && opts.subtitleLanguage !== "all" &&
          !/^[a-zA-Z0-9._-]{1,32}(,[a-zA-Z0-9._-]{1,32})*$/.test(opts.subtitleLanguage)) {
        sendJson(res, 400, { error: "Subtitr dili düzgün deyil." });
        return;
      }
      if (items.some((item) => item && ["image", "photo", "avatar", "highlight"].includes(String(item.mediaType || "")))) {
        sendJson(res, 400, { error: "Subtitrlər yalnız video elementlər üçün mümkündür." });
        return;
      }
    }
    try {
      for (const item of items) {
        const provider = providers.resolveProvider(item && item.url);
        if (provider && (provider.id === "tiktok" || provider.id === "instagram")) {
          await provider.assertPublicItem(item, opts);
        }
      }
    } catch (err) {
      sendJson(res, 400, { error: err.message || "Hesabın statusu yoxlanılmadı. Yükləmə dayandırıldı." });
      return;
    }
    const created = manager.enqueue(items, opts);
    if (created && created.error) {
      sendJson(res, 400, { error: created.error });
      return;
    }
    if (!created.length) {
      sendJson(res, 400, { error: "Heç bir etibarlı link tapılmadı." });
      return;
    }
    sendJson(res, 201, { created, snapshot: manager.getSnapshot() });
    return;
  }

  if (method === "POST" && pathname === "/api/whatsapp/sticker") {
    if (activeConversions >= 2) {
      sendJson(res, 429, { error: "Eyni anda maksimum 2 WhatsApp çevirməsi mümkündür." });
      return;
    }
    const tmpUploadDir = path.join(os.tmpdir(), "yt_ultra_whatsapp_stickers");
    let uploaded;
    let outputDir = "";
    activeConversions += 1;
    try {
      uploaded = await converter.parseMultipartUpload(req, { destDir: tmpUploadDir });
      if (!uploaded.filePath) {
        sendJson(res, 400, { error: "Şəkil, GIF və ya video seçin." });
        return;
      }
      const batchId = crypto.randomBytes(8).toString("hex");
      outputDir = path.join(manager.downloadRoot, ".whatsapp-stickers", batchId);
      fs.mkdirSync(outputDir, { recursive: true });
      const outputPath = path.join(outputDir, uploaded.fields.kind === "animated" ? "sticker.webp" : "sticker.webp");
      const result = await whatsapp.convertSticker(uploaded.filePath, outputPath, uploaded.fields);
      const cleanupTimer = setTimeout(() => {
        try { fs.rmSync(outputDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }, 30 * 60 * 1000);
      if (cleanupTimer.unref) cleanupTimer.unref();
      sendJson(res, 200, {
        ok: true,
        animated: result.animated,
        fileName: "sticker.webp",
        fileSize: result.fileSize,
        downloadUrl: `/api/whatsapp/sticker/file/${batchId}/sticker.webp`,
        fps: result.fps || null,
      });
    } catch (err) {
      if (outputDir) {
        try { fs.rmSync(outputDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }
      sendJson(res, 400, { error: err.message || "Sticker hazırlanmadı." });
    } finally {
      activeConversions = Math.max(0, activeConversions - 1);
      if (uploaded && uploaded.filePath && fs.existsSync(uploaded.filePath)) {
        try { fs.unlinkSync(uploaded.filePath); } catch { /* ignore */ }
      }
    }
    return;
  }

  const whatsappStickerMatch = pathname.match(/^\/api\/whatsapp\/sticker\/file\/([a-f0-9]+)\/([^/]+)$/);
  if (whatsappStickerMatch && method === "GET") {
    const batchId = whatsappStickerMatch[1];
    const safeName = path.basename(decodeURIComponent(whatsappStickerMatch[2]));
    if (safeName !== "sticker.webp") {
      sendJson(res, 404, { error: "Sticker tapılmadı." });
      return;
    }
    const filePath = path.resolve(manager.downloadRoot, ".whatsapp-stickers", batchId, safeName);
    const baseDir = path.resolve(manager.downloadRoot, ".whatsapp-stickers", batchId);
    if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      sendJson(res, 404, { error: "Sticker tapılmadı." });
      return;
    }
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      "Content-Type": "image/webp",
      "Content-Length": stat.size,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (method === "POST" && pathname === "/api/whatsapp/voice") {
    if (activeConversions >= 2) {
      sendJson(res, 429, { error: "Eyni anda maksimum 2 WhatsApp çevirməsi mümkündür." });
      return;
    }
    const tmpUploadDir = path.join(os.tmpdir(), "yt_ultra_whatsapp_voice");
    let uploaded;
    let outputDir = "";
    activeConversions += 1;
    try {
      uploaded = await converter.parseMultipartUpload(req, { destDir: tmpUploadDir });
      if (!uploaded.filePath) {
        sendJson(res, 400, { error: "Səsli fayl və ya səsli video seçin." });
        return;
      }
      const batchId = crypto.randomBytes(8).toString("hex");
      outputDir = path.join(manager.downloadRoot, ".whatsapp-voice", batchId);
      fs.mkdirSync(outputDir, { recursive: true });
      const outputPath = path.join(outputDir, "voice.ogg");
      const result = await whatsapp.convertVoice(uploaded.filePath, outputPath);
      const cleanupTimer = setTimeout(() => {
        try { fs.rmSync(outputDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }, 30 * 60 * 1000);
      if (cleanupTimer.unref) cleanupTimer.unref();
      sendJson(res, 200, {
        ok: true,
        fileName: "voice.ogg",
        fileSize: result.fileSize,
        downloadUrl: `/api/whatsapp/voice/file/${batchId}/voice.ogg`,
      });
    } catch (err) {
      if (outputDir) {
        try { fs.rmSync(outputDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }
      sendJson(res, 400, { error: err.message || "Səsli mesaj hazırlanmadı." });
    } finally {
      activeConversions = Math.max(0, activeConversions - 1);
      if (uploaded && uploaded.filePath && fs.existsSync(uploaded.filePath)) {
        try { fs.unlinkSync(uploaded.filePath); } catch { /* ignore */ }
      }
    }
    return;
  }

  const whatsappVoiceMatch = pathname.match(/^\/api\/whatsapp\/voice\/file\/([a-f0-9]+)\/([^/]+)$/);
  if (whatsappVoiceMatch && method === "GET") {
    const batchId = whatsappVoiceMatch[1];
    const safeName = path.basename(decodeURIComponent(whatsappVoiceMatch[2]));
    if (safeName !== "voice.ogg") {
      sendJson(res, 404, { error: "Səsli mesaj tapılmadı." });
      return;
    }
    const filePath = path.resolve(manager.downloadRoot, ".whatsapp-voice", batchId, safeName);
    const baseDir = path.resolve(manager.downloadRoot, ".whatsapp-voice", batchId);
    if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      sendJson(res, 404, { error: "Səsli mesaj tapılmadı." });
      return;
    }
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      "Content-Type": "audio/ogg",
      "Content-Length": stat.size,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (method === "POST" && pathname === "/api/whatsapp/status") {
    if (activeConversions >= 2) {
      sendJson(res, 429, { error: "Eyni anda maksimum 2 WhatsApp status çevirməsi mümkündür. Bir az sonra yenidən sınayın." });
      return;
    }
    const tmpUploadDir = path.join(os.tmpdir(), "yt_ultra_whatsapp_uploads");
    let uploaded;
    let outputDir = "";
    activeConversions += 1;
    try {
      uploaded = await converter.parseMultipartUpload(req, { destDir: tmpUploadDir });
      if (!uploaded.filePath || !fs.existsSync(uploaded.filePath)) {
        sendJson(res, 400, { error: "WhatsApp status üçün lokal video faylı seçin." });
        return;
      }
      const batchId = crypto.randomBytes(8).toString("hex");
      outputDir = path.join(manager.downloadRoot, ".whatsapp-status", batchId);
      const result = await whatsapp.convertStatus(uploaded.filePath, outputDir, uploaded.fields);
      whatsappBatches.set(batchId, outputDir);
      const cleanupTimer = setTimeout(() => {
        try { fs.rmSync(outputDir, { recursive: true, force: true }); } catch { /* ignore */ }
        whatsappBatches.delete(batchId);
      }, 30 * 60 * 1000);
      if (cleanupTimer.unref) cleanupTimer.unref();
      const parts = result.parts.map((part) => ({
        name: part.name,
        fileSize: part.fileSize,
        duration: part.duration,
        downloadUrl: `/api/whatsapp/status/file/${batchId}/${encodeURIComponent(part.name)}`,
      }));
      sendJson(res, 200, { ok: true, sourceDuration: result.sourceDuration, fitMode: result.fitMode, parts });
    } catch (err) {
      if (outputDir) {
        try { fs.rmSync(outputDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }
      sendJson(res, 400, { error: err.message || "WhatsApp status hazırlanmadı." });
    } finally {
      activeConversions = Math.max(0, activeConversions - 1);
      if (uploaded && uploaded.filePath && fs.existsSync(uploaded.filePath)) {
        try { fs.unlinkSync(uploaded.filePath); } catch { /* ignore */ }
      }
    }
    return;
  }

  const whatsappFileMatch = pathname.match(/^\/api\/whatsapp\/status\/file\/([a-f0-9]+)\/([^/]+)$/);
  if (whatsappFileMatch && method === "GET") {
    const batchId = whatsappFileMatch[1];
    const safeName = path.basename(decodeURIComponent(whatsappFileMatch[2]));
    if (!/^part_\d{2}\.mp4$/i.test(safeName)) {
      sendJson(res, 404, { error: "Fayl tapılmadı." });
      return;
    }
    const batchDir = whatsappBatches.get(batchId);
    if (!batchDir) {
      sendJson(res, 404, { error: "Fayl tapılmadı və ya müddəti bitib." });
      return;
    }
    const filePath = path.resolve(batchDir, safeName);
    const baseDir = path.resolve(batchDir);
    if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      sendJson(res, 404, { error: "Fayl tapılmadı." });
      return;
    }
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      "Content-Type": "video/mp4",
      "Content-Length": stat.size,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (method === "POST" && pathname === "/api/cut") {
    if (activeConversions >= 2) {
      sendJson(res, 429, { error: "Eyni anda maksimum 2 çevirmə mümkündür. Bir az sonra yenidən sınayın." });
      return;
    }
    const tmpUploadDir = path.join(os.tmpdir(), "yt_ultra_cut_uploads");
    let uploaded;
    activeConversions += 1;
    try {
      uploaded = await converter.parseMultipartUpload(req, { destDir: tmpUploadDir });
      if (!uploaded.filePath) {
        sendJson(res, 400, { error: "Kəsiləcək lokal media faylını seçin." });
        return;
      }
      const format = uploaded.fields.format === "mp3" ? "mp3" : "mp4";
      const safeName = core.sanitizeFilename(uploaded.originalName || "media", "media");
      const fileName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}_${safeName}.${format}`;
      const outputPath = path.join(manager.downloadRoot, fileName);
      const result = await whatsapp.cutLocalMedia(uploaded.filePath, outputPath, uploaded.fields);
      cutOutputs.set(result.fileName, result.outputPath);
      const cleanupTimer = setTimeout(() => {
        const savedPath = cutOutputs.get(result.fileName);
        if (savedPath) {
          try { fs.unlinkSync(savedPath); } catch { /* ignore */ }
          cutOutputs.delete(result.fileName);
        }
      }, 30 * 60 * 1000);
      if (cleanupTimer.unref) cleanupTimer.unref();
      sendJson(res, 200, {
        ok: true,
        fileName: result.fileName,
        fileSize: result.fileSize,
        downloadUrl: `/api/cut/file/${encodeURIComponent(result.fileName)}`,
      });
    } catch (err) {
      sendJson(res, 400, { error: err.message || "Lokal media kəsilmədi." });
    } finally {
      activeConversions = Math.max(0, activeConversions - 1);
      if (uploaded && uploaded.filePath && fs.existsSync(uploaded.filePath)) {
        try { fs.unlinkSync(uploaded.filePath); } catch { /* ignore */ }
      }
    }
    return;
  }

  const cutFileMatch = pathname.match(/^\/api\/cut\/file\/([^/]+)$/);
  if (cutFileMatch && method === "GET") {
    const rawName = decodeURIComponent(cutFileMatch[1]);
    const safeName = path.basename(rawName);
    const filePath = cutOutputs.get(safeName);
    if (safeName !== rawName || !filePath || !fs.existsSync(filePath)) {
      sendJson(res, 404, { error: "Kəsilmiş media tapılmadı." });
      return;
    }
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      "Content-Type": core.getMimeType(filePath),
      "Content-Length": stat.size,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(safeName)}"`,
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (method === "POST" && pathname === "/api/convert") {
    if (activeConversions >= 2) {
      sendJson(res, 429, { error: "Eyni anda maksimum 2 çevirmə mümkündür. Bir az sonra yenidən sınayın." });
      return;
    }
    const tmpUploadDir = path.join(os.tmpdir(), "yt_ultra_uploads");
    let uploaded;
    activeConversions += 1;
    try {
      uploaded = await converter.parseMultipartUpload(req, { destDir: tmpUploadDir });
      if (!uploaded.filePath || !fs.existsSync(uploaded.filePath)) {
        sendJson(res, 400, { error: "Çevirmək üçün video/audio faylı seçin." });
        return;
      }
      const safeOutName = `${core.sanitizeFilename(uploaded.originalName || "audio", "audio")}.mp3`;
      let outputPath = path.join(manager.downloadRoot, safeOutName);
      if (fs.existsSync(outputPath)) {
        const stem = path.basename(safeOutName, ".mp3");
        outputPath = path.join(manager.downloadRoot, `${stem}_${Date.now()}.mp3`);
      }
      const result = await converter.convertFileToMp3({
        inputPath: uploaded.filePath,
        outputPath,
        bitrate: uploaded.fields.bitrate || "192",
        title: uploaded.fields.title || "",
        artist: uploaded.fields.artist || "",
      });
      sendJson(res, 200, {
        ok: true,
        fileName: result.fileName,
        fileSize: result.fileSize,
        downloadUrl: `/api/convert/file/${encodeURIComponent(result.fileName)}`,
      });
    } catch (err) {
      sendJson(res, 400, { error: err.message || "MP3 çevirmə uğursuz oldu." });
    } finally {
      activeConversions = Math.max(0, activeConversions - 1);
      if (uploaded && uploaded.filePath && fs.existsSync(uploaded.filePath)) {
        try {
          fs.unlinkSync(uploaded.filePath);
        } catch {
          /* ignore */
        }
      }
    }
    return;
  }

  const convertFileMatch = pathname.match(/^\/api\/convert\/file\/([^/]+)$/);
  if (convertFileMatch && method === "GET") {
    const rawName = decodeURIComponent(convertFileMatch[1]);
    const safeName = path.basename(rawName);
    const resolved = path.resolve(manager.downloadRoot, safeName);
    if (!resolved.startsWith(path.resolve(manager.downloadRoot) + path.sep) || !fs.existsSync(resolved)) {
      sendJson(res, 404, { error: "Fayl tapılmadı." });
      return;
    }
    const stat = fs.statSync(resolved);
    res.writeHead(200, {
      "Content-Type": "audio/mpeg",
      "Content-Length": stat.size,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(safeName)}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(resolved).pipe(res);
    return;
  }

  const batchMatch = pathname.match(/^\/api\/batches\/([a-f0-9]+)\/(file|retry)$/i);
  if (batchMatch) {
    const batchId = batchMatch[1];
    const action = batchMatch[2].toLowerCase();
    if (action === "file" && method === "GET") {
      const file = manager.getBatchFile(batchId);
      if (!file) {
        sendJson(res, 404, { error: "ZIP arxivi tapılmadı və ya hələ hazır deyil." });
        return;
      }
      const stat = fs.statSync(file.filePath);
      const safeHeaderName = file.fileName.replace(/["\r\n]/g, "_");
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Length": stat.size,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(safeHeaderName)}"; filename*=UTF-8''${encodeURIComponent(safeHeaderName)}`,
        "X-Content-Type-Options": "nosniff",
      });
      fs.createReadStream(file.filePath).pipe(res);
      return;
    }
    if (action === "retry" && method === "POST") {
      const ok = manager.retryBatchFailed(batchId);
      sendJson(res, ok ? 200 : 400, { ok, snapshot: manager.getSnapshot() });
      return;
    }
  }

  if (method === "POST" && pathname === "/api/jobs/clear") {
    manager.clearFinished();
    sendJson(res, 200, manager.getSnapshot());
    return;
  }

  const actionMatch = pathname.match(/^\/api\/jobs\/([a-f0-9]+)\/(pause|resume|cancel|retry|file)$/i);
  if (actionMatch) {
    const id = actionMatch[1];
    const action = actionMatch[2].toLowerCase();

    if (action === "file" && method === "GET") {
      const file = manager.getDownloadFile(id);
      if (!file) {
        sendJson(res, 404, { error: "Fayl tapılmadı və ya müddəti bitib." });
        return;
      }
      const stat = fs.statSync(file.filePath);
      const safeHeaderName = file.fileName.replace(/["\r\n]/g, "_");
      res.writeHead(200, {
        "Content-Type": core.getMimeType(file.filePath),
        "Content-Length": stat.size,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(safeHeaderName)}"; filename*=UTF-8''${encodeURIComponent(safeHeaderName)}`,
        "X-Content-Type-Options": "nosniff",
      });
      fs.createReadStream(file.filePath).pipe(res);
      return;
    }

    if (method === "POST") {
      let ok = false;
      if (action === "pause") ok = manager.pauseJob(id);
      if (action === "resume") ok = manager.resumeJob(id);
      if (action === "cancel") ok = manager.cancelJob(id);
      if (action === "retry") ok = manager.retryJob(id);
      sendJson(res, ok ? 200 : 400, { ok, snapshot: manager.getSnapshot() });
      return;
    }
  }

  const deleteMatch = pathname.match(/^\/api\/jobs\/([a-f0-9]+)$/i);
  if (deleteMatch && method === "DELETE") {
    const ok = manager.deleteJob(deleteMatch[1]);
    sendJson(res, ok ? 200 : 404, { ok, snapshot: manager.getSnapshot() });
    return;
  }

  sendJson(res, 404, { error: "API ünvanı tapılmadı." });
}

const server = http.createServer(async (req, res) => {
  try {
    const addr = server.address();
    const activePort = addr && typeof addr === "object" && addr.port ? addr.port : PORT;
    const urlObj = new URL(req.url || "/", `http://127.0.0.1:${activePort}`);
    const sec = validateRequestSecurity(req, {
      bindHost: HOST,
      port: activePort,
      pathname: urlObj.pathname,
    });
    if (!sec.ok) {
      sendJson(res, sec.status, { error: sec.error });
      return;
    }
    if (urlObj.pathname.startsWith("/api/")) {
      await handleApi(req, res, urlObj);
      return;
    }
    serveStatic(req, res, urlObj.pathname);
  } catch (err) {
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || "Daxili server xətası." });
    } else {
      res.end();
    }
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Ultra Media Downloader v${version} işləyir: http://${HOST}:${PORT}`);
  });
}

module.exports = {
  server,
  manager,
  isLoopbackBindHost,
  validateRequestSecurity,
  COOKIE_FEATURES_ENABLED,
};
