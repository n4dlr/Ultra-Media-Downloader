"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const { buildDownloadArgs, parseProgressLine, escapeYtDlpTemplate } = require("../lib/core");
const { JobManager } = require("../lib/jobs");
const { server, manager, validateRequestSecurity, isLoopbackBindHost } = require("../server");
const common = require("../lib/providers/common");
const tiktok = require("../lib/providers/tiktok");
const youtube = require("../lib/providers/youtube");

test("CSRF & DNS rebinding: Host, Origin, POST Content-Type, and loopback cookie flag", async () => {
  assert.equal(isLoopbackBindHost("127.0.0.1"), true);
  assert.equal(isLoopbackBindHost("localhost"), true);
  assert.equal(isLoopbackBindHost("0.0.0.0"), false);
  assert.equal(isLoopbackBindHost("192.168.1.5"), false);

  // Unit checks
  assert.equal(
    validateRequestSecurity(
      { method: "GET", headers: { host: "evil.com:3000" } },
      { bindHost: "127.0.0.1", port: 3000 }
    ).status,
    403
  );
  assert.equal(
    validateRequestSecurity(
      { method: "POST", headers: { host: "127.0.0.1:3000", origin: "https://evil.com", "content-type": "application/json" } },
      { bindHost: "127.0.0.1", port: 3000 }
    ).status,
    403
  );
  assert.equal(
    validateRequestSecurity(
      { method: "POST", headers: { host: "127.0.0.1:3000", "content-type": "text/plain" } },
      { bindHost: "127.0.0.1", port: 3000 }
    ).status,
    415
  );
  assert.equal(
    validateRequestSecurity(
      {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "content-type": "application/json; charset=utf-8",
        },
      },
      { bindHost: "127.0.0.1", port: 3000 }
    ).ok,
    true
  );

  // Live HTTP server test
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const req = (opts) =>
      new Promise((resolve, reject) => {
        const r = http.request({ host: "127.0.0.1", port, ...opts }, (res) => {
          res.resume();
          res.on("end", () => resolve(res.statusCode));
        });
        r.on("error", reject);
        if (opts.body) r.write(opts.body);
        r.end();
      });

    assert.equal(await req({ path: "/api/health", method: "GET", headers: { Host: "rebind.evil:3000" } }), 403);
    assert.equal(
      await req({
        path: "/api/info",
        method: "POST",
        headers: { Host: `127.0.0.1:${port}`, Origin: "http://evil.local", "Content-Type": "application/json" },
        body: "{}",
      }),
      403
    );
    assert.equal(
      await req({
        path: "/api/info",
        method: "POST",
        headers: { Host: `127.0.0.1:${port}`, "Content-Type": "text/plain" },
        body: "{}",
      }),
      415
    );
    assert.equal(
      await req({ path: "/api/health", method: "GET", headers: { Host: `127.0.0.1:${port}` } }),
      200
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("POST /api/jobs accepts public accounts and rejects private or unknown status", async () => {
  const originalCheck = tiktok.assertPublicItem;
  const originalEnqueue = manager.enqueue;
  let enqueueCount = 0;
  tiktok.assertPublicItem = async (item) => {
    if (item.url.includes("@private/")) {
      throw new Error("Bu hesab gizlidir. Yalnız açıq hesablar dəstəklənir.");
    }
    if (item.url.includes("@unknown/")) {
      throw new Error("TikTok hesabının statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
    }
  };
  manager.enqueue = () => {
    enqueueCount += 1;
    return [{ id: "stub-job" }];
  };
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const request = (account) => new Promise((resolve, reject) => {
      const body = JSON.stringify({ items: [{ url: `https://www.tiktok.com/@${account}/video/123` }] });
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          path: "/api/jobs",
          method: "POST",
          headers: {
            Host: `127.0.0.1:${port}`,
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body),
          },
        },
        (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
        }
      );
      req.on("error", reject);
      req.end(body);
    });

    const publicResponse = await request("public");
    const privateResponse = await request("private");
    const unknownResponse = await request("unknown");
    assert.equal(publicResponse.status, 201);
    assert.equal(privateResponse.status, 400);
    assert.match(privateResponse.body, /hesab gizlidir/i);
    assert.equal(unknownResponse.status, 400);
    assert.match(unknownResponse.body, /statusu müəyyən edilə bilmədi/i);
    assert.equal(enqueueCount, 1);
  } finally {
    tiktok.assertPublicItem = originalCheck;
    manager.enqueue = originalEnqueue;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("POST /api/jobs permits a known private TikTok profile only with the selected browser session", async () => {
  const originalSpawnCollect = common.spawnCollect;
  const originalEnqueue = manager.enqueue;
  const privateProfile = JSON.stringify([[
    2,
    {
      uniqueId: "private",
      privateAccount: true,
      avatarLarger: "https://cdn.example/avatar.jpg",
    },
  ]]);
  let profileResponse = privateProfile;
  let queuedOptions = null;
  let enqueueCount = 0;
  common.spawnCollect = async (_bin, args) => ({
    code: 0,
    stdout: args.includes("--simulate")
      ? profileResponse
      : JSON.stringify({ entries: [{ id: "123", title: "Private video", uploader: "private" }] }),
    stderr: "",
  });
  manager.enqueue = (_items, options) => {
    enqueueCount += 1;
    queuedOptions = options;
    return [{ id: "private-job" }];
  };
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const request = (options = {}) => new Promise((resolve, reject) => {
      const body = JSON.stringify({
        items: [{ url: "https://www.tiktok.com/@private/video/123" }],
        options,
      });
      const req = http.request({
        host: "127.0.0.1",
        port,
        path: "/api/jobs",
        method: "POST",
        headers: {
          Host: `127.0.0.1:${port}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      }, (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({
          status: res.statusCode,
          body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
        }));
      });
      req.on("error", reject);
      req.end(body);
    });

    const authorized = await request({ cookiesFromBrowser: "chrome" });
    assert.equal(authorized.status, 201);
    assert.equal(queuedOptions.cookiesFromBrowser, "chrome");

    const withoutSession = await request();
    assert.equal(withoutSession.status, 400);
    assert.match(withoutSession.body.error, /cookie.*giriş təsdiqlənməlidir/i);

    profileResponse = JSON.stringify([[
      2,
      { uniqueId: "private", avatarLarger: "https://cdn.example/avatar.jpg" },
    ]]);
    const unknownStatus = await request({ cookiesFromBrowser: "chrome" });
    assert.equal(unknownStatus.status, 400);
    assert.match(unknownStatus.body.error, /statusu müəyyən edilə bilmədi/i);
    assert.equal(enqueueCount, 1);
  } finally {
    common.spawnCollect = originalSpawnCollect;
    manager.enqueue = originalEnqueue;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("history API filters, clears records, and retries validated source URLs", async () => {
  const originalHistory = manager.history;
  const originalEnqueue = manager.enqueue;
  const originalTikTokCheck = tiktok.assertPublicItem;
  const entry = {
    id: "history-item-1",
    platform: "youtube",
    title: "History video",
    url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    duration: "00:01:00",
  };
  const unknownStatusEntry = {
    ...entry,
    id: "history-item-private",
    platform: "tiktok",
    url: "https://www.tiktok.com/@unknown/video/123",
  };
  let clearCalled = false;
  let enqueuedItems = null;
  manager.history = {
    list: (filters) => filters.query === "history" && filters.platform === "youtube" ? [entry] : [],
    find: (id) => id === entry.id ? entry : id === unknownStatusEntry.id ? unknownStatusEntry : null,
    clear: () => { clearCalled = true; },
  };
  tiktok.assertPublicItem = async () => {
    throw new Error("TikTok hesabının statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
  };
  manager.enqueue = (items) => {
    enqueuedItems = items;
    return [{ id: "retry-job" }];
  };

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const request = (pathname, method = "GET", data = null) => new Promise((resolve, reject) => {
      const body = data === null ? "" : JSON.stringify(data);
      const req = http.request({
        host: "127.0.0.1",
        port,
        path: pathname,
        method,
        headers: {
          Host: `127.0.0.1:${port}`,
          ...(data === null ? {} : {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body),
          }),
        },
      }, (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) }));
      });
      req.on("error", reject);
      req.end(body);
    });

    const listed = await request("/api/history?q=history&platform=youtube");
    assert.equal(listed.status, 200);
    assert.equal(listed.body.entries[0].id, entry.id);

    const retried = await request(`/api/history/${entry.id}/retry`, "POST", {});
    assert.equal(retried.status, 201);
    assert.equal(enqueuedItems[0].url, entry.url);

    const deniedRetry = await request(`/api/history/${unknownStatusEntry.id}/retry`, "POST", {});
    assert.equal(deniedRetry.status, 400);
    assert.match(deniedRetry.body.error, /statusu müəyyən edilə bilmədi/i);
    assert.equal(enqueuedItems.length, 1);

    const cleared = await request("/api/history/clear", "POST", {});
    assert.equal(cleared.status, 200);
    assert.equal(clearCalled, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    manager.history = originalHistory;
    manager.enqueue = originalEnqueue;
    tiktok.assertPublicItem = originalTikTokCheck;
  }
});

test("POST /api/subtitles returns manual and automatic language groups", async () => {
  const originalGetSubtitles = youtube.getSubtitles;
  youtube.getSubtitles = async () => ({
    subtitles: [{ code: "az", name: "Azərbaycan" }],
    automaticSubtitles: [{ code: "en", name: "English" }],
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const result = await new Promise((resolve, reject) => {
      const body = JSON.stringify({ url: "https://www.youtube.com/watch?v=abc" });
      const req = http.request({
        host: "127.0.0.1",
        port,
        path: "/api/subtitles",
        method: "POST",
        headers: {
          Host: `127.0.0.1:${port}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      }, (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({
          status: res.statusCode,
          data: JSON.parse(Buffer.concat(chunks).toString("utf8")),
        }));
      });
      req.on("error", reject);
      req.end(body);
    });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.subtitles, [{ code: "az", name: "Azərbaycan" }]);
    assert.deepEqual(result.data.automaticSubtitles, [{ code: "en", name: "English" }]);
  } finally {
    youtube.getSubtitles = originalGetSubtitles;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("POST /api/jobs rejects malformed time ranges before queuing", async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const result = await new Promise((resolve, reject) => {
      const body = JSON.stringify({
        items: [{ url: "https://www.youtube.com/watch?v=abc", mediaType: "video" }],
        options: { cutStart: "0:00:01", cutEnd: "00:00:02" },
      });
      const req = http.request({
        host: "127.0.0.1",
        port,
        path: "/api/jobs",
        method: "POST",
        headers: {
          Host: `127.0.0.1:${port}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      }, (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({
          status: res.statusCode,
          body: Buffer.concat(chunks).toString("utf8"),
        }));
      });
      req.on("error", reject);
      req.end(body);
    });
    assert.equal(result.status, 400);
    assert.match(result.body, /HH:MM:SS/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Template injection: % in title, prefix, and outputDir is escaped as %%", () => {
  assert.equal(escapeYtDlpTemplate("100% %(id)s"), "100%% %%(id)s");
  const args = buildDownloadArgs({
    url: "https://www.youtube.com/watch?v=abc",
    format: "mp4",
    quality: "720",
    outputDir: "/tmp/100%folder",
    title: "50% Off %(uploader)s",
    prefix: "01% -",
  });
  const outIdx = args.indexOf("-o");
  assert.ok(outIdx !== -1);
  const template = args[outIdx + 1];
  assert.ok(template.includes("100%%folder"));
  assert.ok(template.includes("01%% -"));
  assert.ok(template.includes("50%% Off %%(uploader)s"));
  assert.ok(template.endsWith("[%(id)s].%(ext)s"));

  const printIdx = args.indexOf("--print");
  assert.ok(printIdx !== -1);
  assert.equal(args[printIdx + 1], "after_move:__FINAL_FILE__:%(filepath)s");
});

test("Output file isolation: locateOutputFile never picks another parallel job's file", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yt-ultra-loc-"));
  try {
    const mgr = new JobManager(tmpRoot);
    const otherFile = path.join(tmpRoot, "other_job.mp4");
    fs.writeFileSync(otherFile, "other");

    const workDir = path.join(tmpRoot, ".job-abc");
    fs.mkdirSync(workDir, { recursive: true });

    const jobEmpty = { id: "abc", dir: tmpRoot, workDir, filePath: "", finalFilePath: "" };
    assert.equal(mgr.locateOutputFile(jobEmpty), "");

    const parsed = parseProgressLine("__FINAL_FILE__:/tmp/some/final.mp4");
    assert.deepEqual(parsed, { type: "file", filePath: "/tmp/some/final.mp4", final: true });

    const realOut = path.join(workDir, "mine.mp4");
    fs.writeFileSync(realOut, "mine");
    assert.equal(mgr.locateOutputFile(jobEmpty), realOut);
    const moved = mgr.moveFromWorkDir(jobEmpty, realOut);
    assert.equal(moved, path.join(tmpRoot, "mine.mp4"));
    assert.equal(fs.existsSync(workDir), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Windows pause: marks job paused (not cancelled) and resumes from queued/.part", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yt-ultra-winpause-"));
  try {
    const mgr = new JobManager(tmpRoot, { platform: "win32" });
    let killedWith = null;
    const fakeChild = {
      kill(sig) {
        killedWith = sig;
      },
    };
    const job = {
      id: "win1",
      status: "downloading",
      speed: "1MB/s",
      eta: "00:10",
      dir: tmpRoot,
      workDir: path.join(tmpRoot, ".job-win1"),
    };
    mgr.jobs.set(job.id, job);
    mgr.processes.set(job.id, fakeChild);

    assert.equal(mgr.pauseJob(job.id), true);
    assert.equal(killedWith, "SIGTERM");
    assert.equal(job.status, "paused");
    assert.equal(job.speed, "Pauzada");

    // Simulate process exiting after SIGTERM
    mgr.processes.delete(job.id);

    // Resume without live process re-queues so --continue resumes .part
    let pumped = false;
    mgr.pump = () => {
      pumped = true;
    };
    assert.equal(mgr.resumeJob(job.id), true);
    assert.equal(job.status, "queued");
    assert.equal(pumped, true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
