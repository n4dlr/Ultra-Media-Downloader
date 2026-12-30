"use strict";

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");
const core = require("./lib/core");
const providers = require("./lib/providers");
const { resolveYtDlp, resolveGalleryDl } = require("./lib/providers/common");
const { JobManager, checkBinary } = require("./lib/jobs");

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
    const allowMultipart = pathname === "/api/convert" && ct === "multipart/form-data";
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
    const [ytdlp, gallerydl, ffmpeg, deno] = await Promise.all([
      checkBinary(resolveYtDlp(), ["--version"]),
      checkBinary(resolveGalleryDl(), ["--version"]),
      checkBinary("ffmpeg", ["-version"]),
      checkBinary("deno", ["--version"]),
    ]);
    sendJson(res, 200, {
      ok: ytdlp.ok,
      platform: process.platform,
      node: process.version,
      cookiesEnabled: COOKIE_FEATURES_ENABLED,
      tools: { ytdlp, gallerydl, ffmpeg, deno },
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
        downloads: path.join(home, "Downloads", "YouTube Ultra"),
        desktop: path.join(home, "Desktop", "YouTube Ultra"),
        music: path.join(home, "Music", "YouTube Ultra"),
        videos: path.join(home, "Videos", "YouTube Ultra"),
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
    const created = manager.enqueue(items, body.options || {});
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
    console.log(`YouTube Ultra Downloader v4.0 işləyir: http://${HOST}:${PORT}`);
  });
}

module.exports = {
  server,
  manager,
  isLoopbackBindHost,
  validateRequestSecurity,
  COOKIE_FEATURES_ENABLED,
};
