"use strict";

const fs = require("node:fs");
const path = require("node:path");

// Precompute CRC32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32Buffer(buf, seed = 0) {
  let crc = (seed ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function computeFileCrcAndSize(filePath) {
  return new Promise((resolve, reject) => {
    let crc = 0;
    let size = 0;
    const stream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
    stream.on("data", (chunk) => {
      crc = crc32Buffer(chunk, crc);
      size += chunk.length;
    });
    stream.on("end", () => resolve({ crc, size }));
    stream.on("error", reject);
  });
}

function writeAsync(ws, buf) {
  return new Promise((resolve, reject) => {
    if (ws.write(buf)) {
      resolve();
    } else {
      ws.once("drain", resolve);
      ws.once("error", reject);
    }
  });
}

function pipeFileToStream(filePath, ws) {
  return new Promise((resolve, reject) => {
    const rs = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
    rs.on("data", (chunk) => {
      if (!ws.write(chunk)) {
        rs.pause();
        ws.once("drain", () => rs.resume());
      }
    });
    rs.on("end", resolve);
    rs.on("error", reject);
  });
}

function toDosTimeDate(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function buildZipName(platform, username, section, date = new Date()) {
  const p = String(platform || "media").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const u = String(username || "user").replace(/[^a-z0-9_.-]/gi, "_");
  const s = String(section || "export").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${p}_${u}_${s}_${yyyy}-${mm}-${dd}.zip`;
}

function categorizeMediaFolder(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if ([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".opus"].includes(ext)) {
    return "audio";
  }
  if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"].includes(ext)) {
    return "images";
  }
  return "videos";
}

/**
 * Streams entries into a .tmp ZIP file using STORE (0) with UTF-8 names, CRC32, and ZIP64 support,
 * then atomically renames .tmp -> finalZipPath.
 * entries: Array<{ zipPath: string, filePath?: string, buffer?: Buffer }>
 */
async function createStreamingZip(finalZipPath, entries, { forceZip64 = false } = {}) {
  const tmpPath = `${finalZipPath}.tmp`;
  fs.mkdirSync(path.dirname(finalZipPath), { recursive: true });
  const ws = fs.createWriteStream(tmpPath);

  const centralRecords = [];
  let offset = 0n;
  const { dosTime, dosDate } = toDosTimeDate(new Date());

  try {
    for (const entry of entries) {
      const nameBuf = Buffer.from(entry.zipPath.replace(/\\/g, "/"), "utf8");
      let crc = 0;
      let size = 0;

      if (entry.buffer) {
        crc = crc32Buffer(entry.buffer, 0);
        size = entry.buffer.length;
      } else if (entry.filePath) {
        const info = await computeFileCrcAndSize(entry.filePath);
        crc = info.crc;
        size = info.size;
      } else {
        continue;
      }

      const bigSize = BigInt(size);
      const needsZip64Size = forceZip64 || bigSize >= 0xffffffffn;
      const needsZip64Offset = forceZip64 || offset >= 0xffffffffn;

      // Local header ZIP64 extra if size >= 4GB
      let localExtra = Buffer.alloc(0);
      if (needsZip64Size) {
        localExtra = Buffer.alloc(20);
        localExtra.writeUInt16LE(0x0001, 0);
        localExtra.writeUInt16LE(16, 2);
        localExtra.writeBigUInt64LE(bigSize, 4);
        localExtra.writeBigUInt64LE(bigSize, 12);
      }

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(needsZip64Size || needsZip64Offset ? 45 : 20, 4);
      localHeader.writeUInt16LE(0x0800, 6); // UTF-8
      localHeader.writeUInt16LE(0, 8); // STORE
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc >>> 0, 14);
      localHeader.writeUInt32LE(needsZip64Size ? 0xffffffff : size >>> 0, 18);
      localHeader.writeUInt32LE(needsZip64Size ? 0xffffffff : size >>> 0, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(localExtra.length, 28);

      await writeAsync(ws, localHeader);
      await writeAsync(ws, nameBuf);
      if (localExtra.length) await writeAsync(ws, localExtra);

      if (entry.buffer) {
        await writeAsync(ws, entry.buffer);
      } else {
        await pipeFileToStream(entry.filePath, ws);
      }

      centralRecords.push({
        nameBuf,
        crc,
        size: bigSize,
        offset,
        needsZip64Size,
        needsZip64Offset,
      });

      offset += BigInt(30 + nameBuf.length + localExtra.length) + bigSize;
    }

    const cdStart = offset;
    let cdSize = 0n;

    for (const rec of centralRecords) {
      const extraParts = [];
      if (rec.needsZip64Size || rec.needsZip64Offset) {
        const vals = [];
        if (rec.needsZip64Size) {
          vals.push(rec.size, rec.size);
        }
        if (rec.needsZip64Offset) {
          vals.push(rec.offset);
        }
        const z64 = Buffer.alloc(4 + vals.length * 8);
        z64.writeUInt16LE(0x0001, 0);
        z64.writeUInt16LE(vals.length * 8, 2);
        vals.forEach((v, i) => z64.writeBigUInt64LE(v, 4 + i * 8));
        extraParts.push(z64);
      }
      const cdExtra = extraParts.length ? Buffer.concat(extraParts) : Buffer.alloc(0);

      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0);
      cd.writeUInt16LE(45, 4);
      cd.writeUInt16LE(rec.needsZip64Size || rec.needsZip64Offset ? 45 : 20, 6);
      cd.writeUInt16LE(0x0800, 8); // UTF-8
      cd.writeUInt16LE(0, 10); // STORE
      cd.writeUInt16LE(dosTime, 12);
      cd.writeUInt16LE(dosDate, 14);
      cd.writeUInt32LE(rec.crc >>> 0, 16);
      cd.writeUInt32LE(rec.needsZip64Size ? 0xffffffff : Number(rec.size) >>> 0, 20);
      cd.writeUInt32LE(rec.needsZip64Size ? 0xffffffff : Number(rec.size) >>> 0, 24);
      cd.writeUInt16LE(rec.nameBuf.length, 28);
      cd.writeUInt16LE(cdExtra.length, 30);
      cd.writeUInt16LE(0, 32);
      cd.writeUInt16LE(0, 34);
      cd.writeUInt16LE(0, 36);
      cd.writeUInt32LE(0, 38);
      cd.writeUInt32LE(rec.needsZip64Offset ? 0xffffffff : Number(rec.offset) >>> 0, 42);

      await writeAsync(ws, cd);
      await writeAsync(ws, rec.nameBuf);
      if (cdExtra.length) await writeAsync(ws, cdExtra);

      cdSize += BigInt(46 + rec.nameBuf.length + cdExtra.length);
    }

    const countBig = BigInt(centralRecords.length);
    const useZip64Eocd =
      forceZip64 ||
      countBig >= 0xffffn ||
      cdSize >= 0xffffffffn ||
      cdStart >= 0xffffffffn;

    if (useZip64Eocd) {
      const z64EocdOffset = cdStart + cdSize;
      const z64Eocd = Buffer.alloc(56);
      z64Eocd.writeUInt32LE(0x06064b50, 0);
      z64Eocd.writeBigUInt64LE(44n, 4);
      z64Eocd.writeUInt16LE(45, 12);
      z64Eocd.writeUInt16LE(45, 14);
      z64Eocd.writeUInt32LE(0, 16);
      z64Eocd.writeUInt32LE(0, 20);
      z64Eocd.writeBigUInt64LE(countBig, 24);
      z64Eocd.writeBigUInt64LE(countBig, 32);
      z64Eocd.writeBigUInt64LE(cdSize, 40);
      z64Eocd.writeBigUInt64LE(cdStart, 48);
      await writeAsync(ws, z64Eocd);

      const z64Loc = Buffer.alloc(20);
      z64Loc.writeUInt32LE(0x07064b50, 0);
      z64Loc.writeUInt32LE(0, 4);
      z64Loc.writeBigUInt64LE(z64EocdOffset, 8);
      z64Loc.writeUInt32LE(1, 16);
      await writeAsync(ws, z64Loc);
    }

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(countBig >= 0xffffn ? 0xffff : centralRecords.length, 8);
    eocd.writeUInt16LE(countBig >= 0xffffn ? 0xffff : centralRecords.length, 10);
    eocd.writeUInt32LE(cdSize >= 0xffffffffn ? 0xffffffff : Number(cdSize) >>> 0, 12);
    eocd.writeUInt32LE(cdStart >= 0xffffffffn ? 0xffffffff : Number(cdStart) >>> 0, 16);
    eocd.writeUInt16LE(0, 20);
    await writeAsync(ws, eocd);

    await new Promise((resolve, reject) => {
      ws.end(resolve);
      ws.on("error", reject);
    });

    fs.renameSync(tmpPath, finalZipPath);
    return { ok: true, zipPath: finalZipPath, entryCount: centralRecords.length };
  } catch (err) {
    try {
      ws.destroy();
    } catch {
      /* ignore */
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

module.exports = {
  crc32Buffer,
  buildZipName,
  categorizeMediaFolder,
  createStreamingZip,
};
