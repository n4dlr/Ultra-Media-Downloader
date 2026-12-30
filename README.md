<div align="center">

# 🎬 YouTube to MP3 / MP4 & Playlist Installer

**YouTube videolarını və bütün playlistləri MP4, MP3 və ya WAV formatında — birbaşa hədəf qovluğa, ardıcıl nömrələnmiş şəkildə və maksimum paralel sürətlə yüklə.**

![Version](https://img.shields.io/badge/version-v4.0_Web_%2B_v3.0_Desktop-ef4444?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Dependencies](https://img.shields.io/badge/npm_dependencies-0-38bdf8?style=for-the-badge)
![Tests](https://img.shields.io/badge/tests-12%2F12_PASS-10b981?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.10%2B_Tkinter-3776ab?style=for-the-badge&logo=python&logoColor=white)

</div>

---

## ✨ Niyə bu layihə?

İki hazır versiya bir repoda — istəsən müasir **brauzer interfeysi (`v4.0 Web`)**, istəsən klassik **masaüstü proqram (`v3.0 Desktop`)** istifadə et:

| Xüsusiyyət | 🌐 v4.0 Web (`web/`) | 🖥️ v3.0 Desktop (`.py`) |
|---|---|---|
| **Texnologiya** | Node.js + HTML/CSS/JS | Python 3.10+ + Tkinter |
| **Xarici dependency** | **0 (`npm install` lazım deyil)** | Standart kitabxana |
| **Python tələbi** | **Xeyr** (standalone `yt-dlp` binary ilə) | Bəli |
| **Birbaşa hədəf qovluq** | `Qovluq seç…` (native dialog) + `Downloads / Desktop / Music / Videos` | Qovluq seçici |
| **Ardıcıl nömrələmə** | `01 -`, `02 -`, ... + ayrı playlist qovluğu | Var |
| **Paralel yükləmə** | **Dinamik `Maks (N)`** (playlist sayına qədər, maks. 200) | 1–10 |
| **Canlı proqres** | **SSE** + faiz, sürət, ETA, filtr tabları | Tkinter cədvəli |
| **Tema & Responsiv** | Tünd / Açıq, `320px–1920px` mobil-dostu | Tünd / Açıq |

---

## 🚀 Tez başlanğıc (1 dəqiqəyə işə sal)

### Linux / macOS

```bash
git clone https://github.com/n4dlr/Youtube-PlayList-Installer
cd Youtube-PlayList-Installer
chmod +x setup.sh start.sh

./setup.sh    # Node.js, yt-dlp, ffmpeg yoxlayır (köhnə/yoxdursa standalone yt-dlp endirir) & testləri işə salır
./start.sh    # Serveri başladıb brauzerdə http://127.0.0.1:3000 açır
```

> Brauzeri avtomatik açmamaq üçün: `NO_OPEN=1 ./start.sh`

### Windows

1. **`setup.bat`** faylını işə sal (`Node.js`, `yt-dlp`, `ffmpeg` yoxlayır və testləri işə salır).
2. **`start.bat`** ilə serveri başlat və brauzerdə `http://127.0.0.1:3000` aç.

### Əl ilə (yalnız Web)

```bash
cd web
npm start     # http://127.0.0.1:3000
```

---

## 🌟 v4.0 Web — Əsas imkanlar

- 🎯 **Birbaşa hədəf qovluq:** Standart olaraq `~/Downloads/YouTube Ultra` qovluğuna yükləyir. İstəsən **`Qovluq seç…`** düyməsi ilə sistem pəncərəsindən (`zenity` / `kdialog` / `osascript` / PowerShell) və ya **`Downloads / Desktop / Music / Videos`** presetləri ilə qovluğu seç, **`Qovluğu aç`** ilə birbaşa fayl menecerində aç.
- 🔢 **Playlist sırası ilə avtomatik nömrələmə:** Playlist videoları `<Hədəf qovluq>/<Playlist adı>/` alt qovluğuna yığılır və fayllar **`01 - Başlıq [id].mp4`**, **`02 - ...`** şəklində ardıcıl adlanır (100+ videoda `001 -`, `002 -`). İstəməsən işarəni söndürə bilərsən.
- ⚡ **Dinamik paralel yükləmə (`Maks (N)`):** Playlist açılanda paralel axın seçimi avtomatik playlistdəki (və ya seçilmiş) video sayına qədər genişlənir (təhlükəsizlik limiti: **`200`**).
- 🎚️ **Seqmentli format seçimi:** **MP4 Video** (`best` / `1080p` / `720p` / `480p` / `360p`), **MP3 Audio**, **WAV**.
- 🔎 **Ağıllı link sahəsi & önizləmə:** Clipboard yapışdırma, təmizləmə (`×`), canlı URL aşkarlaması (tək video / playlist / xətalı link), siyahıda axtarış, `Hamısını seç / Heç birini / Tərsinə çevir`.
- 📡 **Canlı SSE növbə:** Real vaxtda faiz, sürət, ETA, shimmer proqres zolağı, **Hamısı / Aktiv / Hazır / Xəta** filtr tabları, **Pauza / Davam et / Ləğv et / Yenidən cəhd et / Sil**.
- 💾 **Fayllar təhlükəsizdir:** Yüklənən fayllar hədəf qovluqda qalır və avtomatik silinmir (`Sil` / `Bitənləri təmizlə` yalnız UI siyahısını təmizləyir).

### Real sınaq nümunəsi

8 videolu real `Linux Eğitimi` playlisti (`yt-dlp 2026.12.12`, `8` paralel axın):

```text
/home/user/Downloads/YouTube Ultra/Linux Eğitimi/
├── 01 - İşletim Sistemi Nedir_ [nobGId6vsdM].mp4
├── 02 - What is Kali Linux and Virtualization_ [X9Y5hp29Qys].mp4
├── 03 - VirtualBox ve Kali Linux Kurulumu [J8mL8dJHn9o].mp4
├── 04 - Kali Linux Güncelleme (Update) [DANqtBxHims].mp4
├── 05 - Sıfırdan İleri Seviyeye Linux Öğreniyoruz _ Linux Ders-1 [ef2PCd-DXZY].mp4
├── 06 - Sıfırdan İleri Seviyeye Linux Öğreniyoruz _ Linux Ders-2 [3m57ueKQ8Cs].mp4
├── 07 - Learning Linux from Scratch to Advanced _ Linux Lesson-3 [W58RlyWnlX8].mp4
└── 08 - We Are Learning Linux From Scratch to Advanced _ Linux Lesson-4 [iV8DwNzvhwI].mp4
```

Nəticə: **`8/8` hazır (`100%`, `0` xəta)**.

---

## 📋 Tələblər

| Alət | v4.0 Web | v3.0 Desktop | Qeyd |
|---|---|---|---|
| **Node.js 18+** | Lazımdır | Xeyr | Daxili `node:http`, `node:test`, `node:child_process` |
| **`yt-dlp`** | Lazımdır | Avtomatik endirilir | Standalone binary (`web/bin/yt-dlp`) ilə Python tələb etmir |
| **`ffmpeg`** | Lazımdır | Lazımdır | `1080p+` video+səs birləşdirmə və `MP3`/`WAV` çevirmə |
| **Python 3.10+ / Tkinter** | Xeyr | Lazımdır | Yalnız `full_youtube_playlist_installer.py` üçün |

> **Niyə sırf JS kitabxanaları (`youtubei.js`, `@distube/ytdl-core`) əvəzinə `yt-dlp`?**
> YouTube şifrələmə/signature mexanizmini tez-tez dəyişir və JS kitabxanalarında `403 Forbidden` xətaları daha tez çıxır. `yt-dlp` ən tez yenilənən alətdir və standalone binary kimi Python olmadan da işləyir.

---

## 🔒 Təhlükəsizlik

- `spawn(ytBin, args, { shell: false })` — komanda inyeksiyasının qarşısı alınır, URL-dən əvvəl həmişə `--` ayrıcısı verilir.
- Yalnız **`youtube.com`**, **`youtu.be`**, **`music.youtube.com`** domenlərinə icazə verilir (SSRF qoruması); etibarsız linklər HTTP `400` qaytarır.
- Statik fayl xidmətində path traversal qoruması var.
- İnterfeys `createElement` / `textContent` istifadə edir (XSS riskini azaldır).
- Server standart olaraq yalnız **`127.0.0.1`** (lokal) ünvanında dinləyir.

---

## 🛠️ Problemlərin həlli

| Problem | Həll |
|---|---|
| Playlist boş gəlir (`0 video`) | Sistem `yt-dlp` versiyası köhnədir (məs. `2024.*`). `./setup.sh` işə salıb yeni standalone `web/bin/yt-dlp` endirin. |
| `API ünvanı tapılmadı` | Yeniləmədən sonra köhnə server prosesi işləyir: terminalda `Ctrl+C` edib `./start.sh` ilə yenidən başladın və brauzerdə `Ctrl+Shift+R` edin. |
| `ffmpeg tapılmadı` | Linux: `sudo apt install ffmpeg` · macOS: `brew install ffmpeg` · Windows: `winget install Gyan.FFmpeg` |
| `No module named tkinter` (v3.0) | `sudo apt install python3-tk` |

---

## 📁 Layihə strukturu

```text
Youtube-PlayList-Installer/
├── setup.sh / start.sh              # Linux & macOS setup və başlatma
├── setup.bat / start.bat            # Windows setup və başlatma
├── web/                             # v4.0 Web (Node.js + HTML/CSS/JS)
│   ├── server.js                    # HTTP, SSE, /api/config, /api/pick-folder, /api/open-folder
│   ├── lib/
│   │   ├── core.js                  # URL validator, arg builder, parser, resolveOutputDir
│   │   └── jobs.js                  # Paralel yükləmə meneceri & resolveYtDlp()
│   ├── public/
│   │   ├── index.html               # Responsiv UI
│   │   ├── styles.css               # Tünd/Açıq tema, ambient & shimmer stilləri
│   │   └── app.js                   # SSE client, playlist & növbə idarəetməsi
│   ├── test/core.test.js            # Node.js unit testləri (12/12 PASS)
│   └── bin/yt-dlp                   # İstəyə bağlı lokal standalone binary (.gitignore)
├── full_youtube_playlist_installer.py   # v3.0 Desktop (Python + Tkinter)
├── core.py                              # Python yükləmə məntiqi
├── tests/test_core.py                   # Python testlər
└── requirements.txt
```

---

## 🧪 Testlər

```bash
# v4.0 Web (Node.js)
cd web && npm test

# v3.0 Desktop (Python)
python3 -m unittest discover -s tests -v
```

---

## ⚠️ Məsuliyyət qeydi

Yalnız öz məzmununuzu və ya yükləməyə icazəniz olan məzmunu yükləyin. YouTube-un xidmət şərtlərinə və müəllif hüquqlarına əməl edin.

---

## 🆕 v5.0 — Çoxplatformalı Media Yükləyici (`web/`)

### Əsas yeniliklər
- **Platformalar:** YouTube, TikTok (`@user`, video, foto karusel, DP, repostlar, `vm.tiktok.com` / `vt.tiktok.com`) və Instagram (Reel, post, karusel, DP, Highlights, repostlar).
- **Yalnız açıq hesablar:** Gizli profillər (cookie sahibi izləsə belə) və açıq/gizli statusu müəyyən edilməyən profillər yüklənmir.
- **MP3 çevirmə:** 128 / 192 / 320 kbps, başlıq/müəllif metadata-sı, lokal video/audio faylları üçün `POST /api/convert` axınlı çevirici (səsi olmayan mediada aydın xəta).
- **Axınlı ZIP64 ixracı:** `platform_username_tip_YYYY-MM-DD.zip` (`videos/`, `images/`, `audio/`, `manifest.json`), dependency-siz STORE + CRC32 + UTF-8 + `.tmp` atomik yazma.
- **Təhlükəsizlik:** `Host` / `Origin` / `Content-Type: application/json` CSRF & DNS rebinding qoruması, `HOST` şəbəkəyə açılanda cookie funksiyalarının söndürülməsi, şablon `%` escape, işə məxsus müvəqqəti qovluq, Windows pauza/davam.

### Alət və funksiya sınaq statusu
| Funksiya | Vəziyyət | Qeyd |
|---|---|---|
| Unit testlər (`cd web && npm test`) | **İşləyir** (28/28) | Şəbəkəsiz JSON fixture-lər, CSRF, ZIP64 (`unzip -t`), `ffmpeg` MP3 |
| `yt-dlp` TikTok profil siyahısı (`--simulate`) | **İşləyir** | `2026.12.12` ilə sınanıb |
| `gallery-dl` TikTok DP & repostlar (`--simulate`) | **İşləyir** | `1.32.23` ilə sınanıb |
| Lokal MP4 → MP3 (`ffmpeg 6.1.1`) | **İşləyir** | Səsli və səssiz video ilə sınanıb |
| ZIP64 ixracı (`unzip -t`) | **İşləyir** | Standart və ZIP64 rejimində sınanıb |
| YouTube canlı yükləmə (VM IP) | **Sınanmayıb** | Bulud IP-də bot yoxlaması (`--cookies` tələb edir) |
| Instagram canlı yükləmə / Highlights / Reposts | **Sınanmayıb** | `1.32.23` extractor-ları mövcuddur, canlı sınaq üçün istifadəçi cookie-si tələb olunur |

> **Məsuliyyət qeydi:** Yalnız öz məzmununuzu və ya icazəniz olan məzmunu yükləyin. Repostlar başqa müəlliflərə aiddir — platformaların xidmət şərtlərinə əməl edin. Cookie fayllarını (`cookies.txt`) heç vaxt paylaşmayın və git-ə əlavə etməyin.
