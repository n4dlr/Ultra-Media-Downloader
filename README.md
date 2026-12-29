# 🎬 YouTube to MP3 / MP4 & Playlist Installer (v4.0 Web + v3.0 Desktop)

YouTube videolarını və playlistlərini **MP4**, **MP3** və ya **WAV** formatında yükləyən iki variantlı layihə:

- **v4.0 Web (`web/`)** — **Node.js + HTML/CSS/JS** tam veb tətbiq. Python tələb etmir (standalone `yt-dlp` binary + `ffmpeg` ilə işləyir), **`npm install` lazım deyil**.
- **v3.0 Desktop (`full_youtube_playlist_installer.py`)** — **Python + Tkinter** klassik masaüstü tətbiqi.

---

## 🌐 v4.0 Web Tətbiqi (`web/`)

Sıfır xarici dependency — yalnız daxili Node.js modulları (`node:http`, `node:child_process`, `node:fs`, `node:crypto`).

### Tələblər (v4.0 Web)

| Proqram | Qeyd |
|---|---|
| **Node.js 18+** | `web/` serverini işə salmaq üçün |
| **`yt-dlp`** | Rəsmi standalone binary (`yt-dlp.exe` / `yt-dlp_linux`) ilə **Python quraşdırmadan** işləyir |
| **`ffmpeg`** | `1080p+` video+səs birləşdirmə və `MP3`/`WAV` çevirmə üçün |

> **Niyə sırf JS kitabxanası (`youtubei.js`, `@distube/ytdl-core`) əvəzinə `yt-dlp`?**
> YouTube şifrələmə/signature mexanizmini tez-tez dəyişir və JS kitabxanalarında `403 Forbidden` / extraction xətaları daha tez baş verir. `yt-dlp` bu dəyişikliklərə ən tez yenilənən alətdir (`yt-dlp -U`) və standalone binary kimi Python olmadan da işləyir.

### İşə salma

**Avtomatik skriptlərlə (tövsiyə olunur):**

- **Linux / macOS:**
  ```bash
  chmod +x setup.sh start.sh
  ./setup.sh    # Node.js, yt-dlp, ffmpeg və testləri yoxlayır (lazımsa standalone yt-dlp endirir)
  ./start.sh    # Serveri işə salıb brauzerdə açır (brauzeri açmamaq üçün: NO_OPEN=1 ./start.sh)
  ```
- **Windows:**
  - Əvvəlcə `setup.bat` faylını işə salın
  - Sonra `start.bat` ilə serveri başladın

**Əl ilə:**

```bash
cd web
npm start
```

Sonra brauzerdə açın: `http://127.0.0.1:3000`

### Web xüsusiyyətləri

- **Seqmentli format seçimi:** **MP4 Video** (`best` / `1080p` / `720p` / `480p` / `360p`), **MP3 Audio**, **WAV**
- **Ağıllı link sahəsi:** yapışdır (`Clipboard`), təmizlə (`×`) və canlı link aşkarlaması (tək video / playlist / xətalı URL)
- **Dinamik paralel yükləmə (`Maks (N)`):** playlist yükləndikdə paralel axın sayı avtomatik playlistdəki (və ya seçilmiş) video sayına qədər genişlənir (təhlükəsizlik limiti: **`MAX_CONCURRENCY = 200`**)
- **Canlı SSE növbə:** real vaxtda faiz, sürət, ETA, shimmer proqres zolağı və **Hamısı / Aktiv / Hazır / Xəta** filtr tabları
- **Playlist önizləmə:** axtarış, `Hamısını seç`, `Heç birini`, `Tərsinə çevir`, `X / Y seçilib` sayğacı
- **Tam idarəetmə:** Pauza (`SIGSTOP`), Davam et (`SIGCONT`), Ləğv et (`SIGTERM`), Yenidən cəhd et, Sil, Faylı brauzerdən endir
- **Responsiv dizayn:** `320px–1920px` arası üfüqi scroll-suz, tünd / açıq tema, `localStorage` ayarları, `prefers-reduced-motion` dəstəyi

### Təhlükəsizlik qeydləri

- `spawn('yt-dlp', args, { shell: false })` — komanda inyeksiyasının qarşısı alınır, URL-dən əvvəl `--` ayrıcısı verilir
- Yalnız `youtube.com` / `youtu.be` / `music.youtube.com` domenlərinə icazə verilir (SSRF qoruması); etibarsız URL HTTP `400` qaytarır
- Statik fayl xidmətində path traversal qoruması var
- İnterfeys `textContent` / `createElement` istifadə edir (XSS riskini azaldır)
- Server standart olaraq yalnız `127.0.0.1` üzərində dinləyir; hazır fayllar 30 dəqiqə sonra avtomatik silinir

### Web testləri

```bash
cd web
npm test
```

Hazırda **10/10 unit test** (`node:test`) keçir.

---

## 🖥️ v3.0 Masaüstü Tətbiqi (Python + Tkinter)

### ✨ Xüsusiyyətlər

- Tək video və playlist dəstəyi
- MP4 (ən yaxşı / 1080p / 720p / 480p), MP3, WAV
- 1-10 paralel yükləmə
- Hər video üçün faiz, sürət və qalan vaxt; ümumi proqres
- Pauza / davam et / dayandır (yarımçıq fayl davam etdirilir)
- Uğursuz videoları “Yüklə” ilə yenidən cəhd etmək
- Adaptiv interfeys: pəncərə daraldıqda düymələr yeni sətrə keçir, əlavə sütunlar gizlənir
- Açıq və tünd rejim, ayarların yadda saxlanması

## 📋 Tələblər

| Proqram | Qeyd |
|---|---|
| Python 3.10+ | Tkinter ilə |
| ffmpeg | Birləşdirmə və çevirmə üçün mütləqdir |
| Deno | yt-dlp-nin YouTube-u tam dəstəkləməsi üçün tövsiyə olunur |
| yt-dlp | Tapılmasa, proqram ilk istifadədə rəsmi buraxılışdan endirir |

## 🚀 Qurma

**Windows (PowerShell)**

```powershell
winget install Python.Python.3.12
winget install Gyan.FFmpeg
winget install DenoLand.Deno
```

**Ubuntu / Debian / Linux Mint**

```bash
sudo apt update
sudo apt install python3 python3-tk ffmpeg git
```

**Fedora** (ffmpeg üçün RPM Fusion lazım ola bilər): `sudo dnf install python3 python3-tkinter ffmpeg git`

**Arch**: `sudo pacman -S python tk ffmpeg git deno`

**macOS**: `brew install python python-tk ffmpeg deno`

Linux üçün Deno: [rəsmi təlimat](https://docs.deno.com/runtime/getting_started/installation/).

## ▶️ İşə salma

```bash
git clone https://github.com/n4dlr/Youtube-PlayList-Installer
cd Youtube-PlayList-Installer
python3 full_youtube_playlist_installer.py
```

Windows-da `python3` əvəzinə `python` yazın.

## 🖱️ İstifadə

1. Linki yapışdırın.
2. Format, keyfiyyət, paralel sayı və qovluğu seçin.
3. **Siyahını al** ilə videolara baxın və ya birbaşa **Yüklə** basın.

## 🛠️ Problemlərin həlli

| Problem | Həll |
|---|---|
| `No module named tkinter` | `sudo apt install python3-tk` |
| `ffmpeg tapılmadı` | ffmpeg qurun və terminalı yenidən açın |
| Videolar xəta verir | yt-dlp-ni yeniləyin (`yt-dlp -U` və ya paket meneceri), Deno qurun |
| Köhnə yt-dlp (apt) | `pipx install yt-dlp` istifadə edin |

Log, ayarlar və avtomatik endirilən yt-dlp: `~/.yt_ultra_downloader/`.

## 📁 Struktur

```
web/
  server.js                          # HTTP + SSE API server
  lib/core.js                        # URL yoxlama, arg builder, parser
  lib/jobs.js                        # Paralel yükləmə meneceri
  public/                            # HTML, CSS, JavaScript UI
  test/core.test.js                  # Node.js unit testlər
full_youtube_playlist_installer.py   # Python masaüstü interfeys
core.py                              # Python yt-dlp və yükləmə məntiqi
tests/test_core.py                   # Python testlər
requirements.txt
```

## 🧪 Testlər

```bash
python3 -m unittest discover -s tests -v
```

## ⚠️ Məsuliyyət

Yalnız öz məzmununuzu və ya yükləməyə icazəniz olan məzmunu yükləyin. YouTube-un xidmət şərtlərinə və müəllif hüquqlarına əməl edin.
