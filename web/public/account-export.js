"use strict";

(function attachAccountExport(global) {
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 150 * 1024 * 1024;
  const MAX_FILES = 200;
  const MAX_RECORDS = 100000;
  const MAX_PROFILE_SELECTION = 20;

  function relationFromKey(key) {
    const normalized = String(key || "").toLowerCase().replace(/[^a-z]/g, "");
    if (["followers", "follower", "followerlist", "followerslist", "relationshipfollowers", "relationshipsfollowers"].includes(normalized)) {
      return "followers";
    }
    if (["following", "followinglist", "relationshipfollowing", "relationshipsfollowing"].includes(normalized)) {
      return "following";
    }
    return "";
  }

  function relationFromFilename(name) {
    const normalized = String(name || "").toLowerCase();
    if (/follow(?:er|ers)(?:[_\s.-]|$)/.test(normalized)) return "followers";
    if (/followings?(?:[_\s.-]|$)/.test(normalized)) return "following";
    return "";
  }

  function safeProfileUrl(rawUrl, username, platform) {
    if (typeof rawUrl === "string" && rawUrl) {
      try {
        const url = new URL(rawUrl);
        const allowedHost = platform === "instagram"
          ? ["instagram.com", "www.instagram.com"].includes(url.hostname.toLowerCase())
          : ["tiktok.com", "www.tiktok.com"].includes(url.hostname.toLowerCase());
        if (url.protocol === "https:" && allowedHost) {
          url.username = "";
          url.password = "";
          url.search = "";
          url.hash = "";
          return url.toString();
        }
      } catch {
        // Fall through to a URL built from the exported username.
      }
    }
    const handle = encodeURIComponent(username.replace(/^@/, ""));
    return platform === "instagram"
      ? `https://www.instagram.com/${handle}/`
      : `https://www.tiktok.com/@${handle}`;
  }

  function recordsFromArray(array, relation, platform) {
    if (array.length > MAX_RECORDS) {
      throw new Error(`Tək siyahıda ${MAX_RECORDS.toLocaleString("az-AZ")}-dən çox qeyd var; arxiv faylını kiçik hissələrə bölün.`);
    }
    const records = [];
    for (const row of array) {
      if (typeof row === "string") {
        const username = row.trim().replace(/^@/, "");
        if (username) records.push({ username, rawUrl: "", timestamp: "" });
        continue;
      }
      if (!row || typeof row !== "object" || Array.isArray(row)) continue;

      const stringList = Array.isArray(row.string_list_data) ? row.string_list_data : [];
      if (stringList.length) {
        for (const item of stringList) {
          if (!item || typeof item !== "object") continue;
          const username = String(item.value || row.title || "").trim().replace(/^@/, "");
          if (!username) continue;
          records.push({
            username,
            rawUrl: typeof item.href === "string" ? item.href : "",
            timestamp: item.timestamp === undefined || item.timestamp === null ? "" : String(item.timestamp),
          });
        }
        continue;
      }

      const usernameValue = row.UserName || row.Username || row.username || row.user_name || row.handle;
      const username = typeof usernameValue === "string" ? usernameValue.trim().replace(/^@/, "") : "";
      if (!username) continue;
      const rawUrl = row.href || row.url || row.profile_url || "";
      const timestamp = row.Date || row.date || row.timestamp || row.followed_at || "";
      records.push({
        username,
        rawUrl: typeof rawUrl === "string" ? rawUrl : "",
        timestamp: timestamp === undefined || timestamp === null ? "" : String(timestamp),
      });
    }
    return records.map((record) => ({
      platform,
      relation,
      username: record.username,
      profileUrl: safeProfileUrl(record.rawUrl, record.username, platform),
      timestamp: record.timestamp,
      key: `${platform}:${relation}:${record.username.toLocaleLowerCase("en-US")}`,
    }));
  }

  function parseDocuments(documents, platform) {
    if (!["instagram", "tiktok"].includes(platform)) {
      throw new Error("Instagram və ya TikTok platformasını seçin.");
    }
    if (!Array.isArray(documents) || !documents.length) {
      throw new Error("Rəsmi data-export arxivindən JSON faylı seçin.");
    }

    const entries = new Map();
    let recognized = 0;
    for (const document of documents) {
      const data = document && document.data;
      if (!data || typeof data !== "object") continue;
      const fallbackRelation = relationFromFilename(document.name);

      function visit(value, depth = 0) {
        if (!value || typeof value !== "object" || depth > 24) return;
        if (Array.isArray(value)) return;
        for (const [key, child] of Object.entries(value)) {
          const relation = relationFromKey(key);
          if (relation && Array.isArray(child)) {
            const rows = recordsFromArray(child, relation, platform);
            if (rows.length) recognized += 1;
            for (const row of rows) {
              if (!entries.has(row.key)) entries.set(row.key, row);
              if (entries.size > MAX_RECORDS) {
                throw new Error(`Arxivdə ${MAX_RECORDS.toLocaleString("az-AZ")}-dən çox qeyd var; faylları kiçik hissələrə bölüb yenidən seçin.`);
              }
            }
          } else if (child && typeof child === "object") {
            visit(child, depth + 1);
          }
        }
      }

      if (Array.isArray(data)) {
        if (fallbackRelation) {
          for (const row of recordsFromArray(data, fallbackRelation, platform)) {
            if (!entries.has(row.key)) entries.set(row.key, row);
            if (entries.size > MAX_RECORDS) {
              throw new Error(`Arxivdə ${MAX_RECORDS.toLocaleString("az-AZ")}-dən çox qeyd var; faylları kiçik hissələrə bölüb yenidən seçin.`);
            }
          }
          recognized += 1;
        }
      } else {
        visit(data);
      }
    }

    if (!recognized || !entries.size) {
      throw new Error("Seçilən JSON-larda followers/following siyahısı tanınmadı. Rəsmi exportdan uyğun faylları seçin.");
    }
    if (entries.size > MAX_RECORDS) {
      throw new Error(`Arxivdə ${MAX_RECORDS.toLocaleString("az-AZ")}-dən çox qeyd var; faylları platformanın exportunda bölüb yenidən seçin.`);
    }
    return Array.from(entries.values());
  }

  async function parseFiles(fileList, platform) {
    const files = Array.from(fileList || []);
    if (!files.length) throw new Error("Rəsmi data-exportdan bir və ya bir neçə JSON faylı seçin.");
    if (files.length > MAX_FILES) throw new Error(`Bir dəfəyə maksimum ${MAX_FILES} JSON faylı seçilə bilər.`);

    let totalBytes = 0;
    for (const file of files) {
      if (!file || !/\.json$/i.test(file.name || "")) {
        throw new Error("Yalnız rəsmi data-exportdan çıxarılmış .json faylları dəstəklənir. ZIP-i əvvəlcə açın.");
      }
      const size = Number(file.size) || 0;
      if (size > MAX_FILE_BYTES) throw new Error(`${file.name}: fayl 50 MB limitini keçir.`);
      totalBytes += size;
    }
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("Seçilən JSON fayllarının ümumi ölçüsü 150 MB limitini keçir.");

    const documents = await Promise.all(files.map(async (file) => {
      let data;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error(`${file.name}: JSON oxunmadı. Rəsmi exportdan çıxarılmış faylı seçin.`);
      }
      return { name: file.name, data };
    }));
    return parseDocuments(documents, platform);
  }

  function exportRows(entries) {
    return (Array.isArray(entries) ? entries : []).map((entry) => ({
      platform: entry.platform,
      relation: entry.relation,
      username: entry.username,
      profileUrl: entry.profileUrl,
      timestamp: entry.timestamp,
    }));
  }

  function csvCell(value) {
    let text = String(value === undefined || value === null ? "" : value);
    if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function toCsv(entries) {
    const rows = exportRows(entries);
    const header = ["platform", "relation", "username", "profile_url", "timestamp"];
    const body = rows.map((row) => [
      row.platform,
      row.relation,
      row.username,
      row.profileUrl,
      row.timestamp,
    ].map(csvCell).join(","));
    return `\uFEFF${[header.map(csvCell).join(","), ...body].join("\r\n")}\r\n`;
  }

  function toJson(entries) {
    return `${JSON.stringify(exportRows(entries), null, 2)}\n`;
  }

  function buildProfileTargets(entries, section) {
    if (!["posts", "highlights", "reposts", "avatar"].includes(section)) {
      throw new Error("Yüklənəcək profil bölməsini seçin.");
    }
    const selected = Array.isArray(entries) ? entries.slice(0, MAX_PROFILE_SELECTION) : [];
    if (!selected.length) throw new Error("Ən azı bir hesab seçin.");
    if ((Array.isArray(entries) ? entries.length : 0) > MAX_PROFILE_SELECTION) {
      throw new Error(`Bir dəfəyə maksimum ${MAX_PROFILE_SELECTION} profil yüklənə bilər.`);
    }
    const unique = new Map();
    for (const entry of selected) {
      if (!entry || !entry.username || !["instagram", "tiktok"].includes(entry.platform)) continue;
      const username = String(entry.username).trim().replace(/^@/, "");
      if (!username) continue;
      const url = entry.platform === "instagram"
        ? `https://www.instagram.com/${encodeURIComponent(username)}/`
        : `https://www.tiktok.com/@${encodeURIComponent(username)}`;
      unique.set(`${entry.platform}:${username.toLocaleLowerCase("en-US")}`, { platform: entry.platform, username, url, section });
    }
    if (!unique.size) throw new Error("Seçilən hesabların profil linki hazırlana bilmədi.");
    return Array.from(unique.values());
  }

  const api = {
    MAX_FILE_BYTES,
    MAX_TOTAL_BYTES,
    MAX_FILES,
    MAX_RECORDS,
    MAX_PROFILE_SELECTION,
    parseDocuments,
    parseFiles,
    toCsv,
    toJson,
    buildProfileTargets,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.UmdAccountExport = api;
})(typeof window !== "undefined" ? window : globalThis);
