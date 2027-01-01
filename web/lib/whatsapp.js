"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const core = require("./core");
const { spawnCollect } = require("./providers/common");

const CONFIG_PATH = path.join(__dirname, "..", "config", "whatsapp.json");
const ALLOWED_FIT_MODES = new Set(["blur", "blurred", "black", "crop"]);

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
}

function safeConfigValue(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

async function ffprobeMedia(inputPath) {
  const res = await spawnCollect("ffprobe", [
    "-v", "error",
    "-show_format",
    "-show_streams",
    "-of", "json",
    "-protocol_whitelist", "file",
    inputPath,
  ], { idleTimeoutMs: 30000, maxTimeoutMs: 60000 });
  if (res.code !== 0) {
    throw new Error("Fayl tipi ffprobe ilə yoxlanılmadı; etibarlı video/audio seçin.");
  }
  let data;
  try {
    data = JSON.parse(res.stdout);
  } catch {
    throw new Error("Faylın media məlumatı oxunmadı.");
  }
  const video = (data.streams || []).find((s) => s.codec_type === "video");
  const audio = (data.streams || []).find((s) => s.codec_type === "audio");
  const durationCandidate = video && video.duration
    ? video.duration
    : audio && audio.duration
      ? audio.duration
      : data.format && data.format.duration;
  const duration = Number(durationCandidate);
  if (!video && !audio) {
    throw new Error("Bu fayl işlənə bilən video və ya audio deyil.");
  }
  return {
    video,
    audio,
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    width: Number(video && video.width) || 0,
    height: Number(video && video.height) || 0,
  };
}

function buildStatusFilter(width, height, fitMode) {
  const normalized = ALLOWED_FIT_MODES.has(fitMode) ? fitMode : "blur";
  if (normalized === "crop") {
    return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  }
  if (normalized === "black") {
    return `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`;
  }
  return `split=2[bg][fg];[bg]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},boxblur=20:10[blur];[fg]scale=${width}:${height}:force_original_aspect_ratio=decrease[fgs];[blur][fgs]overlay=(W-w)/2:(H-h)/2`;
}

async function probeLibWebp() {
  const res = await spawnCollect("ffmpeg", [
    "-hide_banner",
    "-encoders",
  ], { idleTimeoutMs: 30000, maxTimeoutMs: 60000 });
  return { ok: res.code === 0 && /\blibwebp\b/i.test(res.stdout), version: "libwebp" };
}

async function renderStatusPart({ inputPath, outputPath, start, duration, fitMode, targetBytes, passLog }) {
  const config = loadConfig();
  const status = config.status;
  const width = status.width;
  const height = status.height;
  const durationSeconds = Math.max(0.1, duration);
  const targetBits = Math.floor(targetBytes * 8 * 0.92);
  const audioKbps = 96;
  let videoKbps = Math.max(150, Math.floor(targetBits / durationSeconds / 1000 - audioKbps));
  videoKbps = Math.min(videoKbps, 6000);
  const filter = buildStatusFilter(width, height, fitMode);
  const base = [
    "-y",
    "-hide_banner",
    "-protocol_whitelist", "file",
    "-ss", start.toFixed(3),
    "-i", inputPath,
    "-t", durationSeconds.toFixed(3),
    "-map", "0:v:0",
  ];

  if (durationSeconds >= 0.5) {
    base.push("-map", "0:a:0?");
  }

  const passOneOutput = path.join(path.dirname(outputPath), `.pass1_${crypto.randomBytes(4).toString("hex")}.mp4`);
  const passOne = [
    ...base,
    "-vf", `${filter},format=yuv420p`,
    "-c:v", "libx264",
    "-b:v", `${videoKbps}k`,
    "-pass", "1",
    "-passlogfile", passLog,
    "-g", "90",
    "-keyint_min", "45",
    "-sc_threshold", "0",
    "-an",
    "-sn", "-dn",
    "-movflags", "+faststart",
    "-f", "mp4",
    "-y",
    "-nostats",
    passOneOutput,
  ];
  const first = await spawnCollect("ffmpeg", passOne, { idleTimeoutMs: 120000, maxTimeoutMs: 900000 });
  if (first.code !== 0) {
    if (fs.existsSync(passOneOutput)) fs.unlinkSync(passOneOutput);
    throw new Error(first.stderr.split(/\r?\n/).filter(Boolean).pop()?.slice(0, 220) || "WhatsApp status hissəsi hazırlana bilmədi.");
  }
  if (fs.existsSync(passOneOutput)) fs.unlinkSync(passOneOutput);

  let passResult;
  for (let attempt = 0; attempt < 3; attempt++) {
    const retryFactor = attempt === 0 ? 1 : attempt === 1 ? 0.86 : 0.74;
    const scaledVideoKbps = Math.max(150, Math.floor(videoKbps * retryFactor));
    const passTwo = [
      "-y",
      "-hide_banner",
      "-protocol_whitelist", "file",
      "-ss", start.toFixed(3),
      "-i", inputPath,
      "-t", durationSeconds.toFixed(3),
      "-map", "0:v:0",
    ];
    if (durationSeconds >= 0.5) passTwo.push("-map", "0:a:0?");
    passTwo.push(
      "-vf", `${filter},format=yuv420p`,
      "-c:v", "libx264",
      "-b:v", `${scaledVideoKbps}k`,
      "-pass", "2",
      "-passlogfile", passLog,
      "-c:a", "aac",
      "-b:a", `${audioKbps}k`,
      "-ac", "2",
      "-sn", "-dn",
      "-g", "90",
      "-keyint_min", "45",
      "-sc_threshold", "0",
      "-movflags", "+faststart",
      "-f", "mp4",
      "-nostats",
      outputPath
    );
    const second = await spawnCollect("ffmpeg", passTwo, { idleTimeoutMs: 120000, maxTimeoutMs: 900000 });
    if (second.code !== 0) {
      throw new Error(second.stderr.split(/\r?\n/).filter(Boolean).pop()?.slice(0, 220) || "WhatsApp status sıxılması uğursuz oldu.");
    }
    const stat = fs.statSync(outputPath);
    passResult = stat;
    if (stat.size < targetBytes) return { filePath: outputPath, fileSize: stat.size, videoKbps: scaledVideoKbps };
  }
  return { filePath: outputPath, fileSize: passResult.size, videoKbps };
}

async function convertStatus(inputPath, outputDir, fields = {}) {
  const cfg = loadConfig();
  const status = cfg.status;
  const maxSeconds = safeConfigValue(fields.maxSeconds, status.maxSeconds, 5, 90);
  const maxBytes = safeConfigValue(fields.maxBytes, status.maxBytes, 1024 * 1024, 16 * 1024 * 1024);
  const fitMode = String(fields.fitMode || "blur").toLowerCase();
  if (!ALLOWED_FIT_MODES.has(fitMode)) throw new Error("Status kəsmə rejimi blur, black və ya crop olmalıdır.");

  const probe = await ffprobeMedia(inputPath);
  let sourceStart = 0;
  let sourceEnd = probe.duration;
  if (fields.cutStart || fields.cutEnd) {
    const range = core.validateTimeRange(fields.cutStart, fields.cutEnd);
    if (!range.ok) throw new Error(range.error);
    if (range.endSeconds > probe.duration) {
      throw new Error("Kəsmə sonu videonun müddətindən uzun ola bilməz.");
    }
    sourceStart = range.startSeconds;
    sourceEnd = range.endSeconds;
  }
  const selectedDuration = sourceEnd - sourceStart;
  const maxSourceSeconds = safeConfigValue(fields.maxSourceSeconds, status.maxSourceSeconds || 1800, 5, 1800);
  if (selectedDuration > maxSourceSeconds) {
    throw new Error(`WhatsApp status üçün mənbə ən çox ${maxSourceSeconds / 60} dəqiqə ola bilər. Videonu əvvəlcə qısaldın.`);
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const parts = [];
  const partCount = Math.ceil(selectedDuration / maxSeconds);
  for (let i = 0; i < partCount; i++) {
    const start = sourceStart + i * maxSeconds;
    const duration = Math.min(maxSeconds, sourceEnd - start);
    const name = `part_${String(i + 1).padStart(2, "0")}.mp4`;
    const outputPath = path.join(outputDir, name);
    const passLog = path.join(outputDir, `.pass_${crypto.randomBytes(4).toString("hex")}`);
    const rendered = await renderStatusPart({
      inputPath,
      outputPath,
      start,
      duration,
      fitMode,
      targetBytes: maxBytes,
      passLog,
    });
    for (const suffix of ["-0.log", "-0.log.mbtree", ".log", ".log.mbtree"]) {
      const candidate = `${passLog}${suffix}`;
      if (fs.existsSync(candidate)) fs.unlinkSync(candidate);
    }
    const partProbe = await ffprobeMedia(outputPath);
    if (rendered.fileSize >= maxBytes) {
      throw new Error(`${name} 16 MB limitini keçdi. Hissələrə bölmə seçimini və ya daha qısa müddət sınayın.`);
    }
    parts.push({
      name,
      filePath: outputPath,
      fileSize: rendered.fileSize,
      duration: partProbe.duration,
      start,
    });
  }
  return {
    ok: true,
    parts,
    fitMode,
    sourceDuration: selectedDuration,
  };
}

async function cutLocalMedia(inputPath, outputPath, fields = {}) {
  const range = core.validateTimeRange(fields.cutStart, fields.cutEnd);
  if (!range.ok) throw new Error(range.error);
  const probe = await ffprobeMedia(inputPath);
  if (range.endSeconds > probe.duration) throw new Error("Kəsmə sonu faylın müddətindən uzun ola bilməz.");
  const format = fields.format === "mp3" ? "mp3" : "mp4";
  if (format === "mp3" && !probe.audio) throw new Error("Bu faylda səs axını yoxdur; MP3 kəsmək mümkün deyil.");
  if (format === "mp4" && !probe.video) throw new Error("MP4 kəsmək üçün video axını olan fayl seçin.");
  const args = [
    "-y", "-hide_banner",
    "-protocol_whitelist", "file",
    "-i", inputPath,
    "-ss", range.startSeconds.toFixed(3),
    "-t", (range.endSeconds - range.startSeconds).toFixed(3),
  ];
  if (format === "mp3") {
    args.push("-vn", "-c:a", "libmp3lame", "-b:a", "192k");
  } else {
    args.push(
      "-map", "0:v:0",
      "-map", "0:a:0?",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-movflags", "+faststart"
    );
  }
  args.push(outputPath);
  const res = await spawnCollect("ffmpeg", args, { idleTimeoutMs: 120000, maxTimeoutMs: 600000 });
  if (res.code !== 0) {
    throw new Error(res.stderr.split(/\r?\n/).filter(Boolean).pop()?.slice(0, 220) || "Lokal fayl kəsilmədi.");
  }
  if (!fs.existsSync(outputPath)) throw new Error("Kəsilmiş fayl yaradılmadı.");
  return { outputPath, fileName: path.basename(outputPath), fileSize: fs.statSync(outputPath).size };
}

async function convertSticker(inputPath, outputPath, fields = {}) {
  const cfg = loadConfig();
  const probe = await ffprobeMedia(inputPath);
  const kind = String(fields.kind || "auto").toLowerCase();
  const hasVideo = probe.video && true;
  const animated = kind === "animated" || (kind === "auto" && (hasVideo && /\.(gif|webm)$/i.test(inputPath) || probe.duration > 0.5));

  if (!animated) {
    const args = [
      "-y", "-hide_banner", "-protocol_whitelist", "file",
      "-i", inputPath,
      "-vf", "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba",
      "-frames:v", "1",
      "-lossless", "0",
      "-c:v", "libwebp",
      "-quality", "82",
      "-compression_level", "6",
      outputPath,
    ];
    const res = await spawnCollect("ffmpeg", args, { idleTimeoutMs: 30000, maxTimeoutMs: 120000 });
    if (res.code !== 0) throw new Error(res.stderr.split(/\r?\n/).filter(Boolean).pop()?.slice(0, 220) || "Statik sticker hazırlanmadı.");
  } else {
    const maxSeconds = Math.min(10, probe.duration);
    const fpsAttempts = [12, 10, 8, 6];
    const qualityAttempts = [75, 62, 50, 38];
    let lastError = "";
    for (let i = 0; i < fpsAttempts.length; i++) {
      const args = [
        "-y", "-hide_banner", "-protocol_whitelist", "file",
        "-i", inputPath,
        "-t", maxSeconds.toFixed(3),
        "-vf", `fps=${fpsAttempts[i]},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`,
        "-an", "-loop", "0",
        "-c:v", "libwebp",
        "-quality", String(qualityAttempts[i]),
        "-compression_level", "6",
        "-t", maxSeconds.toFixed(3),
        outputPath,
      ];
      const res = await spawnCollect("ffmpeg", args, { idleTimeoutMs: 60000, maxTimeoutMs: 300000 });
      if (res.code !== 0) {
        lastError = res.stderr.split(/\r?\n/).filter(Boolean).pop() || "Animasiyalı sticker hazırlanmadı.";
        continue;
      }
      if (fs.existsSync(outputPath) && fs.statSync(outputPath).size <= cfg.sticker.animatedMaxBytes) {
        return { ok: true, animated: true, outputPath, fileSize: fs.statSync(outputPath).size, fps: fpsAttempts[i], duration: maxSeconds };
      }
    }
    throw new Error(lastError || "Animasiyalı sticker 500 KB limitinə endirilə bilmədi. Daha qısa və aşağı FPS video sınayın.");
  }

  if (!fs.existsSync(outputPath)) throw new Error("Statik sticker faylı yaradılmadı.");
  const size = fs.statSync(outputPath).size;
  if (size > cfg.sticker.staticMaxBytes) {
    throw new Error(`Statik sticker 100 KB limitini keçdi (${Math.ceil(size / 1024)} KB). Daha sadə şəkil sınayın.`);
  }
  return { ok: true, animated: false, outputPath, fileSize: size };
}

async function convertVoice(inputPath, outputPath) {
  const probe = await ffprobeMedia(inputPath);
  if (!probe.audio) throw new Error("Bu faylda səs axını yoxdur. Yalnız səsli video və ya audio fayl seçin.");
  const cfg = loadConfig();
  const args = [
    "-y", "-hide_banner", "-protocol_whitelist", "file",
    "-i", inputPath,
    "-vn",
    "-c:a", "libopus",
    "-b:a", `${cfg.voice.bitrateKbps}k`,
    "-ac", "1",
    "-vbr", "on",
    "-application", "voip",
    "-t", "120",
    outputPath,
  ];
  const res = await spawnCollect("ffmpeg", args, { idleTimeoutMs: 60000, maxTimeoutMs: 300000 });
  if (res.code !== 0) {
    throw new Error(res.stderr.split(/\r?\n/).filter(Boolean).pop()?.slice(0, 220) || "WhatsApp səsli mesajı hazırlanmadı.");
  }
  if (!fs.existsSync(outputPath)) throw new Error("OGG/Opus faylı yaradılmadı.");
  return { ok: true, outputPath, fileSize: fs.statSync(outputPath).size };
}

module.exports = {
  CONFIG_PATH,
  loadConfig,
  ffprobeMedia,
  buildStatusFilter,
  probeLibWebp,
  convertStatus,
  convertSticker,
  convertVoice,
  cutLocalMedia,
};
