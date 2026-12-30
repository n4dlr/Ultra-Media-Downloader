"use strict";

const core = require("../core");
const { resolveYtDlp, spawnCollect, buildCookieArgs, listSubtitles } = require("./common");

const ALLOWED_HOSTS = core.ALLOWED_HOSTS;

function match(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  try {
    const u = new URL(rawUrl.trim());
    return ALLOWED_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function validate(rawUrl) {
  return core.validateYouTubeUrl(rawUrl);
}

function detectType(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    if (u.searchParams.has("list") || u.pathname.includes("/playlist")) {
      return "playlist";
    }
    return "video";
  } catch {
    return "unknown";
  }
}

async function list(rawUrl, options = {}) {
  const check = validate(rawUrl);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const cookieArgs = buildCookieArgs(options);
  const args = [
    "--flat-playlist",
    "--dump-single-json",
    "--no-warnings",
    "--ignore-errors",
    ...cookieArgs,
    "--",
    check.url,
  ];
  const ytBin = resolveYtDlp();
  const res = await spawnCollect(ytBin, args, { idleTimeoutMs: 120000, maxTimeoutMs: 300000 });
  if (res.code !== 0 && !res.stdout.trim()) {
    const msg =
      String(res.stderr || "").split(/\r?\n/).filter(Boolean).pop() || "Məlumat alınmadı.";
    throw new Error(msg);
  }
  let parsed;
  try {
    parsed = core.parsePlaylistJson(res.stdout, check.url);
  } catch (parseErr) {
    throw new Error(`Playlist məlumatı oxunmadı: ${parseErr.message}`);
  }
  return {
    platform: "youtube",
    type: parsed.isPlaylist ? "playlist" : detectType(check.url),
    title: parsed.title,
    isPlaylist: parsed.isPlaylist,
    profile: null,
    entries: parsed.entries.map((e) => ({ ...e, platform: "youtube", mediaType: "video" })),
  };
}

function buildDownload(item, options = {}) {
  const format = options.format || "mp4";
  const args = core.buildDownloadArgs({
    url: item.url,
    format,
    quality: options.quality || "best",
    outputDir: options.outputDir,
    title: item.title,
    prefix: options.prefix || "",
  });

  // Insert extra flags before the "--" separator
  const sepIdx = args.lastIndexOf("--");
  const extra = [];

  if (format === "mp3") {
    const bitrate = ["128", "192", "320"].includes(String(options.audioBitrate))
      ? `${options.audioBitrate}K`
      : null;
    if (bitrate) {
      const qIdx = args.indexOf("--audio-quality");
      if (qIdx !== -1 && args[qIdx + 1]) {
        args[qIdx + 1] = bitrate;
      }
    }
    extra.push("--add-metadata", "--embed-thumbnail");
  }

  const cookieArgs = buildCookieArgs(options);
  if (cookieArgs.length) extra.push(...cookieArgs);

  if (options.archiveFile) {
    extra.push("--download-archive", options.archiveFile);
  }

  if (extra.length && sepIdx !== -1) {
    args.splice(sepIdx, 0, ...extra);
  }

  core.appendTimeSection(args, options);
  core.appendSubtitleOptions(args, options);
  return { tool: "yt-dlp", bin: resolveYtDlp(), args };
}

async function getSubtitles(rawUrl, options = {}) {
  const check = validate(rawUrl);
  if (!check.ok) throw new Error(check.error);
  return listSubtitles(check.url, options);
}

function parseProgress(line) {
  return core.parseProgressLine(line);
}

module.exports = {
  id: "youtube",
  label: "YouTube",
  maxConcurrency: 200,
  match,
  validate,
  detectType,
  getSubtitles,
  list,
  buildDownload,
  parseProgress,
};
