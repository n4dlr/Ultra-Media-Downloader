"use strict";

const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");

const ALLOWED_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

const ALLOWED_FORMATS = new Set(["mp4", "mp3", "wav"]);
const ALLOWED_QUALITIES = new Set(["best", "1080", "720", "480", "360"]);
const MAX_CONCURRENCY = 200;

function getDefaultDownloadRoot(homeDir = os.homedir()) {
  const legacyDir = path.join(homeDir, "Downloads", "YouTube Ultra");
  try {
    if (fs.statSync(legacyDir).isDirectory()) return legacyDir;
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  return path.join(homeDir, "Downloads", "Ultra Media Downloader");
}

const PROGRESS_RE =
  /\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?([^\s]+)(?:\s+at\s+([^\s]+))?(?:\s+ETA\s+([^\s]+))?/i;

const DESTINATION_RE =
  /\[(?:download|ExtractAudio|Merger)\]\s+(?:Destination:\s+|Merging formats into\s+"?)(.+?)"?$/i;

const ALREADY_RE = /\[download\]\s+(.+?)\s+has already been downloaded/i;

/**
 * Validates that a user-supplied URL is a safe http/https YouTube URL.
 * Blocks SSRF, file://, javascript:, credentials, and flag injection.
 */
function validateYouTubeUrl(raw) {
  if (typeof raw !== "string") {
    return { ok: false, error: "Link mətn formatında olmalıdır." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "YouTube linkini daxil edin." };
  }
  if (trimmed.length > 2048) {
    return { ok: false, error: "Link həddindən artıq uzundur." };
  }
  if (trimmed.startsWith("-")) {
    return { ok: false, error: "Yanlış link formatı." };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Etibarlı URL daxil edin (https://youtube.com/...)." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Yalnız http:// və https:// linklərinə icazə verilir." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Linkdə istifadəçi/parol olmamalıdır." };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return { ok: false, error: "Yalnız YouTube linkləri (youtube.com, youtu.be) dəstəklənir." };
  }

  return { ok: true, url: parsed.toString() };
}

function normalizeOptions(input = {}) {
  const format = ALLOWED_FORMATS.has(input.format) ? input.format : "mp4";
  const quality = ALLOWED_QUALITIES.has(String(input.quality)) ? String(input.quality) : "best";
  const rawConc = Number.parseInt(input.concurrency, 10);
  const concurrency = Number.isFinite(rawConc)
    ? Math.min(MAX_CONCURRENCY, Math.max(1, rawConc))
    : 2;
  return { format, quality, concurrency };
}

const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

function sanitizeFilename(name, fallback = "video") {
  let cleaned = String(name || "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (!cleaned || cleaned === "." || cleaned === ".." || WINDOWS_RESERVED_RE.test(cleaned)) {
    return fallback;
  }
  // Strip trailing dots/spaces (forbidden on Windows)
  cleaned = cleaned.replace(/[. ]+$/, "").trim();
  if (!cleaned || WINDOWS_RESERVED_RE.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

/**
 * Builds yt-dlp CLI arguments as an array (never interpolated into a shell).
 */
function buildFetchArgs(url) {
  return [
    "--flat-playlist",
    "--dump-single-json",
    "--no-warnings",
    "--ignore-errors",
    "--",
    url,
  ];
}

function resolveOutputDir(rawDir, fallbackDir = getDefaultDownloadRoot()) {
  if (typeof rawDir !== "string" || !rawDir.trim()) {
    return { ok: true, dir: path.resolve(fallbackDir) };
  }
  const trimmed = rawDir.trim();
  if (trimmed.includes("\0")) {
    return { ok: false, error: "Qovluq yolunda icazəsiz simvol var." };
  }
  if (trimmed.length > 512) {
    return { ok: false, error: "Qovluq yolu həddindən artıq uzundur." };
  }
  const expanded = trimmed === "~"
    ? os.homedir()
    : trimmed.startsWith("~/") || trimmed.startsWith("~\\")
      ? path.join(os.homedir(), trimmed.slice(2))
      : trimmed;
  return { ok: true, dir: path.resolve(expanded) };
}

function escapeYtDlpTemplate(value) {
  return String(value || "").replace(/%/g, "%%");
}

function parseTimecode(value) {
  if (typeof value !== "string" || !/^\d{2}:\d{2}:\d{2}$/.test(value)) {
    return { ok: false, error: "Vaxt HH:MM:SS formatında olmalıdır." };
  }
  const [hours, minutes, seconds] = value.split(":").map(Number);
  if (minutes > 59 || seconds > 59) {
    return { ok: false, error: "Dəqiqə və saniyə 00–59 aralığında olmalıdır." };
  }
  return { ok: true, seconds: hours * 3600 + minutes * 60 + seconds };
}

function validateTimeRange(start, end) {
  const parsedStart = parseTimecode(start);
  if (!parsedStart.ok) return parsedStart;
  const parsedEnd = parseTimecode(end);
  if (!parsedEnd.ok) return parsedEnd;
  if (parsedEnd.seconds <= parsedStart.seconds) {
    return { ok: false, error: "Son vaxt başlanğıcdan sonra olmalıdır." };
  }
  return { ok: true, startSeconds: parsedStart.seconds, endSeconds: parsedEnd.seconds };
}

function appendTimeSection(args, options = {}) {
  if (!options.cutStart && !options.cutEnd) return args;
  const range = validateTimeRange(options.cutStart, options.cutEnd);
  if (!range.ok) throw new Error(range.error);
  const index = args.lastIndexOf("--");
  if (index < 0) throw new Error("Yükləmə əmrlərində URL ayırıcısı tapılmadı.");
  args.splice(index, 0, "--download-sections", `*${options.cutStart}-${options.cutEnd}`, "--force-keyframes-at-cuts");
  return args;
}

function appendSubtitleOptions(args, options = {}) {
  if (!options.subtitlesEnabled) return args;
  const language = String(options.subtitleLanguage || "all");
  if (language !== "all" && !/^[a-zA-Z0-9._-]{1,32}(,[a-zA-Z0-9._-]{1,32})*$/.test(language)) {
    throw new Error("Subtitr dili düzgün deyil.");
  }
  const index = args.lastIndexOf("--");
  if (index < 0) throw new Error("Yükləmə əmrlərində URL ayırıcısı tapılmadı.");
  const flags = ["--write-subs", "--write-auto-subs", "--sub-langs", language];
  if (options.subtitleMode === "embed") flags.push("--embed-subs");
  else flags.push("--convert-subs", "srt");
  args.splice(index, 0, ...flags);
  return args;
}

function buildDownloadArgs({ url, format, quality, outputDir, title, prefix = "" }) {
  const opts = normalizeOptions({ format, quality });
  const sanitizedTitle = title ? sanitizeFilename(title, "") : "";
  const safeBase = sanitizedTitle ? escapeYtDlpTemplate(sanitizedTitle) : "%(title).120B";
  const safePrefix = prefix ? escapeYtDlpTemplate(sanitizeFilename(prefix, "").trim()) + " " : "";
  const safeDir = escapeYtDlpTemplate(outputDir);
  const template = path.join(safeDir, `${safePrefix}${safeBase} [%(id)s].%(ext)s`);

  const args = [
    "--newline",
    "--no-color",
    "--no-warnings",
    "--continue",
    "--no-overwrites",
    "--no-playlist",
    "--print",
    "after_move:__FINAL_FILE__:%(filepath)s",
    "-o",
    template,
  ];

  if (opts.format === "mp3") {
    args.push("-x", "--audio-format", "mp3", "--audio-quality", "0");
  } else if (opts.format === "wav") {
    args.push("-x", "--audio-format", "wav");
  } else {
    const heightLimit =
      opts.quality === "best"
        ? "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best"
        : `bestvideo[height<=${opts.quality}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${opts.quality}]+bestaudio/best[height<=${opts.quality}]/best`;
    args.push("-f", heightLimit, "--merge-output-format", "mp4");
  }

  args.push("--", url);
  return args;
}

/**
 * Parses yt-dlp --flat-playlist --dump-single-json output into clean entries.
 */
function parsePlaylistJson(jsonText, fallbackUrl = "") {
  const data = JSON.parse(jsonText);
  if (!data || typeof data !== "object") return { title: "YouTube", entries: [] };

  const rawEntries = Array.isArray(data.entries) ? data.entries : [data];
  const entries = [];

  for (const item of rawEntries) {
    if (!item || typeof item !== "object") continue;
    const id = item.id || "";
    const url =
      item.webpage_url ||
      (item.url && /^https?:\/\//i.test(item.url)
        ? item.url
        : id
          ? `https://www.youtube.com/watch?v=${id}`
          : fallbackUrl);
    if (!url) continue;

    const thumb =
      item.thumbnail ||
      (Array.isArray(item.thumbnails) && item.thumbnails.length
        ? item.thumbnails[item.thumbnails.length - 1].url
        : id
          ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
          : "");

    entries.push({
      index: entries.length + 1,
      id: id || String(entries.length + 1),
      title: String(item.title || `Video ${entries.length + 1}`),
      url,
      duration: formatDuration(item.duration),
      channel: String(item.uploader || item.channel || data.uploader || data.channel || ""),
      thumbnail: typeof thumb === "string" ? thumb : "",
    });
  }

  return {
    title: String(data.title || (entries[0] && entries[0].title) || "YouTube Siyahısı"),
    isPlaylist: Array.isArray(data.entries) && data.entries.length > 1,
    entries,
  };
}

function formatDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return "";
  const s = Math.floor(n);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function parseProgressLine(line) {
  if (typeof line !== "string") return null;
  const trimmed = line.trim();
  if (trimmed.startsWith("__FINAL_FILE__:")) {
    const filePath = trimmed.slice("__FINAL_FILE__:".length).trim();
    if (filePath) return { type: "file", filePath, final: true };
  }
  const m = trimmed.match(PROGRESS_RE);
  if (m) {
    return {
      type: "progress",
      percent: Math.min(100, Math.max(0, Number.parseFloat(m[1]))),
      size: m[2] || "",
      speed: m[3] || "",
      eta: m[4] || "",
    };
  }
  const dest = trimmed.match(DESTINATION_RE);
  if (dest) {
    return { type: "file", filePath: dest[1].trim() };
  }
  const already = trimmed.match(ALREADY_RE);
  if (already) {
    return { type: "file", filePath: already[1].trim(), already: true };
  }
  return null;
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

function getMimeType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

module.exports = {
  ALLOWED_HOSTS,
  ALLOWED_FORMATS,
  ALLOWED_QUALITIES,
  MAX_CONCURRENCY,
  validateYouTubeUrl,
  normalizeOptions,
  sanitizeFilename,
  escapeYtDlpTemplate,
  parseTimecode,
  validateTimeRange,
  appendTimeSection,
  appendSubtitleOptions,
  getDefaultDownloadRoot,
  resolveOutputDir,
  buildFetchArgs,
  buildDownloadArgs,
  parsePlaylistJson,
  formatDuration,
  parseProgressLine,
  getMimeType,
};
