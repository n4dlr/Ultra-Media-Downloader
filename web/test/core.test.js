"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  getDefaultDownloadRoot,
  validateYouTubeUrl,
  normalizeOptions,
  sanitizeFilename,
  resolveOutputDir,
  buildFetchArgs,
  buildDownloadArgs,
  parsePlaylistJson,
  formatDuration,
  parseProgressLine,
  getMimeType,
  parseTimecode,
  validateTimeRange,
  appendTimeSection,
  appendSubtitleOptions,
} = require("../lib/core");

test("default download folder uses the new name and preserves an existing legacy folder", () => {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "ultra-media-home-"));
  try {
    const downloadsDir = path.join(homeDir, "Downloads");
    const newDir = path.join(downloadsDir, "Ultra Media Downloader");
    assert.equal(getDefaultDownloadRoot(homeDir), newDir);

    const legacyDir = path.join(downloadsDir, "YouTube Ultra");
    fs.mkdirSync(legacyDir, { recursive: true });
    assert.equal(getDefaultDownloadRoot(homeDir), legacyDir);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test("validateYouTubeUrl accepts valid YouTube hosts", () => {
  const validUrls = [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/playlist?list=PL123456",
    "https://m.youtube.com/watch?v=abc123",
    "https://music.youtube.com/watch?v=xyz789",
    "https://youtu.be/dQw4w9WgXcQ",
    "http://youtu.be/dQw4w9WgXcQ",
  ];

  for (const url of validUrls) {
    const res = validateYouTubeUrl(url);
    assert.equal(res.ok, true, `Should accept ${url}`);
    assert.ok(res.url.startsWith("http"));
  }
});

test("validateYouTubeUrl blocks invalid schemes, SSRF hosts, credentials and flag injection", () => {
  const invalidUrls = [
    "",
    "   ",
    null,
    "--exec=id",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "ftp://youtube.com/video",
    "https://evil.com/watch?v=123",
    "https://127.0.0.1:8080/admin",
    "https://user:pass@youtube.com/watch?v=123",
    "https://youtube.com/" + "a".repeat(2050),
  ];

  for (const url of invalidUrls) {
    const res = validateYouTubeUrl(url);
    assert.equal(res.ok, false, `Should reject ${String(url).slice(0, 40)}`);
    assert.ok(res.error && res.error.length > 0);
  }
});

test("normalizeOptions clamps concurrency and falls back safely", () => {
  assert.deepEqual(normalizeOptions({}), { format: "mp4", quality: "best", concurrency: 2 });
  assert.deepEqual(normalizeOptions({ format: "mp3", quality: "720", concurrency: 45 }), {
    format: "mp3",
    quality: "720",
    concurrency: 45,
  });
  assert.deepEqual(normalizeOptions({ format: "mp3", quality: "720", concurrency: 999 }), {
    format: "mp3",
    quality: "720",
    concurrency: 200,
  });
  assert.deepEqual(normalizeOptions({ format: "exe", quality: "4k", concurrency: -5 }), {
    format: "mp4",
    quality: "best",
    concurrency: 1,
  });
});

test("sanitizeFilename strips forbidden characters and enforces fallback", () => {
  assert.equal(sanitizeFilename('My <bad>:"file"/name?|*\n  test'), "My _bad___file__name____ test");
  assert.equal(sanitizeFilename("   ", "fallback_name"), "fallback_name");
  assert.equal(sanitizeFilename("a".repeat(200)).length, 120);
});

test("buildFetchArgs uses -- separator before URL", () => {
  const url = "https://www.youtube.com/playlist?list=PL123";
  const args = buildFetchArgs(url);
  assert.ok(args.includes("--flat-playlist"));
  assert.ok(args.includes("--dump-single-json"));
  assert.equal(args[args.length - 2], "--");
  assert.equal(args[args.length - 1], url);
});

test("strict timecodes reject invalid values and build the yt-dlp cut section", () => {
  assert.deepEqual(parseTimecode("01:02:03"), { ok: true, seconds: 3723 });
  assert.equal(parseTimecode("1:02:03").ok, false);
  assert.equal(parseTimecode("00:60:00").ok, false);
  assert.equal(validateTimeRange("00:00:10", "00:00:09").ok, false);
  assert.deepEqual(validateTimeRange("00:00:10", "00:00:20"), {
    ok: true,
    startSeconds: 10,
    endSeconds: 20,
  });

  const args = ["--format", "mp4", "--", "https://youtube.com/watch?v=abc"];
  appendTimeSection(args, { cutStart: "00:00:10", cutEnd: "00:00:20" });
  assert.ok(args.includes("--force-keyframes-at-cuts"));
  assert.ok(args.includes("*00:00:10-00:00:20"));
  assert.equal(args.at(-2), "--");
});

test("subtitle arguments select manual and automatic tracks and validate language tokens", () => {
  const args = ["--", "https://youtube.com/watch?v=abc"];
  appendSubtitleOptions(args, {
    subtitlesEnabled: true,
    subtitleLanguage: "az,en",
    subtitleMode: "embed",
  });
  assert.ok(args.includes("--write-subs"));
  assert.ok(args.includes("--write-auto-subs"));
  assert.ok(args.includes("--embed-subs"));
  assert.ok(args.includes("az,en"));
  assert.throws(() => appendSubtitleOptions(["--", "u"], {
    subtitlesEnabled: true,
    subtitleLanguage: ";touch",
  }), /Subtitr dili düzgün deyil/);
});

test("buildDownloadArgs supports mp4 quality, mp3 and wav safely", () => {
  const url = "https://www.youtube.com/watch?v=abc";
  const mp4 = buildDownloadArgs({ url, format: "mp4", quality: "720", outputDir: "/tmp/out", title: "Demo" });
  assert.ok(mp4.includes("--merge-output-format"));
  assert.ok(mp4.some((a) => a.includes("height<=720")));
  assert.equal(mp4[mp4.length - 2], "--");
  assert.equal(mp4[mp4.length - 1], url);

  const mp3 = buildDownloadArgs({ url, format: "mp3", quality: "best", outputDir: "/tmp/out", title: "Song" });
  assert.ok(mp3.includes("-x"));
  assert.ok(mp3.includes("mp3"));

  const wav = buildDownloadArgs({ url, format: "wav", quality: "best", outputDir: "/tmp/out", title: "Wave" });
  assert.ok(wav.includes("wav"));
});

test("parsePlaylistJson parses single video and multi-entry playlist", () => {
  const single = parsePlaylistJson(
    JSON.stringify({ id: "vid1", title: "Single Video", duration: 125, uploader: "TestCh" })
  );
  assert.equal(single.isPlaylist, false);
  assert.equal(single.entries.length, 1);
  assert.equal(single.entries[0].duration, "2:05");
  assert.equal(single.entries[0].url, "https://www.youtube.com/watch?v=vid1");

  const list = parsePlaylistJson(
    JSON.stringify({
      title: "My List",
      entries: [
        { id: "a1", title: "One", duration: 3661 },
        { id: "b2", title: "Two", duration: 59 },
      ],
    })
  );
  assert.equal(list.isPlaylist, true);
  assert.equal(list.title, "My List");
  assert.equal(list.entries.length, 2);
  assert.equal(list.entries[0].duration, "1:01:01");
  assert.equal(list.entries[1].duration, "0:59");
});

test("formatDuration handles zero and invalid values", () => {
  assert.equal(formatDuration(0), "");
  assert.equal(formatDuration(-10), "");
  assert.equal(formatDuration("bad"), "");
  assert.equal(formatDuration(65), "1:05");
});

test("parseProgressLine extracts download percentage, destination and already downloaded", () => {
  const p = parseProgressLine("[download]  42.5% of ~12.34MiB at 2.10MiB/s ETA 00:04");
  assert.deepEqual(p, {
    type: "progress",
    percent: 42.5,
    size: "12.34MiB",
    speed: "2.10MiB/s",
    eta: "00:04",
  });

  const d = parseProgressLine("[download] Destination: /tmp/out/video.mp4");
  assert.deepEqual(d, { type: "file", filePath: "/tmp/out/video.mp4" });

  const m = parseProgressLine('[Merger] Merging formats into "/tmp/out/final.mp4"');
  assert.deepEqual(m, { type: "file", filePath: "/tmp/out/final.mp4" });

  const a = parseProgressLine("[download] /tmp/out/old.mp4 has already been downloaded");
  assert.deepEqual(a, { type: "file", filePath: "/tmp/out/old.mp4", already: true });

  assert.equal(parseProgressLine("unrelated output"), null);
});

test("resolveOutputDir resolves valid paths and rejects null bytes", () => {
  const ok = resolveOutputDir("~/Downloads/MyVideos");
  assert.equal(ok.ok, true);
  assert.ok(ok.dir.endsWith("Downloads/MyVideos") || ok.dir.endsWith("Downloads\\MyVideos"));

  const bad = resolveOutputDir("/tmp/bad\0path");
  assert.equal(bad.ok, false);
});

test("buildDownloadArgs supports sequential prefix before title", () => {
  const args = buildDownloadArgs({
    url: "https://www.youtube.com/watch?v=abc",
    format: "mp4",
    quality: "1080",
    outputDir: "/tmp/pl",
    title: "Linux Dersi",
    prefix: "01 -",
  });
  const outIdx = args.indexOf("-o");
  assert.ok(outIdx !== -1);
  assert.ok(args[outIdx + 1].includes("01 - Linux Dersi"));
});

test("getMimeType maps known extensions and falls back", () => {
  assert.equal(getMimeType("index.html"), "text/html; charset=utf-8");
  assert.equal(getMimeType("song.MP3"), "audio/mpeg");
  assert.equal(getMimeType("archive.bin"), "application/octet-stream");
});
