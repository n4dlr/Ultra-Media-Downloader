# 🎬 YouTube Ultra Downloader v3.0

YouTube videolarını və playlistlərini MP4, MP3 və ya WAV formatında yükləyən masaüstü proqram (Python + Tkinter + [yt-dlp](https://github.com/yt-dlp/yt-dlp)).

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
full_youtube_playlist_installer.py   # interfeys
core.py                              # yt-dlp və yükləmə məntiqi
tests/test_core.py                   # testlər
requirements.txt
```

## 🧪 Testlər

```bash
python3 -m unittest discover -s tests -v
```

## ⚠️ Məsuliyyət

Yalnız öz məzmununuzu və ya yükləməyə icazəniz olan məzmunu yükləyin. YouTube-un xidmət şərtlərinə və müəllif hüquqlarına əməl edin.
