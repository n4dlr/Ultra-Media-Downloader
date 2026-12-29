"use strict";

(function () {
  const PREFS_KEY = "yt_ultra_web_prefs_v1";
  const STATUS_LABELS = {
    queued: "Növbədə",
    downloading: "Yüklənir",
    paused: "Pauzada",
    completed: "Hazır",
    error: "Xəta",
    cancelled: "Dayandırıldı",
  };

  const els = {
    themeBtn: document.getElementById("btn-theme"),
    themeIcon: document.getElementById("theme-icon"),
    pillYtdlp: document.getElementById("pill-ytdlp"),
    pillFfmpeg: document.getElementById("pill-ffmpeg"),
    pillSse: document.getElementById("pill-sse"),
    form: document.getElementById("fetch-form"),
    urlInput: document.getElementById("url-input"),
    pasteBtn: document.getElementById("btn-paste"),
    formatSelect: document.getElementById("format-select"),
    qualityField: document.getElementById("quality-field"),
    qualitySelect: document.getElementById("quality-select"),
    concSelect: document.getElementById("concurrency-select"),
    fetchBtn: document.getElementById("btn-fetch"),
    quickBtn: document.getElementById("btn-quick-download"),
    statTotal: document.getElementById("stat-total"),
    statActive: document.getElementById("stat-active"),
    statCompleted: document.getElementById("stat-completed"),
    statFailed: document.getElementById("stat-failed"),
    playlistSection: document.getElementById("playlist-section"),
    playlistTitle: document.getElementById("playlist-title"),
    playlistMeta: document.getElementById("playlist-meta"),
    playlistSearch: document.getElementById("playlist-search"),
    playlistList: document.getElementById("playlist-list"),
    btnSelAll: document.getElementById("btn-sel-all"),
    btnSelNone: document.getElementById("btn-sel-none"),
    btnSelInvert: document.getElementById("btn-sel-invert"),
    btnDownloadSelected: document.getElementById("btn-download-selected"),
    globalText: document.getElementById("global-progress-text"),
    globalFill: document.getElementById("global-progress-fill"),
    queueList: document.getElementById("queue-list"),
    btnClearFinished: document.getElementById("btn-clear-finished"),
    toastRegion: document.getElementById("toast-region"),
  };

  let playlistEntries = [];
  let selectedIds = new Set();
  let jobsMap = new Map();

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return {};
      const p = JSON.parse(raw);
      return p && typeof p === "object" ? p : {};
    } catch {
      return {};
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          theme: document.documentElement.getAttribute("data-theme"),
          format: els.formatSelect.value,
          quality: els.qualitySelect.value,
          concurrency: els.concSelect.value,
        })
      );
    } catch {
      /* ignore */
    }
  }

  function applyTheme(theme) {
    const t = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", t);
    els.themeIcon.textContent = t === "dark" ? "☀" : "☾";
  }

  function toast(msg, kind = "info") {
    const d = document.createElement("div");
    d.className = "toast" + (kind === "ok" ? " is-ok" : kind === "err" ? " is-err" : "");
    d.textContent = msg;
    els.toastRegion.appendChild(d);
    setTimeout(() => d.remove(), 3200);
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
    if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function syncQualityVisibility() {
    const isVideo = els.formatSelect.value === "mp4";
    els.qualityField.style.opacity = isVideo ? "1" : "0.45";
    els.qualitySelect.disabled = !isVideo;
  }

  function getOptions() {
    return {
      format: els.formatSelect.value,
      quality: els.qualitySelect.value,
      concurrency: Number.parseInt(els.concSelect.value, 10) || 2,
    };
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function checkHealth() {
    try {
      const h = await api("/api/health");
      els.pillYtdlp.textContent = h.tools.ytdlp.ok ? `yt-dlp ${h.tools.ytdlp.version}` : "yt-dlp yoxdur";
      els.pillYtdlp.className = "pill " + (h.tools.ytdlp.ok ? "is-ok" : "is-err");
      els.pillFfmpeg.textContent = h.tools.ffmpeg.ok ? "ffmpeg OK" : "ffmpeg yoxdur";
      els.pillFfmpeg.className = "pill " + (h.tools.ffmpeg.ok ? "is-ok" : "is-err");
    } catch {
      els.pillYtdlp.textContent = "server əlçatmazdır";
      els.pillYtdlp.className = "pill is-err";
    }
  }

  function updateSelectedButton() {
    els.btnDownloadSelected.textContent = `Seçilənləri yüklə (${selectedIds.size})`;
    els.btnDownloadSelected.disabled = selectedIds.size === 0;
  }

  function renderPlaylist() {
    const q = els.playlistSearch.value.trim().toLowerCase();
    const visible = playlistEntries.filter(
      (item) => !q || item.title.toLowerCase().includes(q) || item.channel.toLowerCase().includes(q)
    );
    els.playlistList.textContent = "";

    for (const item of visible) {
      const row = document.createElement("label");
      row.className = "pl-item" + (selectedIds.has(item.id) ? " is-selected" : "");

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "pl-check";
      cb.checked = selectedIds.has(item.id);
      cb.addEventListener("change", () => {
        if (cb.checked) selectedIds.add(item.id);
        else selectedIds.delete(item.id);
        row.classList.toggle("is-selected", cb.checked);
        updateSelectedButton();
      });

      const img = document.createElement("img");
      img.className = "pl-thumb";
      img.alt = "";
      img.loading = "lazy";
      if (item.thumbnail) img.src = item.thumbnail;

      const info = document.createElement("div");
      info.className = "pl-info";
      const t = document.createElement("div");
      t.className = "pl-title";
      t.textContent = item.title;
      const m = document.createElement("div");
      m.className = "pl-meta";
      m.textContent = [item.channel, item.duration].filter(Boolean).join(" · ") || "YouTube";
      info.append(t, m);

      row.append(cb, img, info);
      els.playlistList.appendChild(row);
    }

    updateSelectedButton();
  }

  function renderStats(stats) {
    els.statTotal.textContent = String(stats.total || 0);
    els.statActive.textContent = String(stats.active || 0);
    els.statCompleted.textContent = String(stats.completed || 0);
    els.statFailed.textContent = String(stats.failed || 0);
    els.globalFill.style.width = `${stats.avgPercent || 0}%`;
    els.globalText.textContent = stats.total
      ? `Ümumi irəliləyiş: ${stats.avgPercent || 0}% (${stats.completed}/${stats.total} hazır)`
      : "Hələ aktiv yükləmə yoxdur.";
  }

  function buildJobCard(job) {
    const card = document.createElement("div");
    card.className = "job-card";
    card.dataset.jobId = job.id;

    const top = document.createElement("div");
    top.className = "job-top";
    const title = document.createElement("div");
    title.className = "job-title";
    title.textContent = job.title;
    const badge = document.createElement("span");
    badge.className = `badge badge-${job.status}`;
    badge.textContent = STATUS_LABELS[job.status] || job.status;
    top.append(title, badge);

    const meta = document.createElement("div");
    meta.className = "job-meta";
    const parts = [job.format.toUpperCase()];
    if (job.format === "mp4") parts.push(job.quality === "best" ? "Ən yaxşı" : `${job.quality}p`);
    parts.push(`${Math.round(job.percent || 0)}%`);
    if (job.fileSize) parts.push(formatBytes(job.fileSize));
    else if (job.size) parts.push(job.size);
    if (job.speed) parts.push(job.speed);
    if (job.eta) parts.push(`Qalıb: ${job.eta}`);
    meta.textContent = parts.join(" · ");

    const track = document.createElement("div");
    track.className = "progress-track";
    track.style.marginBottom = "0";
    const fill = document.createElement("div");
    fill.className =
      "progress-fill" +
      (job.status === "completed" ? " is-ok" : job.status === "error" ? " is-err" : "");
    fill.style.width = `${job.status === "completed" ? 100 : job.percent || 0}%`;
    track.appendChild(fill);

    card.append(top, meta, track);

    if (job.error) {
      const err = document.createElement("div");
      err.className = "job-err";
      err.textContent = job.error;
      card.appendChild(err);
    }

    const actions = document.createElement("div");
    actions.className = "job-actions";

    const addBtn = (label, cls, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn btn-sm ${cls}`;
      b.textContent = label;
      b.addEventListener("click", fn);
      actions.appendChild(b);
    };

    if (job.status === "downloading") {
      addBtn("Pauza", "btn-secondary", () => jobAction(job.id, "pause"));
      addBtn("Dayandır", "btn-danger", () => jobAction(job.id, "cancel"));
    } else if (job.status === "paused") {
      addBtn("Davam et", "btn-accent", () => jobAction(job.id, "resume"));
      addBtn("Dayandır", "btn-danger", () => jobAction(job.id, "cancel"));
    } else if (job.status === "queued") {
      addBtn("Ləğv et", "btn-danger", () => jobAction(job.id, "cancel"));
    } else if (job.status === "error" || job.status === "cancelled") {
      addBtn("Yenidən cəhd et", "btn-accent", () => jobAction(job.id, "retry"));
    } else if (job.status === "completed") {
      const dl = document.createElement("a");
      dl.className = "btn btn-sm btn-ok";
      dl.href = `/api/jobs/${job.id}/file`;
      dl.textContent = "Faylı endir";
      actions.appendChild(dl);
    }

    if (job.status !== "downloading") {
      addBtn("Sil", "btn-ghost", () => deleteJob(job.id));
    }

    card.appendChild(actions);
    return card;
  }

  function renderQueue() {
    els.queueList.textContent = "";
    const list = Array.from(jobsMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "Növbə boşdur. Yuxarıda YouTube linki daxil edib yükləməyə başlayın.";
      els.queueList.appendChild(empty);
      return;
    }
    for (const job of list) {
      els.queueList.appendChild(buildJobCard(job));
    }
  }

  async function jobAction(id, action) {
    try {
      await api(`/api/jobs/${id}/${action}`, { method: "POST" });
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function deleteJob(id) {
    try {
      await api(`/api/jobs/${id}`, { method: "DELETE" });
    } catch (err) {
      toast(err.message, "err");
    }
  }

  function connectSse() {
    const es = new EventSource("/api/events");
    es.onopen = () => {
      els.pillSse.textContent = "canlı əlaqə OK";
      els.pillSse.className = "pill is-ok";
    };
    es.onerror = () => {
      els.pillSse.textContent = "yenidən qoşulur…";
      els.pillSse.className = "pill is-err";
    };
    es.addEventListener("snapshot", (ev) => {
      const snap = JSON.parse(ev.data);
      jobsMap = new Map(snap.jobs.map((j) => [j.id, j]));
      renderStats(snap.stats);
      renderQueue();
    });
    es.addEventListener("job", (ev) => {
      const job = JSON.parse(ev.data);
      jobsMap.set(job.id, job);
      const existing = els.queueList.querySelector(`[data-job-id="${job.id}"]`);
      const fresh = buildJobCard(job);
      if (existing) existing.replaceWith(fresh);
      else renderQueue();
    });
    es.addEventListener("stats", (ev) => {
      renderStats(JSON.parse(ev.data));
    });
  }

  async function enqueueItems(items) {
    try {
      await api("/api/jobs", {
        method: "POST",
        body: JSON.stringify({ items, options: getOptions() }),
      });
      toast(`${items.length} video növbəyə əlavə edildi.`, "ok");
    } catch (err) {
      toast(err.message, "err");
    }
  }

  els.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = els.urlInput.value.trim();
    if (!url) {
      toast("YouTube linkini daxil edin.", "err");
      return;
    }
    els.fetchBtn.disabled = true;
    els.fetchBtn.textContent = "Yüklənir…";
    try {
      const info = await api("/api/info", { method: "POST", body: JSON.stringify({ url }) });
      playlistEntries = info.entries || [];
      selectedIds = new Set(playlistEntries.map((x) => x.id));
      els.playlistTitle.textContent = info.title || "Video siyahısı";
      els.playlistMeta.textContent = `${playlistEntries.length} video tapıldı`;
      els.playlistSection.hidden = playlistEntries.length === 0;
      renderPlaylist();
      toast(`${playlistEntries.length} video siyahıya alındı.`, "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.fetchBtn.disabled = false;
      els.fetchBtn.textContent = "Siyahını al";
    }
  });

  els.quickBtn.addEventListener("click", async () => {
    const url = els.urlInput.value.trim();
    if (!url) {
      toast("YouTube linkini daxil edin.", "err");
      return;
    }
    await enqueueItems([{ id: "", title: url, url }]);
  });

  els.pasteBtn.addEventListener("click", async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        els.urlInput.value = txt.trim();
        toast("Link yapışdırıldı.", "ok");
      }
    } catch {
      toast("Clipboard icazəsi verilmədi — Ctrl+V ilə yapışdırın.", "err");
    }
  });

  els.btnDownloadSelected.addEventListener("click", async () => {
    const chosen = playlistEntries.filter((x) => selectedIds.has(x.id));
    if (!chosen.length) return;
    await enqueueItems(chosen);
  });

  els.btnSelAll.addEventListener("click", () => {
    selectedIds = new Set(playlistEntries.map((x) => x.id));
    renderPlaylist();
  });
  els.btnSelNone.addEventListener("click", () => {
    selectedIds.clear();
    renderPlaylist();
  });
  els.btnSelInvert.addEventListener("click", () => {
    const next = new Set();
    for (const item of playlistEntries) {
      if (!selectedIds.has(item.id)) next.add(item.id);
    }
    selectedIds = next;
    renderPlaylist();
  });
  els.playlistSearch.addEventListener("input", renderPlaylist);

  els.btnClearFinished.addEventListener("click", async () => {
    try {
      await api("/api/jobs/clear", { method: "POST" });
      toast("Bitmiş işlər təmizləndi.", "ok");
    } catch (err) {
      toast(err.message, "err");
    }
  });

  els.themeBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    savePrefs();
  });
  els.formatSelect.addEventListener("change", () => {
    syncQualityVisibility();
    savePrefs();
  });
  els.qualitySelect.addEventListener("change", savePrefs);
  els.concSelect.addEventListener("change", savePrefs);

  const prefs = loadPrefs();
  applyTheme(prefs.theme || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  if (prefs.format) els.formatSelect.value = prefs.format;
  if (prefs.quality) els.qualitySelect.value = prefs.quality;
  if (prefs.concurrency) els.concSelect.value = prefs.concurrency;
  syncQualityVisibility();

  checkHealth();
  connectSse();
})();
