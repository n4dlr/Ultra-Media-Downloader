"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const core = require("./core");
const { spawnCollect } = require("./providers/common");

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB
const ALLOWED_BITRATES = new Set(["128", "192", "320"]);

function buildFfmpegMp3Args({ inputPath, outputPath, bitrate = "192", title = "", artist = "" }) {
  const br = ALLOWED_BITRATES.has(String(bitrate)) ? String(bitrate) : "192";
  const args = ["-y", "-protocol_whitelist", "file", "-i", inputPath, "-vn", "-acodec", "libmp3lame", "-b:a", `${br}k`];
  if (title && String(title).trim()) {
    args.push("-metadata", `title=${String(title).trim().slice(0, 120)}`);
  }
  if (artist && String(artist).trim()) {
    args.push("-metadata", `artist=${String(artist).trim().slice(0, 120)}`);
  }
  args.push(outputPath);
  return args;
}

/**
 * Streams a multipart/form-data upload to disk without buffering the file in RAM.
 */
function parseMultipartUpload(req, { destDir, maxBytes = MAX_UPLOAD_BYTES } = {}) {
  return new Promise((resolve, reject) => {
    const ct = String(req.headers["content-type"] || "");
    const m = ct.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
    if (!m) {
      reject(new Error("Multipart boundary tapılmadı."));
      return;
    }
    const boundary = m[1] || m[2];
    const boundaryBuf = Buffer.from(`--${boundary}`);
    const crlfBoundaryBuf = Buffer.from(`\r\n--${boundary}`);

    fs.mkdirSync(destDir, { recursive: true });
    const fields = {};
    let uploadedFilePath = "";
    let uploadedOriginalName = "";
    let totalBytes = 0;
    let fileWriteStream = null;
    let uploadStream = null;
    let uploadStreamFinished = false;
    let currentPart = null; // { name, filename }
    let buffer = Buffer.alloc(0);
    let state = "PREAMBLE"; // PREAMBLE | HEADERS | BODY | DONE
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      if (fileWriteStream) {
        try {
          fileWriteStream.destroy();
        } catch {
          /* ignore */
        }
      }
      if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
        try {
          fs.unlinkSync(uploadedFilePath);
        } catch {
          /* ignore */
        }
      }
      req.destroy();
      reject(err);
    };

    const parseHeaders = (headerStr) => {
      const dispLine = headerStr
        .split("\r\n")
        .find((l) => /^content-disposition:/i.test(l));
      if (!dispLine) return { name: "", filename: "" };
      const nameMatch = dispLine.match(/name="([^"]+)"/i);
      const fileMatch = dispLine.match(/filename="([^"]*)"/i);
      return {
        name: nameMatch ? nameMatch[1] : "",
        filename: fileMatch ? path.basename(fileMatch[1]) : "",
      };
    };

    let fieldChunks = [];

    const finishCurrentPart = () => {
      if (!currentPart) return;
      if (currentPart.filename) {
        if (fileWriteStream) {
          fileWriteStream.end();
          fileWriteStream = null;
        }
      } else if (currentPart.name) {
        fields[currentPart.name] = Buffer.concat(fieldChunks).toString("utf8");
        fieldChunks = [];
      }
      currentPart = null;
    };

    const processBuffer = () => {
      while (!settled && state !== "DONE") {
        if (state === "PREAMBLE") {
          const idx = buffer.indexOf(boundaryBuf);
          if (idx === -1) {
            if (buffer.length > boundaryBuf.length) {
              buffer = buffer.subarray(buffer.length - boundaryBuf.length);
            }
            return;
          }
          const after = buffer.subarray(idx + boundaryBuf.length);
          if (after.length < 2) return;
          if (after[0] === 0x2d && after[1] === 0x2d) {
            state = "DONE";
            return;
          }
          if (after[0] === 0x0d && after[1] === 0x0a) {
            buffer = after.subarray(2);
            state = "HEADERS";
          } else {
            return;
          }
        } else if (state === "HEADERS") {
          const hdrEnd = buffer.indexOf("\r\n\r\n");
          if (hdrEnd === -1) {
            if (buffer.length > 16384) {
              fail(new Error("Multipart başlıqları həddindən artıq uzundur."));
            }
            return;
          }
          const hdrStr = buffer.subarray(0, hdrEnd).toString("utf8");
          currentPart = parseHeaders(hdrStr);
          buffer = buffer.subarray(hdrEnd + 4);
          if (currentPart.filename) {
            const safeOrig = core.sanitizeFilename(path.parse(currentPart.filename).name, "upload");
            const ext = path.extname(currentPart.filename).replace(/[^a-z0-9.]/gi, "").slice(0, 10) || ".bin";
            uploadedOriginalName = safeOrig;
            uploadedFilePath = path.join(destDir, `${crypto.randomBytes(6).toString("hex")}_${safeOrig}${ext}`);
            fileWriteStream = fs.createWriteStream(uploadedFilePath);
            uploadStream = fileWriteStream;
            uploadStreamFinished = false;
            uploadStream.once("finish", () => {
              uploadStreamFinished = true;
            });
            uploadStream.once("error", fail);
          } else {
            fieldChunks = [];
          }
          state = "BODY";
        } else if (state === "BODY") {
          const bIdx = buffer.indexOf(crlfBoundaryBuf);
          if (bIdx === -1) {
            const safeLen = buffer.length - crlfBoundaryBuf.length - 2;
            if (safeLen > 0) {
              const chunk = buffer.subarray(0, safeLen);
              if (fileWriteStream) {
                fileWriteStream.write(chunk);
              } else {
                fieldChunks.push(chunk);
              }
              buffer = buffer.subarray(safeLen);
            }
            return;
          }
          const bodyEnd = buffer.subarray(0, bIdx);
          if (fileWriteStream) {
            fileWriteStream.write(bodyEnd);
          } else {
            fieldChunks.push(bodyEnd);
          }
          finishCurrentPart();
          const rest = buffer.subarray(bIdx + crlfBoundaryBuf.length);
          if (rest.length < 2) {
            buffer = rest;
            state = "PREAMBLE_CHECK";
            return;
          }
          if (rest[0] === 0x2d && rest[1] === 0x2d) {
            state = "DONE";
            return;
          }
          if (rest[0] === 0x0d && rest[1] === 0x0a) {
            buffer = rest.subarray(2);
            state = "HEADERS";
          } else {
            return;
          }
        } else if (state === "PREAMBLE_CHECK") {
          if (buffer.length < 2) return;
          if (buffer[0] === 0x2d && buffer[1] === 0x2d) {
            state = "DONE";
            return;
          }
          if (buffer[0] === 0x0d && buffer[1] === 0x0a) {
            buffer = buffer.subarray(2);
            state = "HEADERS";
          } else {
            state = "DONE";
            return;
          }
        }
      }
    };

    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        fail(new Error(`Fayl ölçüsü limiti (${Math.round(maxBytes / (1024 * 1024))} MB) aşıldı.`));
        return;
      }
      buffer = Buffer.concat([buffer, chunk]);
      processBuffer();
    });

    req.on("end", () => {
      if (settled) return;
      processBuffer();
      if (fileWriteStream) {
        fileWriteStream.end();
      }
      if (uploadStream) {
        if (uploadStreamFinished) {
          settled = true;
          resolve({ fields, filePath: uploadedFilePath, originalName: uploadedOriginalName });
          return;
        }
        uploadStream.once("finish", () => {
          if (settled) return;
          settled = true;
          resolve({ fields, filePath: uploadedFilePath, originalName: uploadedOriginalName });
        });
        return;
      }
      settled = true;
      resolve({ fields, filePath: uploadedFilePath, originalName: uploadedOriginalName });
    });

    req.on("error", fail);
    req.on("aborted", () => fail(new Error("Fayl yükləmə əlaqəsi kəsildi.")));
  });
}

async function convertFileToMp3({ inputPath, outputPath, bitrate = "192", title = "", artist = "" }) {
  const args = buildFfmpegMp3Args({ inputPath, outputPath, bitrate, title, artist });
  const res = await spawnCollect("ffmpeg", args, { idleTimeoutMs: 120000, maxTimeoutMs: 600000 });
  if (res.code !== 0) {
    if (/does not contain any stream|output file.*does not contain any stream|no audio/i.test(res.stderr)) {
      throw new Error("Bu mediada səs axını yoxdur, MP3-ə çevirmək mümkün deyil.");
    }
    const lastLine = res.stderr.split(/\r?\n/).filter(Boolean).pop() || "ffmpeg çevirmə xətası.";
    throw new Error(lastLine.slice(0, 220));
  }
  if (!fs.existsSync(outputPath)) {
    throw new Error("Çevrilmiş MP3 faylı tapılmadı.");
  }
  const stat = fs.statSync(outputPath);
  return {
    ok: true,
    outputPath,
    fileName: path.basename(outputPath),
    fileSize: stat.size,
  };
}

module.exports = {
  MAX_UPLOAD_BYTES,
  ALLOWED_BITRATES,
  buildFfmpegMp3Args,
  parseMultipartUpload,
  convertFileToMp3,
};
