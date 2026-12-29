# 🎬 YouTube Ultra Downloader (v4.0 Web + v3.0 Desktop)

YouTube videolarını və playlistlərini **MP4**, **MP3** və ya **WAV** formatında yükləyən iki variantlı layihə:
- **v4.0 Web (Node.js + HTML/CSS/JS)** — brauzer üzərindən canlı SSE növbə, axtarış, statistik panel və sıfır xarici dependency (`web/`).
- **v3.0 Desktop (Python + Tkinter)** — klassik masaüstü tətbiqi (`full_youtube_playlist_installer.py`).

## 🌐 v4.0 Web Tətbiqi (`web/`)

Heç bir `npm install` tələb olunmur — yalnız daxili Node.js modulları (`node:http`, `node:child_process`, `node:fs`, `node:crypto`).

### İşə salma

```bash
cd web
npm start
```

Sonra brauzerdə açın: `http://127.0.0.1:3000`

### Web xüsusiyyətləri

- Real vaxtda **SSE** (Server-Sent Events) proqres yenilənmələri
- Tək video və playlist önizləmə, axtarış, hamısını seç / ləğv et / tərsinə çevir
- **MP4** (ən yaxşı / 1080p / 720p / 480p / 360p), **MP3**, **WAV**
- **1–10** paralel yükləmə növbəsi
- Pauza (`SIGSTOP`), Davam et (`SIGCONT`), Ləğv et (`SIGTERM`), Yenidən cəhd et, Faylı brauzerdən endir
- Tünd / Açıq tema, `localStorage` ayarları, mobil-dostu responsiv dizayn (`320px–1920px`)

### Təhlükəsizlik qeydləri

- `spawn('yt-dlp', args, { shell: false })` — komanda inyeksiyasının qarşısı alınır, URL-dən əvvəl `--` ayrıcısı verilir
- Yalnız `youtube.com` / `youtu.be` / `music.youtube.com` domenlərinə icazə verilir (SSRF qoruması)
- Statik fayl xidmətində path traversal qoruması var
- İnterfeys `textContent` / `createElement` istifadə edir (XSS riskini azaldır)
- Server standart olaraq yalnız `127.0.0.1` üzərində dinləyir

### Web testləri

```bash
cd web
npm test
```

## 🖥️ v3.0 Masaüstü Tətbiqi (Python + Tkinter)

## ✨ Xüsusiyyətlər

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
