"use strict";

const path = require("node:path");
const core = require("../core");
const common = require("./common");
const {
  resolveYtDlp,
  resolveGalleryDl,
  validatePlatformUrl,
  resolveShortUrl,
  buildCookieArgs,
  classifyError,
} = common;

const ALLOWED_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);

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
  return validatePlatformUrl(rawUrl, {
    allowedHosts: ALLOWED_HOSTS,
    allowHttp: false,
    platformLabel: "TikTok",
    example: "https://www.tiktok.com/@istifadeci/video/123456",
  });
}

function extractUsername(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const m = u.pathname.match(/\/@([^/?#]+)/);
    return m ? m[1] : "";
  } catch {
    return "";
  }
}

function detectType(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    const host = u.hostname.toLowerCase();
    if (SHORT_HOSTS.has(host)) return "video";
    const p = u.pathname;
    if (/\/@[^/]+\/video\/\d+/i.test(p)) return "video";
    if (/\/@[^/]+\/photo\/\d+/i.test(p)) return "photo";
    if (/\/@[^/]+\/avatar\/?$/i.test(p)) return "avatar";
    if (/\/@[^/]+\/reposts\/?$/i.test(p)) return "reposts";
    if (/\/@[^/]+(\/posts)?\/?$/i.test(p)) return "profile";
    return "video";
  } catch {
    return "unknown";
  }
}

function checkTikTokPrivacy(meta) {
  if (!meta || typeof meta !== "object") return { known: false, isPrivate: null };
  if (meta.privateAccount === true || meta.secret === true || meta.is_private === true) {
    return { known: true, isPrivate: true };
  }
  if (meta.privateAccount === false || meta.secret === false || meta.is_private === false) {
    return { known: true, isPrivate: false };
  }
  return { known: false, isPrivate: null };
}

function assertTikTokPublic(privacy) {
  if (!privacy.known) {
    throw new Error("TikTok hesabının açıq/gizli statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
  }
  if (privacy.isPrivate) {
    throw new Error("Bu hesab gizlidir. Yalnız açıq hesablar dəstəklənir.");
  }
}

function assertTikTokAuthenticatedAccess(privacy, options = {}) {
  if (!privacy.known) {
    throw new Error("TikTok hesabının açıq/gizli statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
  }
  if (privacy.isPrivate && !common.hasCookieAuthentication(options)) {
    throw new Error("Bu hesab gizlidir. Cookie və ya brauzer cookieləri ilə giriş təsdiqlənməlidir.");
  }
}

async function checkTikTokProfilePrivacy(username, options = {}) {
  if (!username) {
    throw new Error("TikTok profilinin istifadəçi adı müəyyən edilmədi. Yükləmə dayandırıldı.");
  }
  const cookieArgs = buildCookieArgs(options);
  const args = ["--simulate", "-j", ...cookieArgs, "--", `https://www.tiktok.com/@${username}/avatar`];
  const res = await common.spawnCollect(resolveGalleryDl(), args, { idleTimeoutMs: 60000 });
  if (res.code !== 0 && !res.stdout.trim()) {
    const classified = classifyError(res.stderr);
    throw new Error(classified.message || "TikTok hesabının statusu yoxlanılmadı. Yükləmə dayandırıldı.");
  }
  const parsed = parseTikTokGalleryDlEntries(res.stdout, `https://www.tiktok.com/@${username}/avatar`, "avatar");
  assertTikTokAuthenticatedAccess(parsed.privacy, options);
  return parsed;
}

function parseGalleryDlStream(stdout) {
  const records = [];
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    // gallery-dl -j sometimes outputs one JSON array or NDJSON
    for (const line of String(stdout || "").split(/\r?\n/)) {
      const t = line.trim();
      if (!t) continue;
      try {
        records.push(JSON.parse(t));
      } catch {
        /* ignore */
      }
    }
    return records;
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      if (Array.isArray(item) && item.length >= 2) {
        records.push(item);
      }
    }
  }
  return records;
}

function parseTikTokGalleryDlEntries(stdout, fallbackUrl, section = "posts") {
  const records = parseGalleryDlStream(stdout);
  const entries = [];
  let profile = null;
  let privacy = { known: false, isPrivate: null };

  for (const rec of records) {
    if (!Array.isArray(rec)) continue;
    const tag = rec[0];
    const payload = tag === 2 ? rec[1] : tag === 3 ? rec[2] : null;
    if (!payload || typeof payload !== "object") continue;

    const pCheck = checkTikTokPrivacy(payload);
    if (pCheck.known) privacy = pCheck;

    const author = payload.author || {};
    const authorPrivacy = checkTikTokPrivacy(author);
    if (authorPrivacy.known) privacy = authorPrivacy;

    if (!profile && (payload.uniqueId || author.uniqueId || payload.avatarLarger || author.avatarLarger)) {
      const username = payload.uniqueId || author.uniqueId || extractUsername(fallbackUrl);
      profile = {
        username,
        nickname: payload.nickname || author.nickname || username,
        avatar: payload.avatarLarger || author.avatarLarger || payload.avatarMedium || "",
        isPrivate: privacy.known ? privacy.isPrivate : null,
      };
    }

    if (section === "avatar") {
      const avatarUrl = payload.avatarLarger || payload.avatarMedium || (tag === 3 ? rec[1] : "");
      if (avatarUrl && !entries.length) {
        const username = payload.uniqueId || extractUsername(fallbackUrl) || "tiktok_user";
        entries.push({
          index: 1,
          id: `avatar_${username}`,
          title: `${username} - Profil şəkli (DP)`,
          url: `https://www.tiktok.com/@${username}/avatar`,
          directUrl: avatarUrl,
          thumbnail: avatarUrl,
          duration: "",
          channel: payload.nickname || username,
          platform: "tiktok",
          mediaType: "image",
        });
      }
      continue;
    }

    const id = String(payload.id || payload.aweme_id || "");
    const authorId = author.uniqueId || payload.author_id || extractUsername(fallbackUrl);
    const itemUrl =
      payload.webpage_url ||
      (id && authorId ? `https://www.tiktok.com/@${authorId}/video/${id}` : "");
    if (!itemUrl && tag !== 3) continue;

    // Deduplicate by id
    if (id && entries.some((e) => e.id === id)) continue;

    const thumb =
      (payload.video && (payload.video.cover || payload.video.originCover)) ||
      payload.cover ||
      "";

    entries.push({
      index: entries.length + 1,
      id: id || String(entries.length + 1),
      title: String(payload.desc || payload.title || `TikTok ${entries.length + 1}`).slice(0, 120),
      url: itemUrl || fallbackUrl,
      duration: core.formatDuration(payload.video && payload.video.duration ? payload.video.duration : payload.duration),
      channel: String(author.nickname || authorId || ""),
      thumbnail: typeof thumb === "string" ? thumb : "",
      platform: "tiktok",
      mediaType: payload.imagePost ? "photo" : "video",
    });
  }

  return { profile, privacy, entries };
}

function parseTikTokYtDlpJson(jsonText, fallbackUrl = "") {
  const data = JSON.parse(jsonText);
  if (!data || typeof data !== "object") {
    return { title: "TikTok", isPlaylist: false, profile: null, entries: [] };
  }

  const rawEntries = Array.isArray(data.entries) ? data.entries : [data];
  const entries = [];

  for (const item of rawEntries) {
    if (!item || typeof item !== "object") continue;
    let hasWatermarkOnly = false;
    const id = String(item.id || "");
    const uploader = item.uploader || item.creator || item.channel || extractUsername(fallbackUrl);
    const itemUrl =
      item.webpage_url ||
      (item.url && /^https?:\/\//i.test(item.url)
        ? item.url
        : id && uploader
          ? `https://www.tiktok.com/@${uploader}/video/${id}`
          : fallbackUrl);
    if (!itemUrl) continue;

    if (Array.isArray(item.formats) && item.formats.length) {
      const noWm = item.formats.some((f) => {
        if (!f || !f.format_id) return false;
        const fid = String(f.format_id);
        const fnote = String(f.format_note || "");
        const isWatermarkedNote = /watermark/i.test(fnote) && !/no[\s_-]*watermark/i.test(fnote);
        return !/watermark|download_addr/i.test(fid) && !isWatermarkedNote;
      });
      if (!noWm) hasWatermarkOnly = true;
    }

    const thumb =
      item.thumbnail ||
      (Array.isArray(item.thumbnails) && item.thumbnails.length
        ? item.thumbnails[item.thumbnails.length - 1].url
        : "");

    entries.push({
      index: entries.length + 1,
      id: id || String(entries.length + 1),
      title: String(item.title || item.description || `TikTok ${entries.length + 1}`).slice(0, 120),
      url: itemUrl,
      duration: core.formatDuration(item.duration),
      channel: String(uploader || ""),
      thumbnail: typeof thumb === "string" ? thumb : "",
      platform: "tiktok",
      mediaType: "video",
      watermarkWarning: hasWatermarkOnly,
    });
  }

  const username = extractUsername(fallbackUrl) || (entries[0] && entries[0].channel) || "";
  const isPlaylist = Array.isArray(data.entries) && data.entries.length > 0;
  return {
    title: String(data.title || (entries[0] && entries[0].title) || "TikTok"),
    isPlaylist,
    profile: isPlaylist && username ? { username, nickname: data.channel || username, avatar: "", isPrivate: null } : null,
    entries,
  };
}

async function list(rawUrl, options = {}) {
  const check = validate(rawUrl);
  if (!check.ok) throw new Error(check.error);

  let targetUrl = check.url;
  const host = check.host;
  if (SHORT_HOSTS.has(host)) {
    targetUrl = await resolveShortUrl(targetUrl, ALLOWED_HOSTS);
    const recheck = validate(targetUrl);
    if (!recheck.ok) throw new Error(recheck.error);
    targetUrl = recheck.url;
  }

  const type = options.section || detectType(targetUrl);
  if (type === "highlights") {
    throw new Error("TikTok-da Instagram Highlights bölməsi yoxdur; TikTok Stories ayrıca dəstəklənmir.");
  }
  const username = extractUsername(targetUrl);
  const cookieArgs = buildCookieArgs(options);
  const limit = Number.parseInt(options.limit, 10);
  const cursor = Math.max(1, Number.parseInt(options.cursor, 10) || 1);
  let verifiedProfile = null;

  if (username && ["profile", "posts", "highlights"].includes(type)) {
    const profileInfo = await checkTikTokProfilePrivacy(username, options);
    verifiedProfile = profileInfo.profile;
  }

  if (type === "avatar" || type === "reposts" || type === "photo") {
    const gUrl =
      type === "avatar" && username
        ? `https://www.tiktok.com/@${username}/avatar`
        : type === "reposts" && username
          ? `https://www.tiktok.com/@${username}/reposts`
          : targetUrl;
    const args = ["--simulate", "-j", ...cookieArgs];
    if (Number.isFinite(limit) && limit > 0 && type !== "avatar") {
      args.push("--range", `${cursor}-${cursor + limit - 1}`);
    }
    args.push("--", gUrl);

    const res = await common.spawnCollect(resolveGalleryDl(), args, { idleTimeoutMs: 120000 });
    if (res.code !== 0 && !res.stdout.trim()) {
      const classified = classifyError(res.stderr);
      throw new Error(classified.message || res.stderr.split(/\r?\n/).filter(Boolean).pop() || "TikTok məlumatı alınmadı.");
    }
    const parsed = parseTikTokGalleryDlEntries(res.stdout, gUrl, type);
    assertTikTokAuthenticatedAccess(parsed.privacy, options);
    return {
      platform: "tiktok",
      type,
      title: username ? `@${username} — ${type}` : "TikTok",
      isPlaylist: parsed.entries.length > 1 || type === "reposts",
      profile: parsed.profile,
      entries: parsed.entries,
      hasMore: Number.isFinite(limit) && limit > 0 && parsed.entries.length >= limit,
      nextCursor: Number.isFinite(limit) && limit > 0 ? cursor + parsed.entries.length : null,
    };
  }

  if (username && ["video"].includes(type)) {
    const profileInfo = await checkTikTokProfilePrivacy(username, options);
    verifiedProfile = profileInfo.profile;
  }

  // Video or profile posts via yt-dlp
  const args = ["--flat-playlist", "--dump-single-json", "--no-warnings", "--ignore-errors", ...cookieArgs];
  if (type === "profile" && Number.isFinite(limit) && limit > 0) {
    args.push("--playlist-items", `${cursor}:${cursor + limit - 1}`);
  }
  args.push("--", targetUrl);

  const res = await common.spawnCollect(resolveYtDlp(), args, { idleTimeoutMs: 120000 });
  if (res.code !== 0 && !res.stdout.trim()) {
    const classified = classifyError(res.stderr);
    throw new Error(classified.message || res.stderr.split(/\r?\n/).filter(Boolean).pop() || "TikTok məlumatı alınmadı.");
  }

  const parsed = parseTikTokYtDlpJson(res.stdout, targetUrl);
  if (type === "profile" || type === "posts") {
    parsed.profile = verifiedProfile || parsed.profile;
    if (parsed.profile && !parsed.profile.isPrivate) parsed.profile.isPrivate = verifiedProfile ? verifiedProfile.isPrivate : null;
  }
  return {
    platform: "tiktok",
    type,
    title: parsed.title,
    isPlaylist: parsed.isPlaylist,
    profile: parsed.profile,
    entries: parsed.entries,
    hasMore: Number.isFinite(limit) && limit > 0 && parsed.entries.length >= limit,
    nextCursor: Number.isFinite(limit) && limit > 0 ? cursor + parsed.entries.length : null,
  };
}

function buildDownload(item, options = {}) {
  const mediaType = item.mediaType || detectType(item.url);
  const cookieArgs = buildCookieArgs(options);

  if (mediaType === "avatar" || mediaType === "photo" || mediaType === "image") {
    if (options.cutStart || options.cutEnd) {
      throw new Error("Vaxt aralığı kəsmə yalnız video/audio media üçün mümkündür.");
    }
    const args = [
      "-d",
      options.outputDir,
      ...cookieArgs,
      "--",
      item.url,
    ];
    return { tool: "gallery-dl", bin: resolveGalleryDl(), args };
  }

  const format = options.format || "mp4";
  const safeBase = item.title ? core.escapeYtDlpTemplate(core.sanitizeFilename(item.title, "")) : "%(title).120B";
  const safePrefix = options.prefix ? core.escapeYtDlpTemplate(core.sanitizeFilename(options.prefix, "").trim()) + " " : "";
  const safeDir = core.escapeYtDlpTemplate(options.outputDir);
  const template = path.join(safeDir, `${safePrefix}${safeBase || "%(title).120B"} [%(id)s].%(ext)s`);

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

  if (format === "mp3") {
    const bitrate = ["128", "192", "320"].includes(String(options.audioBitrate))
      ? `${options.audioBitrate}K`
      : "192K";
    args.push("-x", "--audio-format", "mp3", "--audio-quality", bitrate, "--add-metadata", "--embed-thumbnail");
  } else if (format === "wav") {
    args.push("-x", "--audio-format", "wav");
  } else {
    // Prefer non-watermarked h264/mp4 stream when available
    args.push("-S", "vcodec:h264,ext:mp4", "--merge-output-format", "mp4");
  }

  if (cookieArgs.length) args.push(...cookieArgs);
  if (options.archiveFile) args.push("--download-archive", options.archiveFile);

  args.push("--", item.url);
  core.appendTimeSection(args, options);
  core.appendSubtitleOptions(args, options);
  return { tool: "yt-dlp", bin: resolveYtDlp(), args };
}

async function getSubtitles(rawUrl, options = {}) {
  const check = validate(rawUrl);
  if (!check.ok) throw new Error(check.error);
  await assertPublicItem(check.url, options);
  return common.listSubtitles(check.url, options);
}

function parseProgress(line) {
  const yt = core.parseProgressLine(line);
  if (yt) return yt;
  if (typeof line === "string" && line.trim() && !line.trim().startsWith("[")) {
    const candidate = line.trim();
    if (path.isAbsolute(candidate) && /\.(mp4|mp3|jpg|jpeg|png|webp|m4a|wav)$/i.test(candidate)) {
      return { type: "file", filePath: candidate, final: true };
    }
  }
  return null;
}

module.exports = {
  id: "tiktok",
  label: "TikTok",
  maxConcurrency: 3,
  ALLOWED_HOSTS,
  match,
  validate,
  detectType,
  extractUsername,
  checkTikTokPrivacy,
  assertTikTokPublic,
  assertTikTokAuthenticatedAccess,
  checkTikTokProfilePrivacy,
  parseTikTokGalleryDlEntries,
  parseTikTokYtDlpJson,
  async assertPublicItem(item, options = {}) {
    const url = typeof item === "string" ? item : item && item.url;
    await list(url, options);
  },
  list,
  getSubtitles,
  buildDownload,
  parseProgress,
};
