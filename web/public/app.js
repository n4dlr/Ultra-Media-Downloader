"use strict";

(function () {
  const PREFS_KEY = "yt_ultra_web_prefs_v2";
  const STATUS_LABELS = {
    queued: "Növbədə",
    downloading: "Yüklənir",
    paused: "Pauzada",
    completed: "Hazır",
    error: "Xəta",
    cancelled: "Dayandırıldı",
  };

  const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);
  const TT_HOSTS = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);
  const IG_HOSTS = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);

  const els = {
    themeBtn: document.getElementById("btn-theme"),
    themeIcon: document.getElementById("theme-icon"),
    pillYtdlp: document.getElementById("pill-ytdlp"),
    pillGallerydl: document.getElementById("pill-gallerydl"),
    pillFfmpeg: document.getElementById("pill-ffmpeg"),
    pillLibwebp: document.getElementById("pill-libwebp"),
    pillSse: document.getElementById("pill-sse"),
    mobileSseDot: document.getElementById("mobile-sse-dot"),
    modeTabs: Array.from(document.querySelectorAll(".mode-tab")),
    tabPanelMain: document.getElementById("tab-panel-main"),
    tabPanelConverter: document.getElementById("tab-panel-converter"),
    tabPanelWhatsapp: document.getElementById("tab-panel-whatsapp"),
    tabPanelHistory: document.getElementById("tab-panel-history"),
    tabPanelAccountExport: document.getElementById("tab-panel-account-export"),
    historySearch: document.getElementById("history-search"),
    historyPlatform: document.getElementById("history-platform"),
    historyList: document.getElementById("history-list"),
    btnHistoryRefresh: document.getElementById("btn-history-refresh"),
    btnHistoryClear: document.getElementById("btn-history-clear"),
    accountExportFiles: document.getElementById("account-export-files"),
    accountExportPlatform: document.getElementById("account-export-platform"),
    accountExportLoad: document.getElementById("btn-account-export-load"),
    accountExportStatus: document.getElementById("account-export-status"),
    accountExportSearch: document.getElementById("account-export-search"),
    accountExportRelation: document.getElementById("account-export-relation"),
    accountExportSelectFilter: document.getElementById("btn-account-export-select-filter"),
    accountExportClearSelection: document.getElementById("btn-account-export-clear-selection"),
    accountExportCsv: document.getElementById("btn-account-export-csv"),
    accountExportJson: document.getElementById("btn-account-export-json"),
    accountExportSection: document.getElementById("account-export-section"),
    accountExportDownload: document.getElementById("btn-account-export-download"),
    accountExportCount: document.getElementById("account-export-count"),
    accountExportList: document.getElementById("account-export-list"),
    accountExportPrev: document.getElementById("btn-account-export-prev"),
    accountExportNext: document.getElementById("btn-account-export-next"),
    accountExportPage: document.getElementById("account-export-page"),
    form: document.getElementById("fetch-form"),
    urlInput: document.getElementById("url-input"),
    platformBadge: document.getElementById("platform-badge"),
    clearUrlBtn: document.getElementById("btn-clear-url"),
    urlHint: document.getElementById("url-hint"),
    pasteBtn: document.getElementById("btn-paste"),
    profileControls: document.getElementById("profile-controls"),
    sectionBtns: Array.from(document.querySelectorAll(".section-btn")),
    profileLimit: document.getElementById("profile-limit"),
    formatSelect: document.getElementById("format-select"),
    segBtns: Array.from(document.querySelectorAll(".seg-btn")),
    qualityField: document.getElementById("quality-field"),
    qualitySelect: document.getElementById("quality-select"),
    bitrateField: document.getElementById("bitrate-field"),
    bitrateSelect: document.getElementById("bitrate-select"),
    concSelect: document.getElementById("concurrency-select"),
    concNote: document.getElementById("conc-note"),
    concMaxBtn: document.getElementById("btn-conc-max"),
    cookieBox: document.getElementById("cookie-box"),
    cookieBrowser: document.getElementById("cookie-browser"),
    cookieFile: document.getElementById("cookie-file"),
    destInput: document.getElementById("dest-input"),
    destPickBtn: document.getElementById("btn-pick-dest"),
    destSaveBtn: document.getElementById("btn-save-dest"),
    destOpenBtn: document.getElementById("btn-open-dest"),
    destPresetBtns: Array.from(document.querySelectorAll(".preset-chip")),
    numberPrefixChk: document.getElementById("chk-number-prefix"),
    fetchBtn: document.getElementById("btn-fetch"),
    quickBtn: document.getElementById("btn-quick-download"),
    convertForm: document.getElementById("convert-form"),
    convFile: document.getElementById("conv-file"),
    convBitrate: document.getElementById("conv-bitrate"),
    convTitle: document.getElementById("conv-title"),
    convArtist: document.getElementById("conv-artist"),
    btnConvert: document.getElementById("btn-convert"),
    convResult: document.getElementById("conv-result"),
    waStatusForm: document.getElementById("whatsapp-status-form"),
    waStatusFile: document.getElementById("wa-status-file"),
    waStatusFit: document.getElementById("wa-status-fit"),
    waStatusSeconds: document.getElementById("wa-status-seconds"),
    btnWaStatus: document.getElementById("btn-wa-status"),
    waStatusProgress: document.getElementById("wa-status-progress"),
    waStatusResult: document.getElementById("wa-status-result"),
    waStickerForm: document.getElementById("whatsapp-sticker-form"),
    waStickerFile: document.getElementById("wa-sticker-file"),
    waStickerKind: document.getElementById("wa-sticker-kind"),
    btnWaSticker: document.getElementById("btn-wa-sticker"),
    waStickerPreview: document.getElementById("wa-sticker-preview"),
    waVoiceForm: document.getElementById("whatsapp-voice-form"),
    waVoiceFile: document.getElementById("wa-voice-file"),
    btnWaVoice: document.getElementById("btn-wa-voice"),
    waVoiceResult: document.getElementById("wa-voice-result"),
    cutStart: document.getElementById("cut-start"),
    cutEnd: document.getElementById("cut-end"),
    chkSubtitles: document.getElementById("chk-subtitles"),
    subtitleLanguage: document.getElementById("subtitle-language"),
    subtitleMode: document.getElementById("subtitle-mode"),
    btnSubtitles: document.getElementById("btn-subtitles"),
    localCutForm: document.getElementById("local-cut-form"),
    localCutFile: document.getElementById("local-cut-file"),
    localCutFormat: document.getElementById("local-cut-format"),
    localCutStart: document.getElementById("local-cut-start"),
    localCutEnd: document.getElementById("local-cut-end"),
    btnLocalCut: document.getElementById("btn-local-cut"),
    localCutResult: document.getElementById("local-cut-result"),
    waStatusStart: document.getElementById("wa-status-start"),
    waStatusEnd: document.getElementById("wa-status-end"),
    statTotal: document.getElementById("stat-total"),
    statActive: document.getElementById("stat-active"),
    statCompleted: document.getElementById("stat-completed"),
    statFailed: document.getElementById("stat-failed"),
    playlistSection: document.getElementById("playlist-section"),
    profileCard: document.getElementById("profile-card"),
    profileAvatar: document.getElementById("profile-avatar"),
    profileName: document.getElementById("profile-name"),
    profileStatus: document.getElementById("profile-status"),
    playlistTitle: document.getElementById("playlist-title"),
    playlistMeta: document.getElementById("playlist-meta"),
    playlistSearch: document.getElementById("playlist-search"),
    playlistList: document.getElementById("playlist-list"),
    btnSelAll: document.getElementById("btn-sel-all"),
    btnSelNone: document.getElementById("btn-sel-none"),
    btnSelInvert: document.getElementById("btn-sel-invert"),
    btnLoadMore: document.getElementById("btn-load-more"),
    btnDownloadZip: document.getElementById("btn-download-zip"),
    btnDownloadSelected: document.getElementById("btn-download-selected"),
    batchesSection: document.getElementById("batches-section"),
    batchList: document.getElementById("batch-list"),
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

  let activeTab = "video";
  let activeSection = "posts";
  let currentPlatform = "";
  let currentProfile = null;
  let nextCursor = null;
  let playlistEntries = [];
  let playlistTitle = "";
  let selectedIds = new Set();
  let jobsMap = new Map();
  let batchesMap = new Map();
  let activeFilter = "all";
  let configPresets = {};
  let cookiesEnabled = true;
  let historySearchTimer = null;
  let accountExportEntries = [];
  let selectedAccountExportKeys = new Set();
  let accountExportPageIndex = 0;
  const ACCOUNT_EXPORT_PAGE_SIZE = 100;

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
          bitrate: els.bitrateSelect ? els.bitrateSelect.value : "192",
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
    if (!el) return;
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
    setTimeout(() => d.remove(), 3800);
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
    if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function switchTab(tab) {
    activeTab = tab;
    for (const btn of els.modeTabs) {
      const isAct = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", isAct);
      btn.setAttribute("aria-selected", String(isAct));
    }
    els.tabPanelMain.hidden = tab === "converter" || tab === "whatsapp" || tab === "history" || tab === "account-export";
    els.tabPanelConverter.hidden = tab !== "converter";
    if (els.tabPanelWhatsapp) els.tabPanelWhatsapp.hidden = tab !== "whatsapp";
    if (els.tabPanelHistory) els.tabPanelHistory.hidden = tab !== "history";
    if (els.tabPanelAccountExport) els.tabPanelAccountExport.hidden = tab !== "account-export";
    els.profileControls.hidden = tab !== "profile";
    if (tab === "history") loadHistory();
  }

  async function loadHistory() {
    if (!els.historyList) return;
    els.historyList.textContent = "Yüklənir…";
    const params = new URLSearchParams();
    if (els.historySearch.value.trim()) params.set("q", els.historySearch.value.trim());
    if (els.historyPlatform.value) params.set("platform", els.historyPlatform.value);
    try {
      const data = await api(`/api/history?${params.toString()}`);
      renderHistory(data.entries || []);
    } catch (err) {
      els.historyList.textContent = "";
      const message = document.createElement("p");
      message.className = "empty-state";
      message.textContent = err.message;
      els.historyList.appendChild(message);
    }
  }

  function renderHistory(entries) {
    els.historyList.textContent = "";
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Tarixçə boşdur.";
      els.historyList.appendChild(empty);
      return;
    }
    for (const entry of entries) {
      const card = document.createElement("div");
      card.className = "job-card";
      const head = document.createElement("div");
      head.className = "job-head";
      const title = document.createElement("div");
      title.className = "job-title";
      title.textContent = `[${String(entry.platform || "media").toUpperCase()}] ${entry.title || entry.fileName}`;
      const badge = document.createElement("span");
      badge.className = "job-status";
      badge.textContent = entry.fileSize ? formatBytes(entry.fileSize) : "Hazır";
      head.append(title, badge);
      card.appendChild(head);

      const meta = document.createElement("div");
      meta.className = "job-meta";
      meta.textContent = `${entry.fileName || ""} · ${entry.completedAt ? new Date(entry.completedAt).toLocaleString("az-AZ") : ""}`.replace(/^ · | · $/g, "");
      card.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "job-actions";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "btn btn-secondary btn-sm";
      open.textContent = "Qovluğu aç";
      open.addEventListener("click", () => api("/api/open-folder", {
        method: "POST",
        body: JSON.stringify({ dir: entry.outputDir }),
      }).catch((err) => toast(err.message, "err")));
      actions.appendChild(open);

      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn btn-primary btn-sm";
      retry.textContent = "Yenidən yüklə";
      retry.addEventListener("click", async () => {
        retry.disabled = true;
        try {
          await api(`/api/history/${encodeURIComponent(entry.id)}/retry`, { method: "POST", body: "{}" });
          toast("Yenidən yükləmə növbəyə əlavə edildi.", "ok");
        } catch (err) {
          toast(err.message, "err");
        } finally {
          retry.disabled = false;
        }
      });
      actions.appendChild(retry);
      card.appendChild(actions);
      els.historyList.appendChild(card);
    }
  }

  function getVisibleAccountExportEntries() {
    const query = els.accountExportSearch.value.trim().toLocaleLowerCase("az-AZ");
    const relation = els.accountExportRelation.value;
    return accountExportEntries.filter((entry) =>
      (!relation || entry.relation === relation) &&
      (!query || entry.username.toLocaleLowerCase("az-AZ").includes(query))
    );
  }

  function formatAccountExportTimestamp(rawTimestamp) {
    if (!rawTimestamp) return "";
    const numeric = Number(rawTimestamp);
    if (Number.isFinite(numeric) && numeric > 0) {
      const date = new Date(numeric < 1e12 ? numeric * 1000 : numeric);
      if (Number.isFinite(date.getTime())) return date.toLocaleString("az-AZ");
    }
    return String(rawTimestamp);
  }

  function updateAccountExportSelectionCount(filteredCount) {
    const selectedEntries = accountExportEntries.filter((entry) => selectedAccountExportKeys.has(entry.key));
    els.accountExportCount.textContent =
      `${selectedEntries.length.toLocaleString("az-AZ")} seçilib · ${accountExportEntries.length.toLocaleString("az-AZ")} ümumi qeyd · ${filteredCount.toLocaleString("az-AZ")} filtr nəticəsi`;
    els.accountExportCsv.disabled = selectedEntries.length === 0;
    els.accountExportJson.disabled = selectedEntries.length === 0;
    if (els.accountExportDownload) els.accountExportDownload.disabled = selectedEntries.length === 0;
  }

  function renderAccountExportEntries() {
    if (!els.accountExportList) return;
    const visibleEntries = getVisibleAccountExportEntries();
    const pageCount = Math.max(1, Math.ceil(visibleEntries.length / ACCOUNT_EXPORT_PAGE_SIZE));
    accountExportPageIndex = Math.min(accountExportPageIndex, pageCount - 1);
    const first = accountExportPageIndex * ACCOUNT_EXPORT_PAGE_SIZE;
    const pageEntries = visibleEntries.slice(first, first + ACCOUNT_EXPORT_PAGE_SIZE);

    els.accountExportList.textContent = "";
    if (!accountExportEntries.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Rəsmi export JSON fayllarını seçib “Siyahını oxu” düyməsini basın.";
      els.accountExportList.appendChild(empty);
    } else if (!visibleEntries.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Bu axtarış və filtrə uyğun qeyd tapılmadı.";
      els.accountExportList.appendChild(empty);
    } else {
      pageEntries.forEach((entry) => {
        const row = document.createElement("label");
        row.className = "account-export-row";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = selectedAccountExportKeys.has(entry.key);
        checkbox.setAttribute("aria-label", `${entry.username}, ${entry.relation === "followers" ? "izləyici" : "izlənilən"}`);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) selectedAccountExportKeys.add(entry.key);
          else selectedAccountExportKeys.delete(entry.key);
          updateAccountExportSelectionCount(visibleEntries.length);
          els.accountExportClearSelection.disabled = selectedAccountExportKeys.size === 0;
        });

        const details = document.createElement("span");
        details.className = "account-export-details";
        const username = document.createElement("span");
        username.className = "account-export-username";
        username.textContent = `@${entry.username}`;
        const metadata = document.createElement("span");
        metadata.className = "account-export-metadata";
        const relationLabel = entry.relation === "followers" ? "Məni izləyir" : "Mən izləyirəm";
        const timestamp = formatAccountExportTimestamp(entry.timestamp);
        metadata.textContent = [relationLabel, timestamp].filter(Boolean).join(" · ");
        details.append(username, metadata);
        row.append(checkbox, details);
        els.accountExportList.appendChild(row);
      });
    }

    els.accountExportPage.textContent = visibleEntries.length
      ? `${accountExportPageIndex + 1} / ${pageCount}`
      : "";
    els.accountExportPrev.disabled = accountExportPageIndex <= 0;
    els.accountExportNext.disabled = accountExportPageIndex >= pageCount - 1;
    els.accountExportSelectFilter.disabled = visibleEntries.length === 0;
    els.accountExportClearSelection.disabled = selectedAccountExportKeys.size === 0;
    updateAccountExportSelectionCount(visibleEntries.length);
  }

  async function loadAccountExport() {
    const api = window.UmdAccountExport;
    if (!api) {
      els.accountExportStatus.textContent = "Arxiv parseri yüklənmədi. Səhifəni yeniləyib yenidən cəhd edin.";
      return;
    }
    els.accountExportLoad.disabled = true;
    els.accountExportStatus.textContent = "Arxiv faylları yalnız brauzerdə oxunur…";
    try {
      accountExportEntries = await api.parseFiles(
        els.accountExportFiles.files,
        els.accountExportPlatform.value
      );
      selectedAccountExportKeys.clear();
      accountExportPageIndex = 0;
      els.accountExportStatus.textContent =
        `${accountExportEntries.length.toLocaleString("az-AZ")} hesab qeydi tapıldı.`;
      renderAccountExportEntries();
    } catch (err) {
      accountExportEntries = [];
      selectedAccountExportKeys.clear();
      accountExportPageIndex = 0;
      els.accountExportStatus.textContent = err.message || "Arxiv JSON-ları oxunmadı.";
      renderAccountExportEntries();
    } finally {
      els.accountExportLoad.disabled = false;
    }
  }

  function downloadAccountExport(format) {
    const api = window.UmdAccountExport;
    const selectedEntries = accountExportEntries.filter((entry) => selectedAccountExportKeys.has(entry.key));
    if (!api || !selectedEntries.length) return;
    const isCsv = format === "csv";
    const contents = isCsv ? api.toCsv(selectedEntries) : api.toJson(selectedEntries);
    const mimeType = isCsv ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
    const blob = new Blob([contents], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `ultra-media-downloader-${els.accountExportPlatform.value}-selected.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  async function downloadSelectedAccountProfiles() {
    const api = window.UmdAccountExport;
    const selectedEntries = accountExportEntries.filter((entry) => selectedAccountExportKeys.has(entry.key));
    if (!api || !selectedEntries.length) return;

    let targets;
    try {
      targets = api.buildProfileTargets(selectedEntries, els.accountExportSection.value);
    } catch (err) {
      els.accountExportStatus.textContent = err.message || "Seçilən profillər hazırlandı.";
      toast(err.message || "Profil siyahısı hazırlana bilmədi.", "err");
      return;
    }

    const opts = getOptions();
    els.accountExportDownload.disabled = true;
    els.accountExportStatus.textContent = `${targets.length} profil yoxlanır və siyahısı hazırlanır…`;

    const mediaItems = [];
    const errors = [];
    for (let i = 0; i < targets.length; i += 2) {
      const batch = targets.slice(i, i + 2);
      await Promise.all(batch.map(async (target) => {
        try {
          const data = await api("/api/profile/list", {
            method: "POST",
            body: JSON.stringify({
              url: target.url,
              section: target.section,
              limit: 50,
              cursor: 1,
              cookiesFile: opts.cookiesFile,
              cookiesFromBrowser: opts.cookiesFromBrowser,
            }),
          });
          for (const item of Array.isArray(data.entries) ? data.entries : []) {
            mediaItems.push(item);
          }
        } catch (err) {
          errors.push(`@${target.username}: ${err.message || "Profil siyahısı alınmadı."}`);
        }
      }));
    }

    if (!mediaItems.length) {
      els.accountExportStatus.textContent = errors.length
        ? errors.join(" ")
        : "Seçilən profillərdə yüklənəcək media tapılmadı.";
      els.accountExportDownload.disabled = false;
      toast("Yüklənəcək media tapılmadı.", "err");
      return;
    }

    const uniqueItems = new Map();
    for (const item of mediaItems) {
      if (!item || typeof item.url !== "string") continue;
      uniqueItems.set(item.url, item);
    }

    try {
      await api("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          platform: els.accountExportPlatform.value,
          zip: false,
          items: Array.from(uniqueItems.values()),
          options: opts,
        }),
      });
      els.accountExportStatus.textContent =
        `${uniqueItems.size} media seçilib və yükləmə növbəsinə əlavə edildi.${errors.length ? ` ${errors.length} profilə baxıla bilmədi.` : ""}`;
      toast(`${uniqueItems.size} media növbəyə əlavə edildi.`, "ok");
    } catch (err) {
      els.accountExportStatus.textContent = err.message || "Seçilən media yükləməyə əlavə edilmədi.";
      toast(err.message || "Yükləmə əlavə edilmədi.", "err");
    } finally {
      els.accountExportDownload.disabled = false;
    }
  }

  function syncFormatUi(fmt) {
    els.formatSelect.value = fmt;
    for (const btn of els.segBtns) {
      const active = btn.dataset.format === fmt;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    const isVideo = fmt === "mp4";
    const isMp3 = fmt === "mp3";
    els.qualityField.style.opacity = isVideo ? "1" : "0.48";
    els.qualitySelect.disabled = !isVideo;
    if (els.bitrateField) {
      els.bitrateField.hidden = !isMp3;
    }
  }

  function detectClientPlatform(raw) {
    try {
      const u = new URL(raw);
      const host = u.hostname.toLowerCase();
      if (YT_HOSTS.has(host)) {
        const isPl = u.searchParams.has("list") || u.pathname.includes("/playlist");
        return { ok: true, platform: "youtube", label: isPl ? "YouTube · Playlist" : "YouTube · Video", isProfile: false };
      }
      if (TT_HOSTS.has(host)) {
        if (u.protocol !== "https:") return { ok: false, error: "TikTok üçün yalnız https:// linki dəstəklənir." };
        const p = u.pathname;
        if (/\/avatar\/?$/i.test(p)) return { ok: true, platform: "tiktok", label: "TikTok · DP", isProfile: true };
        if (/\/reposts\/?$/i.test(p)) return { ok: true, platform: "tiktok", label: "TikTok · Repostlar", isProfile: true };
        if (/\/photo\/\d+/i.test(p)) return { ok: true, platform: "tiktok", label: "TikTok · Karusel", isProfile: false };
        if (/\/video\/\d+/i.test(p) || host.startsWith("vm.") || host.startsWith("vt.")) {
          return { ok: true, platform: "tiktok", label: "TikTok · Video", isProfile: false };
        }
        return { ok: true, platform: "tiktok", label: "TikTok · Profil", isProfile: true };
      }
      if (IG_HOSTS.has(host)) {
        if (u.protocol !== "https:") return { ok: false, error: "Instagram üçün yalnız https:// linki dəstəklənir." };
        const p = u.pathname;
        if (/^\/(reel|reels)\//i.test(p)) return { ok: true, platform: "instagram", label: "Instagram · Reel", isProfile: false };
        if (/^\/p\//i.test(p)) return { ok: true, platform: "instagram", label: "Instagram · Post", isProfile: false };
        if (/\/highlights\/?$/i.test(p)) return { ok: true, platform: "instagram", label: "Instagram · Highlights", isProfile: true };
        if (/\/reposts\/?$/i.test(p)) return { ok: true, platform: "instagram", label: "Instagram · Repostlar", isProfile: true };
        if (/\/avatar\/?$/i.test(p)) return { ok: true, platform: "instagram", label: "Instagram · DP", isProfile: true };
        return { ok: true, platform: "instagram", label: "Instagram · Profil", isProfile: true };
      }
      return { ok: false, error: "Yalnız YouTube, TikTok və Instagram linkləri dəstəklənir." };
    } catch {
      return { ok: false, error: "Tam URL daxil edin (https://...)." };
    }
  }

  function updateUrlHint() {
    const raw = els.urlInput.value.trim();
    els.clearUrlBtn.hidden = raw.length === 0;
    if (!raw) {
      els.urlHint.textContent = "";
      els.urlHint.className = "url-hint";
      els.platformBadge.hidden = true;
      currentPlatform = "";
      return;
    }
    const det = detectClientPlatform(raw);
    if (!det.ok) {
      els.urlHint.textContent = det.error;
      els.urlHint.className = "url-hint is-err";
      els.platformBadge.hidden = true;
      currentPlatform = "";
      return;
    }
    currentPlatform = det.platform;
    els.platformBadge.textContent = det.label;
    els.platformBadge.hidden = false;
    els.urlHint.textContent = `${det.label} aşkarlandı.`;
    els.urlHint.className = "url-hint is-ok";
    if (det.isProfile && activeTab === "video") {
      switchTab("profile");
    }
  }

  function getOptions(extra = {}) {
    return {
      format: els.formatSelect.value,
      quality: els.qualitySelect.value,
      audioBitrate: els.bitrateSelect ? els.bitrateSelect.value : "192",
      concurrency: Number.parseInt(els.concSelect.value, 10) || 2,
      outputDir: els.destInput ? els.destInput.value.trim() : "",
      numberPrefix: els.numberPrefixChk ? els.numberPrefixChk.checked : true,
      cookiesBrowser: cookiesEnabled && els.cookieBrowser ? els.cookieBrowser.value : "",
      cookiesFromBrowser: cookiesEnabled && els.cookieBrowser ? els.cookieBrowser.value : "",
      cookiesFile: cookiesEnabled && els.cookieFile ? els.cookieFile.value.trim() : "",
      cutStart: els.cutStart ? els.cutStart.value.trim() : "",
      cutEnd: els.cutEnd ? els.cutEnd.value.trim() : "",
      subtitlesEnabled: Boolean(els.chkSubtitles && els.chkSubtitles.checked),
      subtitleLanguage: els.subtitleLanguage ? els.subtitleLanguage.value : "all",
      subtitleMode: els.subtitleMode ? els.subtitleMode.value : "srt",
      ...extra,
    };
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Server xətası (${res.status})`);
    }
    return data;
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

  async function checkHealth() {
    try {
      const h = await api("/api/health");
      setPill(els.pillYtdlp, h.tools.ytdlp.ok ? `yt-dlp ${h.tools.ytdlp.version}` : "yt-dlp yoxdur", h.tools.ytdlp.ok ? "ok" : "err");
      if (els.pillGallerydl) {
        setPill(
          els.pillGallerydl,
          h.tools.gallerydl && h.tools.gallerydl.ok ? `gallery-dl ${h.tools.gallerydl.version}` : "gallery-dl yoxdur",
          h.tools.gallerydl && h.tools.gallerydl.ok ? "ok" : "err"
        );
      }
      setPill(els.pillFfmpeg, h.tools.ffmpeg.ok ? "ffmpeg hazır" : "ffmpeg yoxdur", h.tools.ffmpeg.ok ? "ok" : "err");
      if (els.pillLibwebp) {
        setPill(
          els.pillLibwebp,
          h.tools.libwebp && h.tools.libwebp.ok ? "libwebp hazır" : "libwebp yoxdur",
          h.tools.libwebp && h.tools.libwebp.ok ? "ok" : "err"
        );
      }
      cookiesEnabled = h.cookiesEnabled !== false;
      if (!cookiesEnabled && els.cookieBox) {
        els.cookieBox.hidden = true;
      }
    } catch {
      setPill(els.pillYtdlp, "Server əlçatmazdır", "err");
    }
  }

  async function pickDestFolder() {
    els.destPickBtn.disabled = true;
    els.destPickBtn.textContent = "Açılır…";
    try {
      const res = await api("/api/pick-folder", { method: "POST", body: "{}" });
      if (!res.cancelled && res.downloadRoot) {
        els.destInput.value = res.downloadRoot;
        toast("Hədəf qovluq seçildi.", "ok");
      }
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.destPickBtn.disabled = false;
      els.destPickBtn.textContent = "Qovluq seç…";
    }
  }

  async function saveDestFolder() {
    try {
      const res = await api("/api/config", {
        method: "POST",
        body: JSON.stringify({ downloadRoot: els.destInput.value.trim() }),
      });
      els.destInput.value = res.downloadRoot;
      toast("Hədəf qovluq saxlanıldı.", "ok");
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function openDestFolder() {
    try {
      await api("/api/open-folder", {
        method: "POST",
        body: JSON.stringify({ dir: els.destInput.value.trim() }),
      });
    } catch (err) {
      toast(err.message, "err");
    }
  }

  function renderProfileCard(profile) {
    if (!profile) {
      els.profileCard.hidden = true;
      return;
    }
    els.profileCard.hidden = false;
    els.profileName.textContent = `${profile.nickname || profile.username} (@${profile.username})`;
    if (profile.isPrivate === false) {
      els.profileStatus.textContent = "Açıq hesab";
      els.profileStatus.className = "status-pill is-public";
    } else if (profile.isPrivate === true) {
      els.profileStatus.textContent = "Gizli hesab";
      els.profileStatus.className = "status-pill is-private";
    } else {
      els.profileStatus.textContent = "Status naməlum";
      els.profileStatus.className = "status-pill";
    }
    if (profile.avatar) {
      els.profileAvatar.src = profile.avatar;
      els.profileAvatar.onerror = () => {
        els.profileAvatar.removeAttribute("src");
      };
    } else {
      els.profileAvatar.removeAttribute("src");
    }
  }

  function createThumbElement(src, altText) {
    const wrap = document.createElement("div");
    wrap.className = "pl-thumb-wrap";
    if (!src) {
      const ph = document.createElement("div");
      ph.className = "thumb-placeholder";
      ph.textContent = "Media";
      wrap.appendChild(ph);
      return wrap;
    }
    const img = document.createElement("img");
    img.className = "pl-thumb";
    img.loading = "lazy";
    img.alt = altText || "";
    img.src = src;
    img.onerror = () => {
      wrap.textContent = "";
      const ph = document.createElement("div");
      ph.className = "thumb-placeholder";
      ph.textContent = "Önizləmə yoxdur";
      wrap.appendChild(ph);
    };
    wrap.appendChild(img);
    return wrap;
  }

  function updateSelectedCounts() {
    const count = selectedIds.size;
    els.btnDownloadSelected.textContent = `Seçilənləri yüklə (${count})`;
    els.btnDownloadSelected.disabled = count === 0;
    if (els.btnDownloadZip) {
      els.btnDownloadZip.textContent = `ZIP kimi yüklə (${count})`;
      els.btnDownloadZip.disabled = count === 0;
    }
  }

  function renderPlaylist() {
    const query = (els.playlistSearch.value || "").trim().toLowerCase();
    els.playlistList.textContent = "";

    const filtered = playlistEntries.filter((e) => {
      if (!query) return true;
      return (
        String(e.title || "").toLowerCase().includes(query) ||
        String(e.channel || "").toLowerCase().includes(query)
      );
    });

    for (const entry of filtered) {
      const card = document.createElement("label");
      card.className = "pl-card" + (selectedIds.has(entry.id) ? " is-selected" : "");

      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.className = "pl-chk";
      chk.checked = selectedIds.has(entry.id);
      chk.addEventListener("change", () => {
        if (chk.checked) selectedIds.add(entry.id);
        else selectedIds.delete(entry.id);
        card.classList.toggle("is-selected", chk.checked);
        updateSelectedCounts();
      });

      const thumb = createThumbElement(entry.thumbnail, entry.title);
      const info = document.createElement("div");
      info.className = "pl-info";

      const title = document.createElement("div");
      title.className = "pl-title";
      title.textContent = `${entry.index}. ${entry.title}`;

      const meta = document.createElement("div");
      meta.className = "pl-meta";
      const parts = [entry.channel, entry.duration, entry.watermarkWarning ? "Watermark ola bilər" : ""].filter(Boolean);
      meta.textContent = parts.join(" · ");

      info.appendChild(title);
      info.appendChild(meta);
      card.appendChild(chk);
      card.appendChild(thumb);
      card.appendChild(info);
      els.playlistList.appendChild(card);
    }

    updateSelectedCounts();
  }

  async function fetchList(append = false) {
    const url = els.urlInput.value.trim();
    const det = detectClientPlatform(url);
    if (!det.ok) {
      toast(det.error, "err");
      return;
    }

    els.fetchBtn.disabled = true;
    els.fetchBtn.classList.add("is-loading");
    try {
      const opts = getOptions();
      const limitVal = els.profileLimit ? els.profileLimit.value : "50";
      const limit = limitVal === "all" ? undefined : Number.parseInt(limitVal, 10);

      let data;
      if (activeTab === "profile") {
        data = await api("/api/profile/list", {
          method: "POST",
          body: JSON.stringify({
            url,
            section: activeSection,
            limit,
            cursor: append ? nextCursor : 1,
            cookiesFile: opts.cookiesFile,
            cookiesFromBrowser: opts.cookiesFromBrowser,
          }),
        });
      } else {
        data = await api("/api/info", {
          method: "POST",
          body: JSON.stringify({
            url,
            cookiesFile: opts.cookiesFile,
            cookiesFromBrowser: opts.cookiesFromBrowser,
          }),
        });
      }

      currentPlatform = data.platform || det.platform;
      currentProfile = data.profile || null;
      nextCursor = data.nextCursor || null;
      els.btnLoadMore.hidden = !data.hasMore;

      if (!append) {
        playlistEntries = Array.isArray(data.entries) ? data.entries : [];
        selectedIds = new Set(playlistEntries.map((e) => e.id));
      } else {
        const existingIds = new Set(playlistEntries.map((e) => e.id));
        for (const e of data.entries || []) {
          if (!existingIds.has(e.id)) {
            playlistEntries.push(e);
            selectedIds.add(e.id);
          }
        }
      }

      playlistTitle = data.title || "Media";
      els.playlistTitle.textContent = playlistTitle;
      els.playlistMeta.textContent = `${playlistEntries.length} element tapıldı`;
      renderProfileCard(currentProfile);
      els.playlistSection.hidden = false;
      renderPlaylist();
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.fetchBtn.disabled = false;
      els.fetchBtn.classList.remove("is-loading");
    }
  }

  async function enqueueItems(items, asZip = false) {
    if (!items.length) {
      toast("Ən azı bir element seçin.", "err");
      return;
    }
    try {
      const opts = getOptions({
        playlistTitle,
        platform: currentPlatform || "media",
        username: currentProfile ? currentProfile.username : "",
        section: activeTab === "profile" ? activeSection : "media",
        zip: asZip,
      });
      await api("/api/jobs", {
        method: "POST",
        body: JSON.stringify({ items, options: opts, platform: opts.platform, zip: asZip }),
      });
      toast(asZip ? `${items.length} element ZIP növbəsinə əlavə edildi.` : `${items.length} element növbəyə əlavə edildi.`, "ok");
    } catch (err) {
      toast(err.message, "err");
    }
  }

  async function handleQuickDownload() {
    const url = els.urlInput.value.trim();
    const det = detectClientPlatform(url);
    if (!det.ok) {
      toast(det.error, "err");
      return;
    }
    await enqueueItems([{ url, title: det.label }], false);
  }

  function renderBatches() {
    const batches = Array.from(batchesMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    els.batchesSection.hidden = batches.length === 0;
    els.batchList.textContent = "";

    for (const b of batches) {
      const row = document.createElement("div");
      row.className = "job-card";

      const head = document.createElement("div");
      head.className = "job-head";

      const title = document.createElement("strong");
      title.textContent = b.zipName;

      const status = document.createElement("span");
      status.className = "job-status";
      status.textContent = b.summary || (b.status === "zipping" ? "ZIP hazırlanır…" : "Yüklənir…");

      head.appendChild(title);
      head.appendChild(status);
      row.appendChild(head);

      const actions = document.createElement("div");
      actions.className = "job-actions";
      if (b.status === "completed") {
        const dl = document.createElement("a");
        dl.className = "btn btn-primary btn-sm";
        dl.href = `/api/batches/${b.id}/file`;
        dl.textContent = "ZIP endir";
        actions.appendChild(dl);
      }
      if (b.errorCount > 0) {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "btn btn-secondary btn-sm";
        retryBtn.textContent = `Xətaları təkrar cəhd et (${b.errorCount})`;
        retryBtn.addEventListener("click", async () => {
          try {
            await api(`/api/batches/${b.id}/retry`, { method: "POST", body: "{}" });
            toast("Uğursuz elementlər yenidən növbəyə qoyuldu.", "ok");
          } catch (err) {
            toast(err.message, "err");
          }
        });
        actions.appendChild(retryBtn);
      }
      if (actions.children.length) row.appendChild(actions);
      els.batchList.appendChild(row);
    }
  }

  function renderQueue() {
    const jobs = Array.from(jobsMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    const total = jobs.length;
    const completed = jobs.filter((j) => j.status === "completed").length;
    const failed = jobs.filter((j) => j.status === "error").length;
    const active = jobs.filter((j) => j.status === "downloading" || j.status === "paused" || j.status === "queued").length;

    els.statTotal.textContent = String(total);
    els.statActive.textContent = String(active);
    els.statCompleted.textContent = String(completed);
    els.statFailed.textContent = String(failed);
    els.cntAll.textContent = String(total);
    els.cntActive.textContent = String(active);
    els.cntCompleted.textContent = String(completed);
    els.cntError.textContent = String(failed);

    const avg = total
      ? Math.round(jobs.reduce((s, j) => s + (j.status === "completed" ? 100 : j.percent || 0), 0) / total)
      : 0;
    els.globalFill.style.width = `${avg}%`;
    els.globalText.textContent = total ? `Ümumi irəliləyiş: ${avg}% (${completed}/${total} hazır)` : "Hələ aktiv yükləmə yoxdur.";

    const visible = jobs.filter((j) => {
      if (activeFilter === "active") return j.status === "downloading" || j.status === "paused" || j.status === "queued";
      if (activeFilter === "completed") return j.status === "completed";
      if (activeFilter === "error") return j.status === "error";
      return true;
    });

    els.queueList.textContent = "";
    for (const job of visible) {
      const card = document.createElement("div");
      card.className = `job-card status-${job.status}`;

      const head = document.createElement("div");
      head.className = "job-head";

      const title = document.createElement("div");
      title.className = "job-title";
      title.textContent = `[${(job.platform || "yt").toUpperCase()}] ${job.title}`;

      const badge = document.createElement("span");
      badge.className = "job-status";
      badge.textContent = STATUS_LABELS[job.status] || job.status;

      head.appendChild(title);
      head.appendChild(badge);
      card.appendChild(head);

      const bar = document.createElement("div");
      bar.className = "progress-track";
      const fill = document.createElement("div");
      fill.className = "progress-fill";
      fill.style.width = `${job.status === "completed" ? 100 : job.percent || 0}%`;
      bar.appendChild(fill);
      card.appendChild(bar);

      const meta = document.createElement("div");
      meta.className = "job-meta";
      const metaParts = [
        `${job.status === "completed" ? 100 : Math.round(job.percent || 0)}%`,
        job.size,
        job.speed,
        job.eta ? `ETA ${job.eta}` : "",
        job.fileSize ? formatBytes(job.fileSize) : "",
        job.error,
        job.historyWarning,
      ].filter(Boolean);
      meta.textContent = metaParts.join(" · ");
      card.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "job-actions";
      if (job.status === "downloading") {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-secondary btn-sm";
        b.textContent = "Pauza";
        b.onclick = () => api(`/api/jobs/${job.id}/pause`, { method: "POST", body: "{}" }).catch((e) => toast(e.message, "err"));
        actions.appendChild(b);
      }
      if (job.status === "paused") {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-secondary btn-sm";
        b.textContent = "Davam et";
        b.onclick = () => api(`/api/jobs/${job.id}/resume`, { method: "POST", body: "{}" }).catch((e) => toast(e.message, "err"));
        actions.appendChild(b);
      }
      if (job.status === "error" || job.status === "cancelled") {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-secondary btn-sm";
        b.textContent = "Təkrar cəhd";
        b.onclick = () => api(`/api/jobs/${job.id}/retry`, { method: "POST", body: "{}" }).catch((e) => toast(e.message, "err"));
        actions.appendChild(b);
      }
      if (job.status === "completed" && job.fileName) {
        const a = document.createElement("a");
        a.className = "btn btn-primary btn-sm";
        a.href = `/api/jobs/${job.id}/file`;
        a.textContent = "Faylı endir";
        actions.appendChild(a);
      }
      if (job.status === "downloading" || job.status === "queued" || job.status === "paused") {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-ghost btn-sm";
        b.textContent = "Ləğv et";
        b.onclick = () => api(`/api/jobs/${job.id}/cancel`, { method: "POST", body: "{}" }).catch((e) => toast(e.message, "err"));
        actions.appendChild(b);
      }
      card.appendChild(actions);
      els.queueList.appendChild(card);
    }
  }

  function applySnapshot(snap) {
    if (!snap) return;
    jobsMap.clear();
    for (const j of snap.jobs || []) jobsMap.set(j.id, j);
    batchesMap.clear();
    for (const b of snap.batches || []) batchesMap.set(b.id, b);
    renderQueue();
    renderBatches();
  }

  function connectSse() {
    const es = new EventSource("/api/events");
    es.onopen = () => {
      setPill(els.pillSse, "canlı", "ok");
      if (els.mobileSseDot) els.mobileSseDot.classList.add("is-ok");
    };
    es.onerror = () => {
      setPill(els.pillSse, "kəsildi", "err");
      if (els.mobileSseDot) els.mobileSseDot.classList.remove("is-ok");
    };
    es.addEventListener("snapshot", (ev) => applySnapshot(JSON.parse(ev.data)));
    es.addEventListener("job", (ev) => {
      const job = JSON.parse(ev.data);
      jobsMap.set(job.id, job);
      renderQueue();
    });
    es.addEventListener("batch", (ev) => {
      const b = JSON.parse(ev.data);
      batchesMap.set(b.id, b);
      renderBatches();
    });
    es.addEventListener("queue_paused", (ev) => {
      const d = JSON.parse(ev.data);
      toast(d.reason || "Növbə dayandırıldı.", "err");
    });
    es.addEventListener("history_error", (ev) => {
      const d = JSON.parse(ev.data);
      toast(d.message || "Yükləmə tarixçəsinə yazılmadı.", "err");
    });
  }

  async function handleConvert(e) {
    e.preventDefault();
    const file = els.convFile.files && els.convFile.files[0];
    if (!file) {
      toast("Fayl seçin.", "err");
      return;
    }
    els.btnConvert.disabled = true;
    els.btnConvert.textContent = "Çevrilir…";
    els.convResult.hidden = true;
    try {
      const fd = new FormData();
      fd.append("bitrate", els.convBitrate.value);
      fd.append("title", els.convTitle.value.trim());
      fd.append("artist", els.convArtist.value.trim());
      fd.append("file", file);

      const res = await fetch("/api/convert", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Çevirmə xətası");

      els.convResult.textContent = "";
      const txt = document.createElement("span");
      txt.textContent = `Hazırdır: ${data.fileName} (${formatBytes(data.fileSize)})`;
      const link = document.createElement("a");
      link.className = "btn btn-primary btn-sm";
      link.href = data.downloadUrl;
      link.textContent = "MP3 endir";
      els.convResult.appendChild(txt);
      els.convResult.appendChild(link);
      els.convResult.hidden = false;
      toast("MP3 hazırdır!", "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.btnConvert.disabled = false;
      els.btnConvert.textContent = "MP3-ə çevir";
    }
  }

  async function loadSubtitleLanguages() {
    const url = els.urlInput.value.trim();
    const det = detectClientPlatform(url);
    if (!det.ok) {
      toast(det.error, "err");
      return;
    }
    els.btnSubtitles.disabled = true;
    try {
      const opts = getOptions();
      const data = await api("/api/subtitles", {
        method: "POST",
        body: JSON.stringify({
          url,
          cookiesFile: opts.cookiesFile,
          cookiesFromBrowser: opts.cookiesFromBrowser,
        }),
      });
      els.subtitleLanguage.textContent = "";
      const addGroup = (label, entries) => {
        if (!entries.length) return;
        const group = document.createElement("optgroup");
        group.label = label;
        for (const language of entries) {
          const option = document.createElement("option");
          option.value = language.code;
          option.textContent = `${language.code} — ${language.name}`;
          group.appendChild(option);
        }
        els.subtitleLanguage.appendChild(group);
      };
      addGroup("Əl ilə əlavə olunmuş", data.subtitles || []);
      addGroup("Avtomatik yaradılmış", data.automaticSubtitles || []);
      if (!els.subtitleLanguage.options.length) {
        const option = document.createElement("option");
        option.value = "all";
        option.textContent = "Subtitr tapılmadı — video yenə endirilə bilər";
        els.subtitleLanguage.appendChild(option);
        toast("Bu media üçün subtitr tapılmadı; video yüklənə bilər.", "info");
      } else {
        const option = document.createElement("option");
        option.value = "all";
        option.textContent = "Bütün dillər";
        els.subtitleLanguage.insertBefore(option, els.subtitleLanguage.firstChild);
        toast("Subtitr dilləri yükləndi.", "ok");
      }
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.btnSubtitles.disabled = false;
    }
  }

  async function handleLocalCut(e) {
    e.preventDefault();
    const file = els.localCutFile.files && els.localCutFile.files[0];
    if (!file) {
      toast("Kəsiləcək lokal media faylını seçin.", "err");
      return;
    }
    els.btnLocalCut.disabled = true;
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("format", els.localCutFormat.value);
      fd.append("cutStart", els.localCutStart.value.trim());
      fd.append("cutEnd", els.localCutEnd.value.trim());
      const res = await fetch("/api/cut", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lokal media kəsilmədi.");
      els.localCutResult.textContent = "";
      const info = document.createElement("span");
      info.textContent = `${data.fileName} — ${formatBytes(data.fileSize)}`;
      const link = document.createElement("a");
      link.className = "btn btn-primary btn-sm";
      link.href = data.downloadUrl;
      link.textContent = "Kəsilmiş faylı endir";
      els.localCutResult.appendChild(info);
      els.localCutResult.appendChild(link);
      els.localCutResult.hidden = false;
      toast("Lokal fayl kəsildi.", "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.btnLocalCut.disabled = false;
    }
  }

  async function handleWhatsAppStatus(e) {
    e.preventDefault();
    const file = els.waStatusFile.files && els.waStatusFile.files[0];
    if (!file) {
      toast("WhatsApp status üçün video faylı seçin.", "err");
      return;
    }
    const seconds = Number.parseInt(els.waStatusSeconds.value, 10);
    if (!Number.isFinite(seconds) || seconds < 5 || seconds > 90) {
      toast("Hissə müddəti 5–90 saniyə arasında olmalıdır.", "err");
      return;
    }

    els.btnWaStatus.disabled = true;
    els.btnWaStatus.textContent = "WhatsApp status hazırlanır…";
    els.waStatusProgress.hidden = false;
    els.waStatusProgress.textContent = "Video yoxlanılır və hissələr sıxılır…";
    els.waStatusResult.hidden = true;
    els.waStatusResult.textContent = "";
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("fitMode", els.waStatusFit.value);
      fd.append("maxSeconds", String(seconds));
      fd.append("cutStart", els.waStatusStart.value.trim());
      fd.append("cutEnd", els.waStatusEnd.value.trim());
      const res = await fetch("/api/whatsapp/status", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "WhatsApp status hazırlanmadı.");

      els.waStatusProgress.hidden = true;
      for (const part of data.parts) {
        const card = document.createElement("div");
        card.className = "conv-result";

        const video = document.createElement("video");
        video.controls = true;
        video.preload = "metadata";
        video.src = part.downloadUrl;
        video.style.width = "min(240px, 100%)";

        const info = document.createElement("span");
        info.textContent = `${part.name} — ${formatBytes(part.fileSize)} · ${part.duration.toFixed(1)} s`;

        const link = document.createElement("a");
        link.className = "btn btn-primary btn-sm";
        link.href = part.downloadUrl;
        link.textContent = "MP4 endir";

        card.appendChild(video);
        card.appendChild(info);
        card.appendChild(link);
        els.waStatusResult.appendChild(card);
      }
      els.waStatusResult.hidden = false;
      toast(`${data.parts.length} status hissəsi hazırdır!`, "ok");
    } catch (err) {
      els.waStatusProgress.hidden = true;
      toast(err.message, "err");
    } finally {
      els.btnWaStatus.disabled = false;
      els.btnWaStatus.textContent = "Status hissələrini hazırla";
    }
  }

  async function handleWhatsAppSticker(e) {
    e.preventDefault();
    const file = els.waStickerFile.files && els.waStickerFile.files[0];
    if (!file) {
      toast("Sticker üçün şəkil və ya qısa video seçin.", "err");
      return;
    }
    els.btnWaSticker.disabled = true;
    els.waStickerPreview.hidden = true;
    els.waStickerPreview.textContent = "Sticker hazırlanır…";
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", els.waStickerKind.value);
      const res = await fetch("/api/whatsapp/sticker", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sticker hazırlanmadı.");
      els.waStickerPreview.textContent = "";
      const media = document.createElement(data.animated ? "img" : "img");
      media.src = data.downloadUrl;
      media.alt = data.animated ? "Animasiyalı sticker önizləməsi" : "Statik sticker önizləməsi";
      media.style.width = "min(256px, 100%)";
      media.style.height = "256px";
      media.style.objectFit = "contain";
      const info = document.createElement("span");
      info.textContent = `${data.fileName} — ${formatBytes(data.fileSize)}${data.fps ? ` · ${data.fps} FPS` : ""}`;
      const link = document.createElement("a");
      link.className = "btn btn-primary btn-sm";
      link.href = data.downloadUrl;
      link.textContent = "WebP endir";
      els.waStickerPreview.appendChild(media);
      els.waStickerPreview.appendChild(info);
      els.waStickerPreview.appendChild(link);
      els.waStickerPreview.hidden = false;
      toast("Sticker hazırdır!", "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.btnWaSticker.disabled = false;
    }
  }

  async function handleWhatsAppVoice(e) {
    e.preventDefault();
    const file = els.waVoiceFile.files && els.waVoiceFile.files[0];
    if (!file) {
      toast("Səsli mesaj üçün audio və ya səsli video seçin.", "err");
      return;
    }
    els.btnWaVoice.disabled = true;
    els.waVoiceResult.hidden = true;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/whatsapp/voice", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Səsli mesaj hazırlanmadı.");
      els.waVoiceResult.textContent = "";
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.src = data.downloadUrl;
      const info = document.createElement("span");
      info.textContent = `${data.fileName} — ${formatBytes(data.fileSize)}`;
      const link = document.createElement("a");
      link.className = "btn btn-primary btn-sm";
      link.href = data.downloadUrl;
      link.textContent = "OGG endir";
      els.waVoiceResult.appendChild(audio);
      els.waVoiceResult.appendChild(info);
      els.waVoiceResult.appendChild(link);
      els.waVoiceResult.hidden = false;
      toast("Səsli mesaj hazırdır!", "ok");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      els.btnWaVoice.disabled = false;
    }
  }

  // Event bindings
  const prefs = loadPrefs();
  applyTheme(prefs.theme || "dark");
  if (prefs.format) syncFormatUi(prefs.format);
  if (prefs.quality) els.qualitySelect.value = prefs.quality;
  if (prefs.bitrate && els.bitrateSelect) els.bitrateSelect.value = prefs.bitrate;
  if (prefs.concurrency) els.concSelect.value = prefs.concurrency;

  els.themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
    savePrefs();
  });

  for (const tab of els.modeTabs) {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  }
  if (els.btnHistoryRefresh) els.btnHistoryRefresh.addEventListener("click", loadHistory);
  if (els.historySearch) {
    els.historySearch.addEventListener("input", () => {
      clearTimeout(historySearchTimer);
      historySearchTimer = setTimeout(loadHistory, 250);
    });
  }
  if (els.historyPlatform) els.historyPlatform.addEventListener("change", loadHistory);
  if (els.btnHistoryClear) {
    els.btnHistoryClear.addEventListener("click", async () => {
      if (!window.confirm("Tarixçə silinsin? Media faylları silinməyəcək.")) return;
      try {
        await api("/api/history/clear", { method: "POST", body: "{}" });
        await loadHistory();
        toast("Tarixçə təmizləndi. Media faylları saxlanıldı.", "ok");
      } catch (err) {
        toast(err.message, "err");
      }
    });
  }
  if (els.accountExportLoad) els.accountExportLoad.addEventListener("click", loadAccountExport);
  if (els.accountExportSearch) {
    els.accountExportSearch.addEventListener("input", () => {
      accountExportPageIndex = 0;
      renderAccountExportEntries();
    });
  }
  if (els.accountExportRelation) {
    els.accountExportRelation.addEventListener("change", () => {
      accountExportPageIndex = 0;
      renderAccountExportEntries();
    });
  }
  if (els.accountExportSelectFilter) {
    els.accountExportSelectFilter.addEventListener("click", () => {
      for (const entry of getVisibleAccountExportEntries()) selectedAccountExportKeys.add(entry.key);
      renderAccountExportEntries();
    });
  }
  if (els.accountExportClearSelection) {
    els.accountExportClearSelection.addEventListener("click", () => {
      selectedAccountExportKeys.clear();
      renderAccountExportEntries();
    });
  }
  if (els.accountExportCsv) els.accountExportCsv.addEventListener("click", () => downloadAccountExport("csv"));
  if (els.accountExportJson) els.accountExportJson.addEventListener("click", () => downloadAccountExport("json"));
  if (els.accountExportDownload) {
    els.accountExportDownload.addEventListener("click", downloadSelectedAccountProfiles);
  }
  if (els.accountExportPrev) {
    els.accountExportPrev.addEventListener("click", () => {
      accountExportPageIndex = Math.max(0, accountExportPageIndex - 1);
      renderAccountExportEntries();
    });
  }
  if (els.accountExportNext) {
    els.accountExportNext.addEventListener("click", () => {
      accountExportPageIndex += 1;
      renderAccountExportEntries();
    });
  }
  renderAccountExportEntries();

  for (const btn of els.sectionBtns) {
    btn.addEventListener("click", () => {
      activeSection = btn.dataset.section;
      for (const b of els.sectionBtns) b.classList.toggle("is-active", b === btn);
    });
  }

  for (const btn of els.segBtns) {
    btn.addEventListener("click", () => {
      syncFormatUi(btn.dataset.format);
      savePrefs();
    });
  }

  els.urlInput.addEventListener("input", updateUrlHint);
  els.clearUrlBtn.addEventListener("click", () => {
    els.urlInput.value = "";
    updateUrlHint();
    els.urlInput.focus();
  });
  els.pasteBtn.addEventListener("click", async () => {
    try {
      const txt = await navigator.clipboard.readText();
      els.urlInput.value = txt.trim();
      updateUrlHint();
    } catch {
      toast("Buferdən oxumaq mümkün olmadı.", "err");
    }
  });

  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    fetchList(false);
  });
  els.quickBtn.addEventListener("click", handleQuickDownload);
  if (els.btnLoadMore) {
    els.btnLoadMore.addEventListener("click", () => fetchList(true));
  }

  els.playlistSearch.addEventListener("input", renderPlaylist);
  els.btnSelAll.addEventListener("click", () => {
    selectedIds = new Set(playlistEntries.map((e) => e.id));
    renderPlaylist();
  });
  els.btnSelNone.addEventListener("click", () => {
    selectedIds.clear();
    renderPlaylist();
  });
  els.btnSelInvert.addEventListener("click", () => {
    const next = new Set();
    for (const e of playlistEntries) if (!selectedIds.has(e.id)) next.add(e.id);
    selectedIds = next;
    renderPlaylist();
  });

  els.btnDownloadSelected.addEventListener("click", () => {
    const chosen = playlistEntries.filter((e) => selectedIds.has(e.id));
    enqueueItems(chosen, false);
  });
  els.btnDownloadZip.addEventListener("click", () => {
    const chosen = playlistEntries.filter((e) => selectedIds.has(e.id));
    enqueueItems(chosen, true);
  });

  for (const ft of els.filterTabs) {
    ft.addEventListener("click", () => {
      activeFilter = ft.dataset.filter;
      for (const t of els.filterTabs) {
        t.classList.toggle("is-active", t === ft);
        t.setAttribute("aria-selected", String(t === ft));
      }
      renderQueue();
    });
  }

  els.btnClearFinished.addEventListener("click", () => {
    api("/api/jobs/clear", { method: "POST", body: "{}" }).catch((e) => toast(e.message, "err"));
  });

  els.destPickBtn.addEventListener("click", pickDestFolder);
  els.destSaveBtn.addEventListener("click", saveDestFolder);
  els.destOpenBtn.addEventListener("click", openDestFolder);
  for (const chip of els.destPresetBtns) {
    chip.addEventListener("click", () => {
      const p = configPresets[chip.dataset.preset];
      if (p) els.destInput.value = p;
    });
  }

  if (els.convertForm) {
    els.convertForm.addEventListener("submit", handleConvert);
  }
  if (els.localCutForm) {
    els.localCutForm.addEventListener("submit", handleLocalCut);
  }
  if (els.btnSubtitles) {
    els.btnSubtitles.addEventListener("click", loadSubtitleLanguages);
  }
  if (els.waStatusForm) {
    els.waStatusForm.addEventListener("submit", handleWhatsAppStatus);
  }
  if (els.waStickerForm) {
    els.waStickerForm.addEventListener("submit", handleWhatsAppSticker);
  }
  if (els.waVoiceForm) {
    els.waVoiceForm.addEventListener("submit", handleWhatsAppVoice);
  }

  loadConfig();
  checkHealth();
  connectSse();
})();
