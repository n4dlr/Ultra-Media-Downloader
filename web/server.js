"use strict";

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const core = require("./lib/core");
const { JobManager, checkBinary, resolveYtDlp } = require("./lib/jobs");

const PORT = Number.parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const manager = new JobManager();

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

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method || "GET";

  if (method === "GET" && pathname === "/api/health") {
    const [ytdlp, ffmpeg, deno] = await Promise.all([
      checkBinary(resolveYtDlp(), ["--version"]),
      checkBinary("ffmpeg", ["-version"]),
      checkBinary("deno", ["--version"]),
    ]);
    sendJson(res, 200, {
      ok: ytdlp.ok,
      platform: process.platform,
      node: process.version,
      tools: { ytdlp, ffmpeg, deno },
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
    const check = core.validateYouTubeUrl(body.url);
    if (!check.ok) {
      sendJson(res, 400, { error: check.error });
      return;
    }
    const info = await manager.fetchInfo(check.url);
    sendJson(res, 200, info);
    return;
  }

  if (method === "POST" && pathname === "/api/jobs") {
    const body = await readJsonBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) {
      sendJson(res, 400, { error: "Ən azı bir video seçin." });
      return;
    }
    if (items.length > 200) {
      sendJson(res, 400, { error: "Bir dəfəyə maksimum 200 video əlavə edilə bilər." });
      return;
    }
    const created = manager.enqueue(items, body.options || {});
    if (created && created.error) {
      sendJson(res, 400, { error: created.error });
      return;
    }
    if (!created.length) {
      sendJson(res, 400, { error: "Heç bir etibarlı YouTube linki tapılmadı." });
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
    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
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

module.exports = { server, manager };
