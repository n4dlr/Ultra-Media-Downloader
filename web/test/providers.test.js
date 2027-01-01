"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const providers = require("../lib/providers");
const { sanitizeFilename } = require("../lib/core");
const { buildCookieArgs, classifyError } = require("../lib/providers/common");
const { parseSubtitlesJson } = require("../lib/providers/common");

test("Provider registry resolves YouTube URLs and detects types", () => {
  const res1 = providers.validateAnyUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(res1.ok, true);
  assert.equal(res1.platform, "youtube");
  assert.equal(res1.type, "video");

  const res2 = providers.validateAnyUrl("https://youtube.com/playlist?list=PL12345");
  assert.equal(res2.ok, true);
  assert.equal(res2.platform, "youtube");
  assert.equal(res2.type, "playlist");

  const bad = providers.validateAnyUrl("https://evil.example.com/video");
  assert.equal(bad.ok, false);
});

test("YouTube provider buildDownload includes MP3 bitrate and metadata flags", () => {
  const yt = providers.getProvider("youtube");
  const spec = yt.buildDownload(
    { url: "https://www.youtube.com/watch?v=abc", title: "My Song" },
    { format: "mp3", audioBitrate: "320", outputDir: "/tmp/out" }
  );
  assert.equal(spec.tool, "yt-dlp");
  assert.ok(spec.args.includes("320K"));
  assert.ok(spec.args.includes("--add-metadata"));
  assert.ok(spec.args.includes("--embed-thumbnail"));
  assert.equal(spec.args[spec.args.length - 2], "--");
});

test("YouTube download supports time cuts and subtitles with explicit/automatic language lists", () => {
  const youtube = providers.getProvider("youtube");
  const spec = youtube.buildDownload(
    { url: "https://www.youtube.com/watch?v=abc", title: "Video" },
    {
      format: "mp4",
      outputDir: "/tmp/out",
      cutStart: "00:00:10",
      cutEnd: "00:00:20",
      subtitlesEnabled: true,
      subtitleLanguage: "az,en",
      subtitleMode: "srt",
    }
  );
  assert.ok(spec.args.includes("--download-sections"));
  assert.ok(spec.args.includes("*00:00:10-00:00:20"));
  assert.ok(spec.args.includes("--force-keyframes-at-cuts"));
  assert.ok(spec.args.includes("--write-subs"));
  assert.ok(spec.args.includes("--write-auto-subs"));
  assert.ok(spec.args.includes("--convert-subs"));
  assert.equal(spec.args.at(-2), "--");
});

test("subtitle metadata separates manual and automatically generated languages", () => {
  const result = parseSubtitlesJson(JSON.stringify({
    subtitles: { az: [{ name: "Azərbaycan" }] },
    automatic_captions: { en: [{ name: "English (auto)" }] },
  }));
  assert.deepEqual(result.subtitles, [{ code: "az", name: "Azərbaycan" }]);
  assert.deepEqual(result.automaticSubtitles, [{ code: "en", name: "English (auto)" }]);
});

test("sanitizeFilename rejects Windows reserved device names and traversal", () => {
  assert.equal(sanitizeFilename("CON", "safe"), "safe");
  assert.equal(sanitizeFilename("nul.txt", "safe"), "safe");
  assert.equal(sanitizeFilename("COM1", "safe"), "safe");
  assert.equal(sanitizeFilename("..", "safe"), "safe");
  assert.equal(sanitizeFilename("hello...", "safe"), "hello");
});

test("buildCookieArgs respects cookiesEnabled=false and allowlists browsers", () => {
  assert.deepEqual(
    buildCookieArgs({ cookiesEnabled: false, cookiesFromBrowser: "chrome" }),
    []
  );
  assert.deepEqual(
    buildCookieArgs({ cookiesEnabled: true, cookiesFromBrowser: "chrome" }),
    ["--cookies-from-browser", "chrome"]
  );
  assert.deepEqual(
    buildCookieArgs({ cookiesEnabled: true, cookiesFromBrowser: "evil-browser;rm" }),
    []
  );
});

test("classifyError detects 429, checkpoint, private account, and no-audio", () => {
  assert.equal(classifyError("HTTP Error 429: Too Many Requests").pauseQueue, true);
  assert.equal(classifyError("challenge_required checkpoint").pauseQueue, true);
  assert.equal(classifyError("This account is private").code, "PRIVATE_ACCOUNT");
  assert.equal(classifyError("Output file does not contain any audio stream").code, "NO_AUDIO");
});
