"use strict";

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ALLOWED_BROWSERS = new Set([
  "chrome",
  "chromium",
  "firefox",
  "edge",
  "safari",
  "brave",
  "opera",
  "vivaldi",
]);

function resolveBinary(baseName) {
  const ext = process.platform === "win32" ? `${baseName}.exe` : baseName;
  const localBin = path.join(__dirname, "..", "..", "bin", ext);
  try {
    if (fs.existsSync(localBin) && fs.statSync(localBin).isFile()) {
      return localBin;
    }
  } catch {
    /* ignore */
  }
  return baseName;
}

function resolveYtDlp() {
  return resolveBinary("yt-dlp");
}

function resolveGalleryDl() {
  return resolveBinary("gallery-dl");
}

function parseSubtitlesJson(jsonText) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch {
    throw new Error("Subtitr məlumatı oxunmadı.");
  }
  const asLanguages = (map) => Object.entries(map || {}).map(([code, entries]) => ({
    code,
    name: Array.isArray(entries) && entries[0] && entries[0].name ? String(entries[0].name) : code,
  }));
  return {
    subtitles: asLanguages(data.subtitles),
    automaticSubtitles: asLanguages(data.automatic_captions),
  };
}

async function listSubtitles(rawUrl, options = {}) {
  const args = ["--dump-single-json", "--skip-download", "--no-warnings", ...buildCookieArgs(options), "--", rawUrl];
  const res = await spawnCollect(resolveYtDlp(), args, { idleTimeoutMs: 90000, maxTimeoutMs: 180000 });
  if (res.code !== 0 && !res.stdout.trim()) {
    const classified = classifyError(res.stderr);
    throw new Error(classified.message || "Subtitr dilləri alınmadı.");
  }
  return parseSubtitlesJson(res.stdout);
}

/**
 * Validates a URL against a strict host allowlist, scheme, and credential rules.
 */
function validatePlatformUrl(raw, { allowedHosts, allowHttp = false, platformLabel = "Platforma", example = "" } = {}) {
  if (typeof raw !== "string") {
    return { ok: false, error: "Link mətn formatında olmalıdır." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: `${platformLabel} linkini daxil edin.` };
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
    return { ok: false, error: `Etibarlı URL daxil edin${example ? ` (${example})` : ""}.` };
  }

  const validProtocol = allowHttp
    ? parsed.protocol === "http:" || parsed.protocol === "https:"
    : parsed.protocol === "https:";
  if (!validProtocol) {
    return {
      ok: false,
      error: allowHttp
        ? "Yalnız http:// və https:// linklərinə icazə verilir."
        : "Təhlükəsizlik üçün yalnız https:// linklərinə icazə verilir.",
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Linkdə istifadəçi/parol olmamalıdır." };
  }

  const host = parsed.hostname.toLowerCase();
  if (!allowedHosts || !allowedHosts.has(host)) {
    return { ok: false, error: `${platformLabel} üçün icazəli domen deyil: ${host}` };
  }

  return { ok: true, url: parsed.toString(), host, parsed };
}

/**
 * Follows HTTP redirects manually (up to maxHops) and re-validates every hop against allowedHosts (SSRF guard).
 */
async function resolveShortUrl(rawUrl, allowedHosts, maxHops = 5) {
  let current = rawUrl;
  for (let i = 0; i < maxHops; i++) {
    const u = new URL(current);
    if (!allowedHosts.has(u.hostname.toLowerCase())) {
      throw new Error(`Yönləndirilmiş ünvan icazəsizdir: ${u.hostname}`);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    let res;
    try {
      res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "User-Agent": "Mozilla/5.0" },
      });
    } finally {
      clearTimeout(timer);
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      const nextUrl = new URL(loc, current);
      if (nextUrl.protocol !== "https:") {
        throw new Error("Qısa link təhlükəsiz olmayan protokola yönləndirir.");
      }
      if (!allowedHosts.has(nextUrl.hostname.toLowerCase())) {
        throw new Error(`Qısa link icazəsiz hosta yönləndirir: ${nextUrl.hostname}`);
      }
      current = nextUrl.toString();
      continue;
    }
    return current;
  }
  return current;
}

/**
 * Spawns a CLI process and streams stdout/stderr without execFile's fixed buffer limit.
 */
function spawnCollect(bin, args, { idleTimeoutMs = 120000, maxTimeoutMs = 600000, cwd } = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(bin, args, { shell: false, cwd, stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      reject(err);
      return;
    }

    const outChunks = [];
    const errChunks = [];
    let settled = false;
    let idleTimer = null;
    let maxTimer = null;

    const clearTimers = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (maxTimer) clearTimeout(maxTimer);
    };

    const resetIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (idleTimeoutMs > 0) {
        idleTimer = setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            child.kill("SIGTERM");
          } catch {
            /* ignore */
          }
          reject(new Error("Sorğu cavab vermədi (vaxt aşımı)."));
        }, idleTimeoutMs);
      }
    };

    if (maxTimeoutMs > 0) {
      maxTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        clearTimers();
        try {
          child.kill("SIGTERM");
        } catch {
          /* ignore */
        }
        reject(new Error("Sorğu maksimum icra müddətini aşdı."));
      }, maxTimeoutMs);
    }

    resetIdle();

    child.stdout.on("data", (chunk) => {
      resetIdle();
      outChunks.push(chunk);
    });

    child.stderr.on("data", (chunk) => {
      resetIdle();
      errChunks.push(chunk);
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimers();
      reject(err);
    });

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimers();
      resolve({
        code,
        signal,
        stdout: Buffer.concat(outChunks).toString("utf8"),
        stderr: Buffer.concat(errChunks).toString("utf8"),
      });
    });
  });
}

function buildCookieArgs(options = {}) {
  if (options.cookiesEnabled === false) return [];
  const args = [];
  if (typeof options.cookiesFile === "string" && options.cookiesFile.trim()) {
    const p = options.cookiesFile.trim();
    if (!p.includes("\0") && !p.startsWith("-") && fs.existsSync(p) && fs.statSync(p).isFile()) {
      args.push("--cookies", p);
      return args;
    }
  }
  if (typeof options.cookiesFromBrowser === "string" && options.cookiesFromBrowser.trim()) {
    const b = options.cookiesFromBrowser.trim().toLowerCase();
    if (ALLOWED_BROWSERS.has(b)) {
      args.push("--cookies-from-browser", b);
    }
  }
  return args;
}

function hasCookieAuthentication(options = {}) {
  if (options.cookiesEnabled === false) return false;
  if (typeof options.cookiesFile === "string" && options.cookiesFile.trim()) {
    const p = options.cookiesFile.trim();
    if (!p.includes("\0") && !p.startsWith("-") && fs.existsSync(p) && fs.statSync(p).isFile()) {
      return true;
    }
  }
  if (typeof options.cookiesFromBrowser === "string" && options.cookiesFromBrowser.trim()) {
    return ALLOWED_BROWSERS.has(options.cookiesFromBrowser.trim().toLowerCase());
  }
  return false;
}

function checkDiskSpace(dirPath, minBytes = 50 * 1024 * 1024) {
  try {
    if (typeof fs.statfsSync !== "function") return { ok: true };
    const target = fs.existsSync(dirPath) ? dirPath : path.dirname(dirPath);
    const stat = fs.statfsSync(target);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    if (Number.isFinite(freeBytes) && freeBytes < minBytes) {
      const mb = Math.round(freeBytes / (1024 * 1024));
      return {
        ok: false,
        freeBytes,
        error: `Diskdə kifayət qədər boş yer yoxdur (${mb} MB qalıb).`,
      };
    }
    return { ok: true, freeBytes };
  } catch {
    return { ok: true };
  }
}

function classifyError(rawText) {
  const txt = String(rawText || "");
  if (/429|too many requests|rate.?limit/i.test(txt)) {
    return {
      code: "RATE_LIMIT",
      pauseQueue: true,
      message: "Platforma sorğu limiti (429) tətbiq etdi. Növbə dayandırıldı — bir az gözləyin.",
    };
  }
  if (/checkpoint|challenge_required|verify you are human|captcha/i.test(txt)) {
    return {
      code: "CHECKPOINT",
      pauseQueue: true,
      message: "Platforma təhlükəsizlik yoxlaması (checkpoint/captcha) tələb edir. Növbə dayandırıldı.",
    };
  }
  if (/private|is_private|this account is private|gizlidir/i.test(txt)) {
    return {
      code: "PRIVATE_ACCOUNT",
      pauseQueue: false,
      message: "Bu hesab gizlidir. Yalnız açıq hesablar dəstəklənir.",
    };
  }
  if (/login|cookies|sign in|authentication|empty media response/i.test(txt)) {
    return {
      code: "AUTH_REQUIRED",
      pauseQueue: false,
      message: "Bu məzmun üçün cookie (cookies.txt və ya brauzer seçimi) tələb olunur.",
    };
  }
  if (/no audio|audio stream|does not contain any audio|səs/i.test(txt)) {
    return {
      code: "NO_AUDIO",
      pauseQueue: false,
      message: "Bu mediada səs axını yoxdur, MP3-ə çevirmək mümkün deyil.",
    };
  }
  return { code: "UNKNOWN", pauseQueue: false, message: "" };
}

module.exports = {
  ALLOWED_BROWSERS,
  resolveBinary,
  resolveYtDlp,
  resolveGalleryDl,
  parseSubtitlesJson,
  listSubtitles,
  validatePlatformUrl,
  resolveShortUrl,
  spawnCollect,
  buildCookieArgs,
  hasCookieAuthentication,
  checkDiskSpace,
  classifyError,
};
