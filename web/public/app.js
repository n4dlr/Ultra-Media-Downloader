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
    mobileSseDot: document.getElementById("mobile-sse-dot"),
    form: document.getElementById("fetch-form"),
    urlInput: document.getElementById("url-input"),
    clearUrlBtn: document.getElementById("btn-clear-url"),
    urlHint: document.getElementById("url-hint"),
    pasteBtn: document.getElementById("btn-paste"),
    formatSelect: document.getElementById("format-select"),
    segBtns: Array.from(document.querySelectorAll(".seg-btn")),
    qualityField: document.getElementById("quality-field"),
    qualitySelect: document.getElementById("quality-select"),
    concSelect: document.getElementById("concurrency-select"),
    concNote: document.getElementById("conc-note"),
    concMaxBtn: document.getElementById("btn-conc-max"),
    destInput: document.getElementById("dest-input"),
    destPickBtn: document.getElementById("btn-pick-dest"),
    destSaveBtn: document.getElementById("btn-save-dest"),
    destOpenBtn: document.getElementById("btn-open-dest"),
    destPresetBtns: Array.from(document.querySelectorAll(".preset-chip")),
    numberPrefixChk: document.getElementById("chk-number-prefix"),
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
    filterTabs: Array.from(document.querySelectorAll(".filter-tab")),
    cntAll: document.getElementById("cnt-all"),
    cntActive: document.getElementById("cnt-active"),
    cntCompleted: document.getElementById("cnt-completed"),
    cntError: document.getElementById("cnt-error"),
    queueList: document.getElementById("queue-list"),
    btnClearFinished: document.getElementById("btn-clear-finished"),
    toastRegion: document.getElementById("toast-region"),
  };

  let playlistEntries = [];
  let playlistTitle = "";
  let selectedIds = new Set();
  let jobsMap = new Map();
  let activeFilter = "all";
  let configPresets = {};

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

  function setPill(el, text, state) {
    const label = el.querySelector(".pill-label");
    if (label) label.textContent = text;
    else el.textContent = text;
    el.className = "pill" + (state === "ok" ? " is-ok" : state === "err" ? " is-err" : "");
  }

  function toast(msg, kind = "info") {
    const d = document.createElement("div");
    d.className = "toast" + (kind === "ok" ? " is-ok" : kind === "err" ? " is-err" : "");
    d.textContent = msg;
    els.toastRegion.appendChild(d);
    setTimeout(() => d.remove(), 3400);
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
    if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function syncFormatUi(fmt) {
    els.formatSelect.value = fmt;
    for (const btn of els.segBtns) {
      const active = btn.dataset.format === fmt;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    const isVideo = fmt === "mp4";
    els.qualityField.style.opacity = isVideo ? "1" : "0.48";
    els.qualitySelect.disabled = !isVideo;
  }

  function updateUrlHint() {
    const raw = els.urlInput.value.trim();
    els.clearUrlBtn.hidden = raw.length === 0;
    if (!raw) {
      els.urlHint.textContent = "";
      els.urlHint.className = "url-hint";
      return;
    }
    try {
      const u = new URL(raw);
      const host = u.hostname.toLowerCase();
      const allowed = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];
      if (!allowed.includes(host) || (u.protocol !== "http:" && u.protocol !== "https:")) {
        els.urlHint.textContent = "Yalnız YouTube linkləri (youtube.com, youtu.be) dəstəklənir.";
        els.urlHint.className = "url-hint is-err";
        return;
      }
      if (u.searchParams.has("list") || u.pathname.includes("/playlist")) {
        els.urlHint.textContent = "Playlist linki aşkarlandı — \"Siyahını al\" ilə bütün videolara baxa bilərsiniz.";
        els.urlHint.className = "url-hint is-accent";
      } else {
        els.urlHint.textContent = "Etibarlı YouTube video linki.";
        els.urlHint.className = "url-hint is-ok";
      }
    } catch {
      els.urlHint.textContent = "Tam URL daxil edin (https://www.youtube.com/...).";
      els.urlHint.className = "url-hint is-err";
    }
  }

  function getOptions(extra = {}) {
    return {
      format: els.formatSelect.value,
      quality: els.qualitySelect.value,
      concurrency: Number.parseInt(els.concSelect.value, 10) || 2,
      outputDir: els.destInput ? els.destInput.value.trim() : "",
      numberPrefix: els.numberPrefixChk ? els.numberPrefixChk.checked : true,
      ...extra,
    };
  }

  async function loadConfig() {
    try {
      const cfg = await api("/api/config");
      configPresets = cfg.presets || {};
      if (els.destInput && !els.destInput.value) {
        els.destInput.value = cfg.downloadRoot || "";
      }
    } catch {
      /* ignore */
    }
  }

  async function pickDestFolder() {
    if (els.destPickBtn) {
      els.destPickBtn.disabled = true;
      els.destPickBtn.textContent = "Açılır…";
    }
    try {
      const res = await api("/api/pick-folder", { method: "POST" });
      if (res.cancelled) return;
      els.destInput.value = res.downloadRoot;
      toast(`Hədəf qovluq seçildi: ${res.downloadRoot}`, "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      if (els.destPickBtn) {
        els.destPickBtn.disabled = false;
        els.destPickBtn.textContent = "Qovluq seç…";
      }
    }
  }

  async function saveDestFolder(dir) {
    const target = (dir ?? els.destInput.value).trim();
    if (!target) {
      toast("Qovluq yolunu daxil edin.", "err");
      return;
    }
    try {
      const res = await api("/api/config", {
        method: "POST",
        body: JSON.stringify({ downloadRoot: target }),
      });
      els.destInput.value = res.downloadRoot;
      toast("Hədəf qovluq yadda saxlandı.", "ok");
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function openFolder(dir) {
    try {
      await api("/api/open-folder", {
        method: "POST",
        body: JSON.stringify({ dir: dir || els.destInput.value.trim() }),
      });
    } catch (err) {
      toast(err.message, "err");
    }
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
      setPill(els.pillYtdlp, h.tools.ytdlp.ok ? `yt-dlp ${h.tools.ytdlp.version}` : "yt-dlp yoxdur", h.tools.ytdlp.ok ? "ok" : "err");
      setPill(els.pillFfmpeg, h.tools.ffmpeg.ok ? "ffmpeg OK" : "ffmpeg yoxdur", h.tools.ffmpeg.ok ? "ok" : "err");
    } catch {
      setPill(els.pillYtdlp, "server əlçatmazdır", "err");
    }
  }

  const MAX_SAFE_CONCURRENCY = 200;

  function getMaxConcurrency() {
    const basis = selectedIds.size || playlistEntries.length || 10;
    return Math.min(MAX_SAFE_CONCURRENCY, Math.max(1, basis));
  }

  function rebuildConcurrencyOptions(preferredValue) {
    const maxAllowed = Math.max(10, getMaxConcurrency());
    const current = Number.parseInt(preferredValue ?? els.concSelect.value, 10) || 2;
    const base = [1, 2, 3, 4, 6, 8, 10, 15, 20, 30, 50, 75, 100, 150, 200].filter((n) => n <= maxAllowed);
    const dynamicMax = getMaxConcurrency();
    const values = new Set(base);
    if (playlistEntries.length > 0) values.add(Math.min(MAX_SAFE_CONCURRENCY, playlistEntries.length));
    if (selectedIds.size > 0) values.add(Math.min(MAX_SAFE_CONCURRENCY, selectedIds.size));
    const sorted = Array.from(values).sort((a, b) => a - b);

    els.concSelect.textContent = "";
    for (const n of sorted) {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = n === 2 ? "2 axın (Tövsiyə)" : n === dynamicMax && playlistEntries.length > 1 ? `${n} axın (Maks)` : `${n} axın`;
      els.concSelect.appendChild(opt);
    }

    const clamped = Math.min(maxAllowed, Math.max(1, current));
    els.concSelect.value = sorted.includes(clamped) ? String(clamped) : String(sorted[0]);

    if (els.concNote) {
      els.concNote.textContent = playlistEntries.length > 0
        ? `(maks. ${dynamicMax}${playlistEntries.length > MAX_SAFE_CONCURRENCY ? " / təhlükəsizlik limiti" : ""})`
        : "(maks. 10)";
    }
    if (els.concMaxBtn) {
      els.concMaxBtn.textContent = playlistEntries.length > 0 ? `Maks (${dynamicMax})` : "Maks (10)";
    }
  }

  function updateSelectedButton() {
    els.btnDownloadSelected.textContent = `Seçilənləri yüklə (${selectedIds.size})`;
    els.btnDownloadSelected.disabled = selectedIds.size === 0;
    if (playlistEntries.length) {
      els.playlistMeta.textContent = `${selectedIds.size} / ${playlistEntries.length} video seçilib`;
    }
    rebuildConcurrencyOptions();
  }

  function renderPlaylist() {
    const q = els.playlistSearch.value.trim().toLowerCase();
    const visible = playlistEntries.filter(
      (item) => !q || item.title.toLowerCase().includes(q) || item.channel.toLowerCase().includes(q)
    );
    els.playlistList.textContent = "";

    if (!visible.length && playlistEntries.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = `"${els.playlistSearch.value.trim()}" üzrə video tapılmadı.`;
      els.playlistList.appendChild(empty);
      updateSelectedButton();
      return;
    }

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
      const seq = document.createElement("span");
      seq.className = "seq-badge";
      seq.textContent = String(item.index || 0).padStart(2, "0");
      t.append(seq, document.createTextNode(item.title));
      const m = document.createElement("div");
      m.className = "pl-meta";
      m.textContent = [item.channel, item.duration].filter(Boolean).join(" · ") || "YouTube";
      info.append(t, m);

      row.append(cb, img, info);
      els.playlistList.appendChild(row);
    }

    updateSelectedButton();
  }

  function updateFilterCounts() {
    const all = Array.from(jobsMap.values());
    const active = all.filter((j) => j.status === "downloading" || j.status === "queued" || j.status === "paused").length;
    const completed = all.filter((j) => j.status === "completed").length;
    const error = all.filter((j) => j.status === "error" || j.status === "cancelled").length;
    els.cntAll.textContent = String(all.length);
    els.cntActive.textContent = String(active);
    els.cntCompleted.textContent = String(completed);
    els.cntError.textContent = String(error);
  }

  function matchesFilter(job) {
    if (activeFilter === "all") return true;
    if (activeFilter === "active") return job.status === "downloading" || job.status === "queued" || job.status === "paused";
    if (activeFilter === "completed") return job.status === "completed";
    if (activeFilter === "error") return job.status === "error" || job.status === "cancelled";
    return true;
  }

  function renderStats(stats) {
    els.statTotal.textContent = String(stats.total || 0);
    els.statActive.textContent = String(stats.active || 0);
    els.statCompleted.textContent = String(stats.completed || 0);
    els.statFailed.textContent = String(stats.failed || 0);
    els.globalFill.style.width = `${stats.avgPercent || 0}%`;
    els.globalFill.className =
      "progress-fill" + (stats.active > 0 ? " is-active" : stats.total > 0 && stats.completed === stats.total ? " is-ok" : "");
    els.globalText.textContent = stats.total
      ? `Ümumi irəliləyiş: ${stats.avgPercent || 0}% (${stats.completed}/${stats.total} hazır)`
      : "Hələ aktiv yükləmə yoxdur.";
    updateFilterCounts();
  }

  function buildJobCard(job) {
    const card = document.createElement("div");
    card.className = "job-card";
    card.dataset.jobId = job.id;

    const top = document.createElement("div");
    top.className = "job-top";
    const title = document.createElement("div");
    title.className = "job-title";
    if (job.prefix) {
      const seq = document.createElement("span");
      seq.className = "seq-badge";
      seq.textContent = job.prefix.replace(/\s*-$/, "").trim();
      title.append(seq, document.createTextNode(job.title));
    } else {
      title.textContent = job.title;
    }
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
    if (job.eta) parts.push(`ETA ${job.eta}`);
    meta.textContent = parts.join(" · ");

    const track = document.createElement("div");
    track.className = "progress-track";
    track.style.marginBottom = "0";
    const fill = document.createElement("div");
    fill.className =
      "progress-fill" +
      (job.status === "downloading"
        ? " is-active"
        : job.status === "completed"
          ? " is-ok"
          : job.status === "error"
            ? " is-err"
            : "");
    fill.style.width = `${job.status === "completed" ? 100 : job.percent || 0}%`;
    track.appendChild(fill);

    card.append(top, meta, track);

    if (job.status === "completed" && job.dir) {
      const savedPath = document.createElement("div");
      savedPath.className = "job-path";
      savedPath.textContent = `Qovluq: ${job.dir}${job.fileName ? " / " + job.fileName : ""}`;
      card.appendChild(savedPath);
    }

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
      addBtn("Qovluğu aç", "btn-ok", () => openFolder(job.dir));
      const dl = document.createElement("a");
      dl.className = "btn btn-sm btn-secondary";
      dl.href = `/api/jobs/${job.id}/file`;
      dl.textContent = "Brauzerdə endir";
      actions.appendChild(dl);
    }

    if (job.status !== "downloading") {
      addBtn("Sil", "btn-ghost", () => deleteJob(job.id));
    }

    card.appendChild(actions);
    return card;
  }

  function renderEmptyState(filtered) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const icon = document.createElement("span");
    icon.className = "empty-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = filtered ? "⌕" : "↓";

    const title = document.createElement("div");
    title.className = "empty-title";
    title.textContent = filtered ? "Bu filtr üzrə nəticə yoxdur" : "Yükləmə növbəsi boşdur";

    const sub = document.createElement("p");
    sub.className = "small muted";
    sub.textContent = filtered
      ? "Digər filtrə keçib bütün işlərə baxa bilərsiniz."
      : "Yuxarıda YouTube linki daxil edib dərhal başlaya bilərsiniz.";

    empty.append(icon, title, sub);

    if (!filtered) {
      const steps = document.createElement("div");
      steps.className = "empty-steps";
      for (const s of ["1. Linki yapışdır", "2. Formatı seç", "3. Canlı izlə & endir"]) {
        const chip = document.createElement("span");
        chip.className = "step-chip";
        chip.textContent = s;
        steps.appendChild(chip);
      }
      empty.appendChild(steps);
    }

    return empty;
  }

  function renderQueue() {
    els.queueList.textContent = "";
    const all = Array.from(jobsMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    const list = all.filter(matchesFilter);
    updateFilterCounts();
    if (!list.length) {
      els.queueList.appendChild(renderEmptyState(all.length > 0));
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
      setPill(els.pillSse, "canlı əlaqə OK", "ok");
      els.mobileSseDot.className = "mobile-dot is-ok";
    };
    es.onerror = () => {
      setPill(els.pillSse, "yenidən qoşulur…", "err");
      els.mobileSseDot.className = "mobile-dot is-err";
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
      updateFilterCounts();
      const existing = els.queueList.querySelector(`[data-job-id="${job.id}"]`);
      if (existing && matchesFilter(job)) {
        existing.replaceWith(buildJobCard(job));
      } else {
        renderQueue();
      }
    });
    es.addEventListener("stats", (ev) => {
      renderStats(JSON.parse(ev.data));
    });
  }

  async function enqueueItems(items, extraOptions = {}) {
    try {
      await api("/api/jobs", {
        method: "POST",
        body: JSON.stringify({ items, options: getOptions(extraOptions) }),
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
      els.urlInput.focus();
      return;
    }
    els.fetchBtn.disabled = true;
    els.fetchBtn.classList.add("is-loading");
    els.fetchBtn.querySelector(".btn-label").textContent = "Axtarılır…";
    try {
      const info = await api("/api/info", { method: "POST", body: JSON.stringify({ url }) });
      playlistEntries = info.entries || [];
      if (!playlistEntries.length) {
        els.playlistSection.hidden = true;
        toast(
          "Heç bir video tapılmadı. Playlist gizli/boş ola bilər və ya yt-dlp versiyası köhnədir (yeniləyin: ./setup.sh).",
          "err"
        );
        return;
      }
      playlistTitle = info.title || "Video siyahısı";
      selectedIds = new Set(playlistEntries.map((x) => x.id));
      els.playlistTitle.textContent = playlistTitle;
      els.playlistSection.hidden = false;
      renderPlaylist();
      els.playlistSection.scrollIntoView({ behavior: "smooth", block: "start" });
      toast(`${playlistEntries.length} video siyahıya alındı.`, "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.fetchBtn.disabled = false;
      els.fetchBtn.classList.remove("is-loading");
      els.fetchBtn.querySelector(".btn-label").textContent = "Siyahını al";
    }
  });

  els.quickBtn.addEventListener("click", async () => {
    const url = els.urlInput.value.trim();
    if (!url) {
      toast("YouTube linkini daxil edin.", "err");
      els.urlInput.focus();
      return;
    }
    await enqueueItems([{ id: "", title: url, url }]);
  });

  els.urlInput.addEventListener("input", updateUrlHint);
  els.clearUrlBtn.addEventListener("click", () => {
    els.urlInput.value = "";
    updateUrlHint();
    els.urlInput.focus();
  });

  els.pasteBtn.addEventListener("click", async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        els.urlInput.value = txt.trim();
        updateUrlHint();
        toast("Link yapışdırıldı.", "ok");
      }
    } catch {
      toast("Clipboard icazəsi verilmədi — Ctrl+V ilə yapışdırın.", "err");
    }
  });

  for (const btn of els.segBtns) {
    btn.addEventListener("click", () => {
      syncFormatUi(btn.dataset.format);
      savePrefs();
    });
  }

  for (const tab of els.filterTabs) {
    tab.addEventListener("click", () => {
      activeFilter = tab.dataset.filter;
      for (const t of els.filterTabs) {
        const active = t === tab;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      }
      renderQueue();
    });
  }

  els.btnDownloadSelected.addEventListener("click", async () => {
    const chosen = playlistEntries
      .filter((x) => selectedIds.has(x.id))
      .sort((a, b) => (a.index || 0) - (b.index || 0));
    if (!chosen.length) return;
    await enqueueItems(chosen, { playlistTitle });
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
    syncFormatUi(els.formatSelect.value);
    savePrefs();
  });
  els.qualitySelect.addEventListener("change", savePrefs);
  els.concSelect.addEventListener("change", savePrefs);
  if (els.concMaxBtn) {
    els.concMaxBtn.addEventListener("click", () => {
      const maxVal = getMaxConcurrency();
      rebuildConcurrencyOptions(maxVal);
      els.concSelect.value = String(maxVal);
      savePrefs();
      toast(`Paralel yükləmə maksimuma təyin edildi: ${maxVal} axın`, "ok");
    });
  }

  const prefs = loadPrefs();
  applyTheme(prefs.theme || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  syncFormatUi(prefs.format || "mp4");
  if (prefs.quality) els.qualitySelect.value = prefs.quality;
  rebuildConcurrencyOptions(prefs.concurrency || 2);
  updateUrlHint();

  if (els.destPickBtn) {
    els.destPickBtn.addEventListener("click", pickDestFolder);
  }
  if (els.destSaveBtn) {
    els.destSaveBtn.addEventListener("click", () => saveDestFolder());
  }
  if (els.destOpenBtn) {
    els.destOpenBtn.addEventListener("click", () => openFolder());
  }
  for (const chip of els.destPresetBtns) {
    chip.addEventListener("click", () => {
      const target = configPresets[chip.dataset.preset];
      if (target) saveDestFolder(target);
    });
  }

  loadConfig();
  checkHealth();
  connectSse();
})();
