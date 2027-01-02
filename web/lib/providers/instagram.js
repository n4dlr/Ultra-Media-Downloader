"use strict";

const path = require("node:path");
const core = require("../core");
const common = require("./common");
const {
  resolveYtDlp,
  resolveGalleryDl,
  validatePlatformUrl,
  buildCookieArgs,
  classifyError,
} = common;

const ALLOWED_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
]);

const RESERVED_PATHS = new Set([
  "p",
  "reel",
  "reels",
  "stories",
  "explore",
  "accounts",
  "direct",
  "tv",
  "about",
  "legal",
]);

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
    platformLabel: "Instagram",
    example: "https://www.instagram.com/reel/ABC123/",
  });
}

function extractUsername(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    if (!parts.length) return "";
    if (parts[0] === "stories" && parts[1] && parts[1] !== "highlights") {
      return parts[1];
    }
    if (!RESERVED_PATHS.has(parts[0].toLowerCase())) {
      return parts[0];
    }
    return "";
  } catch {
    return "";
  }
}

function detectType(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    const p = u.pathname;
    if (/^\/(reel|reels)\/[^/]+/i.test(p)) return "reel";
    if (/^\/p\/[^/]+/i.test(p)) return "post";
    if (/^\/stories\/highlights\/\d+/i.test(p)) return "highlight";
    if (/^\/[^/]+\/highlights\/?$/i.test(p)) return "highlights";
    if (/^\/[^/]+\/reposts\/?$/i.test(p)) return "reposts";
    if (/^\/[^/]+\/avatar\/?$/i.test(p)) return "avatar";
    if (/^\/stories\/[^/]+/i.test(p)) return "story";
    const username = extractUsername(rawUrl);
    if (username) return "profile";
    return "post";
  } catch {
    return "unknown";
  }
}

function checkInstagramPrivacy(meta) {
  if (!meta || typeof meta !== "object") return { known: false, isPrivate: null };
  const userObj = meta.user && typeof meta.user === "object" ? meta.user : meta;
  if (userObj.is_private === true || userObj.private === true) {
    return { known: true, isPrivate: true };
  }
  if (userObj.is_private === false || userObj.private === false) {
    return { known: true, isPrivate: false };
  }
  return { known: false, isPrivate: null };
}

function assertInstagramPublic(privacy) {
  if (!privacy.known) {
    throw new Error("Hesabın açıq/gizli statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
  }
  if (privacy.isPrivate) {
    throw new Error("Bu hesab gizlidir. Yalnız açıq hesablar dəstəklənir.");
  }
}

function assertInstagramAuthenticatedAccess(privacy, options = {}) {
  if (!privacy.known) {
    throw new Error("Hesabın açıq/gizli statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
  }
  if (privacy.isPrivate && !common.hasCookieAuthentication(options)) {
    throw new Error("Bu hesab gizlidir. Cookie və ya brauzer cookieləri ilə giriş təsdiqlənməlidir.");
  }
}

function parseGalleryDlJson(stdout) {
  const records = [];
  try {
    const parsed = JSON.parse(stdout);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    for (const line of String(stdout || "").split(/\r?\n/)) {
      const t = line.trim();
      if (!t) continue;
      try {
        records.push(JSON.parse(t));
      } catch {
        /* ignore */
      }
    }
  }
  return records;
}

function parseInstagramGalleryDlEntries(stdout, fallbackUrl, section = "posts") {
  const records = parseGalleryDlJson(stdout);
  const entries = [];
  let profile = null;
  let privacy = { known: false, isPrivate: null };

  for (const rec of records) {
    if (!Array.isArray(rec)) continue;
    const tag = rec[0];
    const payload = tag === 2 ? rec[1] : tag === 3 ? rec[2] : null;
    if (!payload || typeof payload !== "object") continue;

    const pCheck = checkInstagramPrivacy(payload);
    if (pCheck.known) privacy = pCheck;

    const u = payload.user && typeof payload.user === "object" ? payload.user : payload;
    if (!profile && (u.username || payload.username)) {
      const uname = u.username || payload.username || extractUsername(fallbackUrl);
      profile = {
        username: uname,
        nickname: u.full_name || payload.full_name || uname,
        avatar: u.profile_pic_url_hd || u.profile_pic_url || payload.profile_pic_url || "",
        isPrivate: privacy.known ? privacy.isPrivate : null,
      };
    }

    if (section === "avatar") {
      const avatarUrl =
        (tag === 3 ? rec[1] : "") ||
        u.profile_pic_url_hd ||
        u.profile_pic_url ||
        payload.display_url ||
        "";
      if (avatarUrl && !entries.length) {
        const uname = (profile && profile.username) || extractUsername(fallbackUrl) || "instagram_user";
        entries.push({
          index: 1,
          id: `avatar_${uname}`,
          title: `${uname} - Profil şəkli (DP)`,
          url: `https://www.instagram.com/${uname}/avatar/`,
          directUrl: avatarUrl,
          thumbnail: avatarUrl,
          duration: "",
          channel: (profile && profile.nickname) || uname,
          platform: "instagram",
          mediaType: "image",
        });
      }
      continue;
    }

    if (section === "highlights") {
      const hid = String(payload.highlight_id || payload.id || "").replace(/^highlight:/, "");
      if (!hid || entries.some((e) => e.id === `hl_${hid}`)) continue;
      const cover =
        (payload.cover_media && payload.cover_media.cropped_image_version && payload.cover_media.cropped_image_version.url) ||
        payload.cover_url ||
        (tag === 3 ? rec[1] : "") ||
        "";
      entries.push({
        index: entries.length + 1,
        id: `hl_${hid}`,
        highlightId: hid,
        title: String(payload.title || `Highlight ${entries.length + 1}`),
        url: `https://www.instagram.com/stories/highlights/${hid}/`,
        thumbnail: typeof cover === "string" ? cover : "",
        duration: "",
        channel: (profile && profile.username) || extractUsername(fallbackUrl),
        platform: "instagram",
        mediaType: "highlight",
      });
      continue;
    }

    const postId = String(payload.post_id || payload.shortcode || payload.id || "");
    const shortcode = payload.shortcode || payload.code || "";
    const itemUrl =
      payload.post_url ||
      (shortcode ? `https://www.instagram.com/p/${shortcode}/` : fallbackUrl);

    if (postId && entries.some((e) => e.id === postId)) continue;

    const isVideo = Boolean(payload.video_url || payload.is_video || payload.type === "video");
    const thumb = payload.display_url || payload.thumbnail_url || (tag === 3 ? rec[1] : "") || "";

    entries.push({
      index: entries.length + 1,
      id: postId || String(entries.length + 1),
      title: String(payload.description || payload.caption || `Instagram ${entries.length + 1}`).slice(0, 120),
      url: itemUrl,
      duration: core.formatDuration(payload.video_duration || payload.duration),
      channel: (profile && profile.username) || extractUsername(fallbackUrl),
      thumbnail: typeof thumb === "string" ? thumb : "",
      platform: "instagram",
      mediaType: isVideo ? "video" : "image",
    });
  }

  return { profile, privacy, entries };
}

async function list(rawUrl, options = {}) {
  const check = validate(rawUrl);
  if (!check.ok) throw new Error(check.error);

  const type = options.section || detectType(check.url);
  const username = extractUsername(check.url);
  const cookieArgs = buildCookieArgs(options);
  const limit = Number.parseInt(options.limit, 10);
  const cursor = Math.max(1, Number.parseInt(options.cursor, 10) || 1);

  // Build gallery-dl target URL for profile sections
  let targetUrl = check.url;
  if (username && ["profile", "posts", "avatar", "highlights", "reposts"].includes(type)) {
    const suffix = type === "profile" ? "posts" : type;
    targetUrl = `https://www.instagram.com/${username}/${suffix}/`;
  }

  // Enforce public-account check for profile-level operations
  if (username && ["profile", "posts", "avatar", "highlights", "reposts"].includes(type)) {
    const infoArgs = ["--simulate", "-j", "--sleep-request", "1.5-3.0", ...cookieArgs, "--", `https://www.instagram.com/${username}/info/`];
    const infoRes = await common.spawnCollect(resolveGalleryDl(), infoArgs, { idleTimeoutMs: 60000 });
    if (infoRes.code !== 0 && !infoRes.stdout.trim()) {
      const classified = classifyError(infoRes.stderr);
      throw new Error(classified.message || "Instagram profil statusu yoxlanılmadı. Cookie tələb oluna bilər.");
    }
    const infoParsed = parseInstagramGalleryDlEntries(infoRes.stdout, check.url, "info");
    if (!infoParsed.privacy.known) {
      throw new Error("Hesabın açıq/gizli statusu müəyyən edilə bilmədi. Yükləmə dayandırıldı.");
    }
    assertInstagramAuthenticatedAccess(infoParsed.privacy, options);

    if (type === "avatar") {
      const avatarEntry = infoParsed.profile && infoParsed.profile.avatar
        ? [{
            index: 1,
            id: `avatar_${username}`,
            title: `${username} - Profil şəkli (DP)`,
            url: `https://www.instagram.com/${username}/avatar/`,
            directUrl: infoParsed.profile.avatar,
            thumbnail: infoParsed.profile.avatar,
            duration: "",
            channel: infoParsed.profile.nickname || username,
            platform: "instagram",
            mediaType: "image",
          }]
        : [];
      return {
        platform: "instagram",
        type: "avatar",
        title: `@${username} — Profil şəkli`,
        isPlaylist: false,
        profile: infoParsed.profile,
        entries: avatarEntry,
      };
    }

    const listArgs = ["--simulate", "-j", "--sleep-request", "1.5-3.5", ...cookieArgs];
    if (Number.isFinite(limit) && limit > 0) {
      listArgs.push("--range", `${cursor}-${cursor + limit - 1}`);
    }
    listArgs.push("--", targetUrl);

    const listRes = await common.spawnCollect(resolveGalleryDl(), listArgs, { idleTimeoutMs: 120000 });
    if (listRes.code !== 0 && !listRes.stdout.trim()) {
      const classified = classifyError(listRes.stderr);
      throw new Error(classified.message || listRes.stderr.split(/\r?\n/).filter(Boolean).pop() || "Instagram məlumatı alınmadı.");
    }
    const parsed = parseInstagramGalleryDlEntries(listRes.stdout, targetUrl, type);
    return {
      platform: "instagram",
      type,
      title: `@${username} — ${type}`,
      isPlaylist: true,
      profile: parsed.profile || infoParsed.profile,
      entries: parsed.entries,
      hasMore: Number.isFinite(limit) && limit > 0 && parsed.entries.length >= limit,
      nextCursor: Number.isFinite(limit) && limit > 0 ? cursor + parsed.entries.length : null,
    };
  }

  // Single reel / post / highlight
  if (type === "reel") {
    const privacyArgs = ["--simulate", "-j", "--sleep-request", "1.5-3.0", ...cookieArgs, "--", check.url];
    const privacyRes = await common.spawnCollect(resolveGalleryDl(), privacyArgs, { idleTimeoutMs: 120000 });
    if (privacyRes.code !== 0 && !privacyRes.stdout.trim()) {
      const classified = classifyError(privacyRes.stderr);
      throw new Error(classified.message || "Instagram hesabının statusu yoxlanılmadı. Yükləmə dayandırıldı.");
    }
    const privacyParsed = parseInstagramGalleryDlEntries(privacyRes.stdout, check.url, type);
    assertInstagramAuthenticatedAccess(privacyParsed.privacy, options);

    const args = ["--dump-single-json", "--no-warnings", ...cookieArgs, "--", check.url];
    const res = await common.spawnCollect(resolveYtDlp(), args, { idleTimeoutMs: 90000 });
    if (res.code !== 0 && !res.stdout.trim()) {
      const classified = classifyError(res.stderr);
      throw new Error(classified.message || res.stderr.split(/\r?\n/).filter(Boolean).pop() || "Instagram Reel məlumatı alınmadı.");
    }
    const data = JSON.parse(res.stdout);
    const thumb = data.thumbnail || "";
    return {
      platform: "instagram",
      type: "reel",
      title: String(data.title || "Instagram Reel"),
      isPlaylist: false,
      profile: null,
      entries: [{
        index: 1,
        id: String(data.id || "reel"),
        title: String(data.title || "Instagram Reel").slice(0, 120),
        url: check.url,
        duration: core.formatDuration(data.duration),
        channel: String(data.uploader || data.channel || ""),
        thumbnail: typeof thumb === "string" ? thumb : "",
        platform: "instagram",
        mediaType: "video",
      }],
    };
  }

  // Post / carousel / highlight via gallery-dl
  const args = ["--simulate", "-j", "--sleep-request", "1.5-3.0", ...cookieArgs, "--", check.url];
  const res = await common.spawnCollect(resolveGalleryDl(), args, { idleTimeoutMs: 120000 });
  if (res.code !== 0 && !res.stdout.trim()) {
    const classified = classifyError(res.stderr);
    throw new Error(classified.message || res.stderr.split(/\r?\n/).filter(Boolean).pop() || "Instagram post məlumatı alınmadı.");
  }
  const parsed = parseInstagramGalleryDlEntries(res.stdout, check.url, type);
  assertInstagramAuthenticatedAccess(parsed.privacy, options);
  return {
    platform: "instagram",
    type,
    title: parsed.entries[0] ? parsed.entries[0].title : "Instagram",
    isPlaylist: parsed.entries.length > 1,
    profile: parsed.profile,
    entries: parsed.entries,
  };
}

function buildDownload(item, options = {}) {
  const mediaType = item.mediaType || detectType(item.url);
  const cookieArgs = buildCookieArgs(options);
  const format = options.format || "mp4";

  // Use yt-dlp for reel/video or when MP3/WAV audio extraction is requested
  if (mediaType === "reel" || mediaType === "video" || format === "mp3" || format === "wav") {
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
      "--sleep-requests",
      "2",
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
      args.push("-f", "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best", "--merge-output-format", "mp4");
    }

    if (cookieArgs.length) args.push(...cookieArgs);
    if (options.archiveFile) args.push("--download-archive", options.archiveFile);

    args.push("--", item.url);
    core.appendTimeSection(args, options);
    core.appendSubtitleOptions(args, options);
    return { tool: "yt-dlp", bin: resolveYtDlp(), args };
  }

  if (options.cutStart || options.cutEnd) {
    throw new Error("Vaxt aralığı kəsmə yalnız video/audio media üçün mümkündür.");
  }
  // gallery-dl for images, carousels, highlights, avatar, reposts
  const args = [
    "-d",
    options.outputDir,
    "--sleep-request",
    "1.5-3.5",
    ...cookieArgs,
  ];
  if (options.archiveFile) {
    args.push("--download-archive", options.archiveFile);
  }
  args.push("--", item.url);
  return { tool: "gallery-dl", bin: resolveGalleryDl(), args };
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

async function getSubtitles(rawUrl, options = {}) {
  const check = validate(rawUrl);
  if (!check.ok) throw new Error(check.error);
  await assertPublicItem(check.url, options);
  return common.listSubtitles(check.url, options);
}

module.exports = {
  id: "instagram",
  label: "Instagram",
  maxConcurrency: 1,
  ALLOWED_HOSTS,
  match,
  validate,
  detectType,
  extractUsername,
  checkInstagramPrivacy,
  assertInstagramPublic,
  assertInstagramAuthenticatedAccess,
  parseInstagramGalleryDlEntries,
  async assertPublicItem(item, options = {}) {
    const url = typeof item === "string" ? item : item && item.url;
    await list(url, options);
  },
  list,
  getSubtitles,
  buildDownload,
  parseProgress,
};
