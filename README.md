<div align="center">

# 🎬 Ultra Media Downloader — YouTube, TikTok & Instagram (v5.1.0)

**YouTube, TikTok və Instagram video, karusel, profil şəkli (DP), highlight və repostlarını MP4, MP3, WAV və ya ZIP64 kimi — birbaşa hədəf qovluğa, maksimum nəzarətlə yüklə.**

![Version](https://img.shields.io/badge/version-v5.1.0_Web_%2B_v3.0_Desktop-ef4444?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Dependencies](https://img.shields.io/badge/npm_dependencies-0-38bdf8?style=for-the-badge)
![Tests](https://img.shields.io/badge/tests-54_Node_%2B_5_Python-informational?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.10%2B_Tkinter-3776ab?style=for-the-badge&logo=python&logoColor=white)

</div>

---

## ✨ Niyə bu layihə?

İki versiya bir repoda — müasir çoxplatformalı **brauzer interfeysi (`v5.1.0 Web`)** və klassik **masaüstü proqram (`v3.0 Desktop`, yalnız YouTube)**:

| Xüsusiyyət | 🌐 v5.1.0 Web (`web/`) | 🖥️ v3.0 Desktop (`.py`) |
|---|---|---|
| **Platformalar** | **YouTube, TikTok, Instagram** | Yalnız YouTube |
| **Texnologiya** | Node.js 18+ + HTML/CSS/JS | Python 3.10+ + Tkinter |
| **npm / xarici dependency** | **0 (`npm install` lazım deyil)** | Standart kitabxana |
| **Media növləri** | Video, Playlist, Karusel, DP, Highlights, Repostlar | Video, Playlist |
| **MP3 & ZIP ixracı** | **128/192/320 kbps + Lokal MP3 çevirici + Axınlı ZIP64** | MP3 / WAV |
| **Paralel yükləmə** | YouTube: maks. 200 · TikTok: maks. 3 · Instagram: 1 + fasilə | 1–10 |
| **Canlı proqres** | **SSE** (faiz, sürət, ETA, ZIP mərhələsi, filtr tabları) | Tkinter cədvəli |
| **Tema & Responsiv** | Tünd / Açıq, `320px+` mobil-dostu | Tünd / Açıq |

---

## 🚀 Tez başlanğıc

### Linux / macOS

```bash
git clone https://github.com/n4dlr/Ultra-Media-Downloader
cd Ultra-Media-Downloader
chmod +x setup.sh start.sh

./setup.sh    # Node.js, yt-dlp, ffmpeg və gallery-dl yoxlayır & testləri işə salır
./start.sh    # Serveri başladıb brauzerdə http://127.0.0.1:3000 açır
```

> Brauzeri avtomatik açmamaq üçün: `NO_OPEN=1 ./start.sh`

### Windows

1. **`setup.bat`** faylını işə sal (`Node.js`, `yt-dlp`, `ffmpeg`, `gallery-dl` yoxlayır və testləri işə salır).
2. **`start.bat`** ilə serveri başlat və brauzerdə `http://127.0.0.1:3000` aç.

### Əl ilə (yalnız Web)

```bash
cd web
npm start     # http://127.0.0.1:3000
```

### Docker

```bash
docker compose up --build
```

Brauzeri `http://127.0.0.1:3000` ünvanında açın. Yüklənən fayllar hostda `./downloads/` qovluğuna yazılır.

---

## 🌟 v5.1.0 Web — İmkanlar

### 1. Çoxplatformalı dəstək
- **YouTube:** Tək video və playlist (`youtube.com`, `youtu.be`, `music.youtube.com`), `01 -`, `02 -` ardıcıl nömrələmə, dinamik `Maks` paralellik (maks. 200).
- **TikTok:** Tək video (`@user/video/ID`, `vm.tiktok.com`, `vt.tiktok.com` — watermark-sız format üstünlüyü), foto karusellər, profil siyahısı, tam ölçülü DP (`avatarLarger`) və repostlar. Gizli profil üçün brauzer sessiyası yalnız hesab həmin profili görə bilirsə və məxfilik statusu məlumdursa istifadə olunur.
- **Instagram:** Reel, video/şəkil postu, karusel, tam ölçülü DP, **Highlights** (əvvəlcə ad + üz şəkli siyahısı, sonra seçib yükləmə) və repostlar. Gizli profil üçün brauzer sessiyası yalnız hesab həmin profili görə bilirsə və məxfilik statusu məlumdursa istifadə olunur.
- TikTok-da Instagram tipli **Highlights** bölməsi yoxdur; TikTok Stories ayrıca dəstəklənmir. Status naməlumdursa və ya seçilmiş sessiyanın giriş icazəsi çatmırsa, yükləmə dayandırılır.

### 2. Hesaba qoşulma və Cookie qaydaları
- UI-dakı rəsmi login linkindən Instagram/TikTok-a daxil olun, sonra giriş etdiyiniz brauzeri seçin. Tətbiq login/parol istəmir və saxlamır; sessiya lokal `yt-dlp` / `gallery-dl` proseslərinə ötürülür.
- **Gizli hesablara giriş:** Cookie sessiyası həmin profili görmək icazəsinə malikdirsə media siyahısı alına bilər. Status məlum deyilsə yükləmə dayandırılır.
- İstəyə bağlı olaraq öz `cookies.txt` faylınızı və ya brauzer profilini (`chrome`, `firefox`, `edge`, `brave`, `safari`) seçə bilərsiniz.
- **Xəbərdarlıq:** Avtomatlaşdırma hesabın məhdudlaşdırılmasına səbəb ola bilər. `429` və ya `checkpoint` gəldikdə növbə avtomatik dayanır.
- **Şəbəkə təhlükəsizliyi:** `HOST` dəyişəni ilə server şəbəkəyə açılanda cookie funksiyaları avtomatik söndürülür.

### 3. MP3 çevirmə (onlayn + lokal fayl)
- YouTube, TikTok və Instagram videoları üçün **128 / 192 / 320 kbps** MP3 çıxışı, başlıq/müəllif metadata-sı və üz şəkli.
- **Çevirici (MP3)** tabı ilə lokal video/audio fayllarını (`POST /api/convert`) birbaşa diskə axınla yükləyib `ffmpeg` ilə MP3-ə çevirmə.
- Səsi olmayan videolarda aydın xəta mesajı qaytarılır.

### 4. Dependency-siz axınlı ZIP64 ixracı
- Struktur: `platform_username_tip_YYYY-MM-DD.zip`
  - `videos/`
  - `images/`
  - `audio/`
  - `manifest.json` (orijinal link, müəllif, tarix, fayl adı, status, xəta səbəbi)
- `STORE` metodu, axınlı yazma (RAM-a tam yükləmədən), **ZIP64**, UTF-8 adlar, CRC32, əvvəlcə `.tmp` kimi yazılıb sonda atomik ad dəyişmə.
- Bir element alınmasa qalanları davam edir; sonda məs. `48/50 hazır, 2 xəta` göstərilir və uğursuz elementləri təkrar cəhd etmək olur.

### 5. WhatsApp status
- Lokal videoları **1080×1920 (9:16)** status ölçüsünə, bulanıq fon, qara haşiyə və ya mərkəz kəsmə rejimlərindən biri ilə hazırlayır.
- Maksimum hissə müddəti konfiqurasiya faylında (`web/config/whatsapp.json`) 90 saniyədir və hər hissə `<16 MB` MP4/H.264/AAC/yuv420p/+faststart çıxarır.
- 3 dəqiqəlik video avtomatik olaraq `part_01.mp4` və `part_02.mp4` kimi ardıcıl hissələrə bölünür.
- WhatsApp-ın libwebp dəstəyinin mövcudluğu `/api/health` nəticəsində göstərilir.

### WhatsApp sticker və səsli mesaj
- Şəkil və ya GIF/video fayllarını 512×512 statik/animasiyalı WebP stickerə çevirir.
- Statik sticker 100 KB-dan, animasiyalı sticker 500 KB-dan kiçik və 10 saniyə limitində hazırlanır.
- Səsli video və ya audio fayllardan mono OGG/Opus səsli mesaj yaradır.
- Sticker paketinə əlavə etmək yalnız telefonda ayrıca edilir.

### Vaxt aralığı və subtitrlər
- Başlanğıc/son vaxtı ciddi `HH:MM:SS` formatında yoxlanır. URL yükləmələrində yt-dlp `--download-sections` və `--force-keyframes-at-cuts` istifadə edir.
- Lokal fayllar MP4 və ya MP3 kimi kəsilə bilər; WhatsApp status girişi də əvvəlcədən seçilmiş aralığa kəsilə bilər.
- Mövcud subtitrlər və avtomatik yaradılan subtitrlər ayrıca qruplaşdırılır; ayrıca SRT kimi yazıla və ya MP4-ə əlavə edilə bilər. Subtitr yoxdursa video yüklənməyə davam edir.

### İnterfeys (Azərbaycan dilində)
- **Video / Profil / Çevirici (MP3) / WhatsApp / Tarixçə / Öz hesabımın arxivi** tabları, link sahəsində avtomatik platforma + tip nişanı.
- **Profil kartı:** Avatar, ad, açıq/gizli status nişanı, limit seçimi (`50 / 200 / hamısı`) və səhifələmə (`Daha çox yüklə`).
- Yükləmə tarixçəsi OS-in istifadəçi data qovluğunda JSON Lines kimi saxlanır; axtarış, platforma filtri, qovluq açma, təkrar yükləmə və tarixçəni fayllara toxunmadan təmizləmə mövcuddur. Cookie faylının yolu və cookie/token məlumatı tarixçəyə yazılmır.
- Instagram/TikTok-un rəsmi hesab data-exportundan çıxarılmış followers/following JSON fayllarını lokal brauzerdə oxuyur; siyahı axtarılır, seçilir və arxivdəki username, profil URL-i, əlaqə növü və tarix CSV/JSON kimi endirilir. Seçilən hesabların mövcud profil bölmələrini yükləmək üçün profil linkləri serverə göndərilir; gizli profil yalnız seçilmiş sessiyanın real giriş icazəsi olduqda və statusu məlum olduqda işləyir. CSV/JSON ixracı brauzerdə baş verir. ZIP-i əvvəlcə öz cihazında açmaq lazımdır. Limit: hər JSON 50 MB, cəmi 150 MB, 100.000 qeyd və bir dəfəyə maksimum 20 profil.
- Tünd/Açıq tema, `320px+` responsiv dizayn, klaviatura ilə istifadə, yüklənməyən thumbnail-lər üçün placeholder.

---

## 🔌 API ucları

| Metod & Ünvan | Təsvir |
|---|---|
| `GET /api/health` | `yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`, `libwebp` və `cookiesEnabled` statusu |
| `GET /api/events` | Canlı SSE axını (`snapshot`, `job`, `stats`, `batch`, `queue_paused`) |
| `POST /api/info` | URL-i yoxlayır və `{ platform, type, profile, entries }` qaytarır |
| `POST /api/profile/list` | `{ url, section: "posts"\|"highlights"\|"reposts"\|"avatar", cursor, limit }` |
| `POST /api/subtitles` | Media üçün manual və avtomatik subtitr dillərini qaytarır |
| `POST /api/jobs` | İşləri növbəyə əlavə edir (`platform`, `zip` dəstəyi ilə) |
| `POST /api/convert` | `multipart/form-data` lokal faylı axınla MP3-ə çevirir |
| `POST /api/cut` | Lokal media faylını seçilmiş vaxt aralığında MP4/MP3-ə kəsir |
| `POST /api/whatsapp/status`, `/sticker`, `/voice` | Lokal WhatsApp status, sticker və audio faylları hazırlayır |
| `GET /api/history?q=...&platform=...` | Yükləmə tarixçəsini axtarır və platformaya görə süzür |
| `POST /api/history/:id/retry`, `/api/history/clear` | Tarixçə elementini təkrar yükləyir və ya tarixçə qeydlərini təmizləyir |
| `GET /api/batches/:id/file` | Hazır ZIP64 arxivini endirir |
| `POST /api/batches/:id/retry` | ZIP paketindəki uğursuz elementləri təkrar cəhd edir |

---

## 📋 Tələblər

| Alət | v5.1.0 Web | v3.0 Desktop | Qeyd |
|---|---|---|---|
| **Node.js 18+** | Lazımdır | Xeyr | Daxili `node:http`, `node:test`, `node:child_process`, `fs.statfsSync` |
| **`yt-dlp`** | Lazımdır | Avtomatik endirilir | Video/Playlist/Reel/MP3 üçün (`web/bin/yt-dlp` və ya sistem) |
| **`gallery-dl`** | Lazımdır | Xeyr | DP, Highlights, Repostlar və foto karusellər üçün (`pip3 install -U gallery-dl`) |
| **`ffmpeg`** | Lazımdır | Lazımdır | `1080p+` birləşdirmə və MP3/WAV çevirmə |
| **`ffprobe`** | Lazımdır | Xeyr | Media metadatası və çevrilmiş faylların yoxlanması |
| **Python 3.10+ / Tkinter** | Xeyr | Lazımdır | Yalnız `full_youtube_playlist_installer.py` üçün |

---

## 🔒 Təhlükəsizlik

- **CSRF & DNS rebinding qoruması:** `Host` yalnız `127.0.0.1:PORT` / `localhost:PORT`, yad `Origin` → `403`, `POST` sorğularında `Content-Type: application/json` məcburi (`/api/convert` istisna).
- **Komanda və şablon təhlükəsizliyi:** `spawn(..., { shell: false })`, URL-dən əvvəl `--`, `-o` şablonunda `%` → `%%` escape, Windows qadağan adlarının (`CON`, `NUL`, `COM1` və s.) bloklanması.
- **SSRF qoruması:** Hər platforma üçün dəqiq `https://` host allowlist-i, URL-də login/parol qadağası, `vm.tiktok.com` / `vt.tiktok.com` qısa linklərində yönləndirmədən sonra son ünvanın yenidən yoxlanması.
- **Paralel iş izolyasiyası:** Hər iş üçün ayrıca `.job-<id>` müvəqqəti qovluğu və `--print after_move:__FINAL_FILE__:%(filepath)s`.
- **XSS qoruması:** Bütün dinamik mətnlər DOM-a yalnız `textContent` ilə yazılır.

---

## 🧪 Alət və funksiya sınaq statusu

| Funksiya | Vəziyyət | Qeyd |
|---|---|---|
| Node.js unit və inteqrasiya testləri (`cd web && npm test`) | **58 test** | Tam test üçün `ffmpeg` və `unzip` tələb olunur; CI Ubuntu/Windows-da bu alətləri quraşdırır |
| JSONL yükləmə tarixçəsi | **İşləyir** | Axtarış/platforma filtri, yenidən yükləmə, qovluq açma və qeydləri silib media fayllarını saxlama test olunub |
| Öz hesabının Instagram/TikTok data-export siyahısı və seçilmiş profil yükləmə | **İşləyir** | Followers/following JSON-u brauzerdə parse və CSV/JSON ixrac; seçilmiş profillərə yükləmə sorğusu verilir, gizli profildə platformanın sessiya icazəsi və məlum statusu tələb olunur |
| Python desktop testləri | **İşləyir (5/5)** | `python3 -m unittest discover -s tests -v` |
| `yt-dlp` TikTok profil siyahısı (`--simulate`) | **İşləyir** | `yt-dlp 2026.12.12` ilə sınanıb (`tiktok:effect/sound/tag` upstream broken) |
| `gallery-dl` TikTok DP & repostlar (`--simulate`) | **İşləyir** | `gallery-dl 1.32.23` ilə sınanıb |
| TikTok məxfilik statusu sahəsi (canlı cavab) | **Sınanmayıb** | Bu mühitdə `yt-dlp` / `gallery-dl` yoxdur; status naməlumdursa qoruma yükləməni dayandırır |
| Lokal MP4 → MP3 (`ffmpeg 6.1.1`) | **İşləyir** | Səsli video çevirməsi və səssiz videoda aydın xəta sınanıb |
| Axınlı ZIP64 ixracı (`unzip -t`) | **İşləyir** | Standart və ZIP64 rejimində `unzip -t` keçib |
| WhatsApp 3 dəqiqəlik status bölmə/sıxma | **İşləyir** | Lavfi test videosu ilə 1080×1920, iki hissə, ≤90 s və <16 MB `ffprobe` yoxlanıb |
| WhatsApp statik/animasiyalı sticker və OGG/Opus səs | **İşləyir** | Lavfi test şəkil/video və səs media ilə 512×512 və mono Opus testləri keçib |
| URL/local kəsmə və subtitr flag/parsing | **İşləyir** | Şəbəkəsiz timecode/yt-dlp flag testləri və lavfi lokal MP4/MP3 kəsmə sınağı keçib; canlı subtitr dilləri ayrıca yoxlanmayıb |
| YouTube canlı yükləmə (VM IP-dən) | **Sınanmayıb** | Bulud IP-də bot yoxlaması (`--cookies` tələb edir) |
| Instagram canlı yükləmə / Highlights / Reposts | **Sınanmayıb** | `gallery-dl 1.32.23` extractor-ları mövcuddur; canlı sınaq üçün istifadəçi cookie-si tələb olunur |

```bash
# v5.1.0 Web testləri (54 test; ffmpeg və unzip tələb olunur)
cd web && npm test

# v3.0 Desktop testləri (5/5)
python3 -m unittest discover -s tests -v
```

---

## 📁 Layihə strukturu

```text
Ultra-Media-Downloader/
├── setup.sh / start.sh                  # Linux & macOS setup və başlatma
├── setup.bat / start.bat                # Windows setup və başlatma
├── Dockerfile / docker-compose.yml      # Lokal Docker işə salma
├── web/                                 # v5.1.0 Web (Node.js + HTML/CSS/JS)
│   ├── server.js                        # HTTP, CSRF/Host guard, SSE, API ucları
│   ├── lib/
│   │   ├── core.js                      # YouTube validator, şablon escape, parser
│   │   ├── jobs.js                      # Paralel növbə, backoff, ZIP batch, Windows pauza
│   │   ├── zip.js                       # Dependency-siz axınlı ZIP64 yazıcısı
│   │   ├── converter.js                 # Axınlı multipart yükləmə & ffmpeg MP3
│   │   └── providers/
│   │       ├── common.js                # spawnCollect, SSRF short-url, cookie, disk yoxlaması
│   │       ├── youtube.js               # YouTube provider
│   │       ├── tiktok.js                # TikTok provider
│   │       ├── instagram.js             # Instagram provider
│   │       └── index.js                 # Provider registry
│   ├── public/
│   │   ├── index.html                   # Video / Profil / Çevirici / WhatsApp / Arxiv UI
│   │   ├── styles.css                   # Tünd/Açıq tema, 320px+ responsiv stillər
│   │   ├── app.js                       # SSE client, textContent-only DOM
│   │   └── account-export.js            # Lokal Instagram/TikTok arxiv parser və ixrac
│   └── test/                            # 53 unit & inteqrasiya testi
├── full_youtube_playlist_installer.py   # v3.0 Desktop (Python + Tkinter)
├── core.py                              # Python yükləmə məntiqi
└── tests/test_core.py                   # Python testlər
```

---

## ⚠️ Məsuliyyət qeydi

Yalnız öz məzmununuzu və ya yükləməyə icazəniz olan məzmunu yükləyin. Repostlar başqa müəlliflərə aiddir — platformaların xidmət şərtlərinə və müəllif hüquqlarına əməl edin. Cookie fayllarını (`cookies.txt`) heç vaxt paylaşmayın və git-ə əlavə etməyin.
