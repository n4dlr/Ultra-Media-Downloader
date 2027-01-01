"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DownloadHistory, defaultHistoryPath, sanitizeSourceUrl } = require("../lib/history");

test("history records safe metadata, supports search and platform filtering, and clears without deleting media", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "umd-history-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const mediaPath = path.join(root, "sample.mp4");
  fs.writeFileSync(mediaPath, "media");
  const historyPath = path.join(root, "data", "history.jsonl");
  const history = new DownloadHistory(historyPath);
  const entry = history.record({
    status: "completed",
    platform: "youtube",
    title: "Sample video",
    url: "https://youtube.com/watch?v=abc&access_token=secret",
    filePath: mediaPath,
    fileName: "sample.mp4",
    fileSize: 5,
    duration: "00:01:00",
    finishedAt: Date.now(),
    cookiesFile: "/secret/cookies.txt",
    cookiesFromBrowser: "chrome",
  });

  assert.ok(entry.id);
  assert.equal(entry.url, "https://youtube.com/watch?v=abc");
  assert.equal(Object.hasOwn(entry, "cookiesFile"), false);
  assert.equal(Object.hasOwn(entry, "cookiesFromBrowser"), false);
  assert.equal(history.list({ query: "sample", platform: "youtube" }).length, 1);
  assert.equal(history.list({ platform: "instagram" }).length, 0);
  assert.equal(history.find(entry.id).filePath, mediaPath);

  history.clear();
  assert.deepEqual(history.list(), []);
  assert.equal(fs.readFileSync(mediaPath, "utf8"), "media");
});

test("history stores no URL credentials or token-like query parameters", () => {
  assert.equal(
    sanitizeSourceUrl("https://name:secret@example.com/video?token=abc&api_key=xyz&id=123#access_token=fragment"),
    "https://example.com/video?id=123",
  );
});

test("history path uses the user data directory on each supported OS", () => {
  assert.match(defaultHistoryPath("win32", "/home/test"), /Ultra Media Downloader[\\/]history\.jsonl$/);
  assert.match(defaultHistoryPath("darwin", "/home/test"), /Library[\\/]Application Support[\\/]Ultra Media Downloader[\\/]history\.jsonl$/);
  assert.match(defaultHistoryPath("linux", "/home/test"), /ultra-media-downloader[\\/]history\.jsonl$/);
});
