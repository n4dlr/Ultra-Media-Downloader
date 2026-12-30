"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function defaultHistoryPath(platform = process.platform, homeDir = os.homedir()) {
  if (platform === "win32") {
    return path.join(process.env.APPDATA || path.join(homeDir, "AppData", "Roaming"), "Ultra Media Downloader", "history.jsonl");
  }
  if (platform === "darwin") {
    return path.join(homeDir, "Library", "Application Support", "Ultra Media Downloader", "history.jsonl");
  }
  return path.join(process.env.XDG_DATA_HOME || path.join(homeDir, ".local", "share"), "ultra-media-downloader", "history.jsonl");
}

function sanitizeSourceUrl(rawUrl) {
  try {
    const url = new URL(String(rawUrl || ""));
    url.username = "";
    url.password = "";
    url.hash = "";
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(?:.*_token|access_?token|refresh_?token|id_?token|token|auth|authorization|cookie|session(?:_?id)?|signature|sig|api_?key|key|client_?secret|secret|password|passwd)$/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    return url.toString();
  } catch {
    return "";
  }
}

class DownloadHistory {
  constructor(filePath = defaultHistoryPath()) {
    this.filePath = path.resolve(filePath);
  }

  record(job) {
    if (!job || job.status !== "completed" || !job.filePath || !job.fileName) return null;
    const entry = {
      id: crypto.randomUUID(),
      platform: String(job.platform || "media"),
      title: String(job.title || job.fileName),
      url: sanitizeSourceUrl(job.url),
      fileName: String(job.fileName),
      filePath: path.resolve(job.filePath),
      outputDir: path.dirname(path.resolve(job.filePath)),
      fileSize: Number(job.fileSize) || 0,
      duration: String(job.duration || ""),
      completedAt: new Date(job.finishedAt || Date.now()).toISOString(),
    };
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, "utf8");
    return entry;
  }

  readAll() {
    if (!fs.existsSync(this.filePath)) return [];
    const text = fs.readFileSync(this.filePath, "utf8");
    const entries = [];
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row && typeof row.id === "string" && typeof row.url === "string") entries.push(row);
      } catch {
        throw new Error(`Yükləmə tarixçəsinin ${index + 1}-ci sətri pozulub.`);
      }
    }
    return entries;
  }

  list({ query = "", platform = "" } = {}) {
    const needle = String(query || "").trim().toLowerCase().slice(0, 200);
    const filterPlatform = String(platform || "").trim().toLowerCase();
    return this.readAll()
      .filter((entry) => !filterPlatform || String(entry.platform || "").toLowerCase() === filterPlatform)
      .filter((entry) => !needle || [entry.title, entry.fileName, entry.url, entry.platform]
        .some((value) => String(value || "").toLowerCase().includes(needle)))
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
  }

  find(id) {
    return this.readAll().find((entry) => entry.id === id) || null;
  }

  clear() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, "", "utf8");
  }
}

module.exports = { DownloadHistory, defaultHistoryPath, sanitizeSourceUrl };
