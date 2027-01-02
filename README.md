<div align="center">

# Ultra Media Downloader

YouTube, TikTok və Instagram media yükləyicisi və lokal media alətləri

![Web versiyası](https://img.shields.io/badge/Web-5.1.0-2563eb)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![npm runtime dependency](https://img.shields.io/badge/npm_runtime_dependencies-0-38bdf8)
![CI](https://img.shields.io/badge/CI-Node_18%2F20%2F22-blue)

</div>

Ultra Media Downloader lokal işləyən, Azərbaycan dilində Node.js web tətbiqidir. Yükləmələr üçün sistemdəki `yt-dlp`, `gallery-dl`, `ffmpeg` və `ffprobe` alətlərindən istifadə edir. Node.js tərəfinə npm runtime dependency əlavə edilmir.

> **Vacib:** Tətbiq WhatsApp-a qoşulmur və ora avtomatik göndəriş etmir. Yalnız cihazınızda paylaşmağa hazır media faylı hazırlayır.

## Mündəricat

- [İmkanlar və platforma məhdudiyyətləri](#imkanlar-və-platforma-məhdudiyyətləri)
- [Tələblər](#tələblər)
- [Quraşdırma və başlatma](#quraşdırma-və-başlatma)
- [Instagram və TikTok sessiyası](#instagram-və-tiktok-sessiyası)
- [Hesab arxivi və ZIP yükləmə](#hesab-arxivi-və-zip-yükləmə)
- [WhatsApp üçün lokal fayl hazırlığı](#whatsapp-üçün-lokal-fayl-hazırlığı)
- [Digər web imkanları](#digər-web-imkanları)
- [API](#api)
- [Məxfilik və təhlükəsizlik qeydləri](#məxfilik-və-təhlükəsizlik-qeydləri)
- [Testlər və yoxlama statusu](#testlər-və-yoxlama-statusu)
- [Layihə strukturu](#layihə-strukturu)
- [İstifadə qaydaları](#istifadə-qaydaları)

## İmkanlar və platforma məhdudiyyətləri

### YouTube

- Tək video və playlist yükləmə.
- MP4 video, MP3 və WAV çıxışı; MP3 üçün 128, 192 və ya 320 kbps seçimi.
- Vaxt aralığı və subtitr seçimləri.

### TikTok

- Video, foto/karusel, profil postları, profil şəkli (DP) və repost siyahısı.
- Profilin qorunan məzmununa giriş yalnız seçilmiş brauzer sessiyası həmin hesaba həqiqətən icazə verirsə mümkündür.
- Highlights və Stories siyahılama/yükləmə funksiyası yoxdur.

### Instagram

- Reel, post/karusel, profil şəkli (DP), Highlights və repost siyahısı.
- Story-lərin hamısını göstərən profil səviyyəli arxiv və yükləmə funksiyası yoxdur. Story üçün ayrıca UI axını da yoxdur.
- Profilin qorunan məzmununa giriş yalnız seçilmiş brauzer sessiyası həmin hesaba həqiqətən icazə verirsə mümkündür.

### Qorunan profil üçün ümumi qayda

Instagram və TikTok profil əməliyyatlarında hesabın açıq/gizli statusu cavabdan aydın müəyyən edilməlidir. Status naməlumdursa, yükləmə başlamır. Hesab gizlidirsə, brauzer sessiyası və ya `cookies.txt` seçilməlidir; cookie seçimi giriş icazəsinin olduğuna zəmanət vermir. Platforma sessiyanı qəbul etməsə və ya məzmunu göstərməsə, tətbiq yükləməni edə bilməz.

Platformaların extractor və giriş qaydaları dəyişə bildiyinə görə məxfilik statusunun canlı cavabda tapılması və gizli profil yükləmələri ayrıca canlı sınaq tələb edir; bu README-də canlı Instagram/TikTok hesabında yoxlanılmış kimi təqdim edilmir.

## Tələblər

| Alət | Lazımdır? | İstifadə |
|---|---:|---|
| Node.js 18 və ya daha yeni | Bəli | Web serveri və testlər |
| `yt-dlp` | Bəli | YouTube, video/Reel və audio çıxarışı |
| `gallery-dl` | Bəli | Instagram/TikTok siyahıları, şəkillər, DP, Highlights və repostlar |
| `ffmpeg` | Bəli | Media çevirmələri, kəsmə, WhatsApp faylları |
| `ffprobe` | Bəli | Lokal fayl növü və media məlumatlarının yoxlanması |
| Python 3.10+ və Tkinter | Yalnız Desktop versiyası | Ayrı Python/Tkinter masaüstü tətbiqi |

Web tətbiqində npm dependency yoxdur; `npm install` tələb olunmur. `gallery-dl` quraşdırılması üçün Python/pip istifadə edilə bilər, lakin bu, Node.js dependency-si deyil.

## Quraşdırma və başlatma

### Linux və macOS

```bash
git clone https://github.com/n4dlr/Ultra-Media-Downloader.git
cd Ultra-Media-Downloader
chmod +x setup.sh start.sh
./setup.sh
./start.sh
```

`setup.sh` lazımi proqramları yoxlayır və web testlərini işə salır. Bəzi hallarda `yt-dlp` və ya `gallery-dl` quraşdırmasını təsdiqləməyi təklif edə bilər. Server standart olaraq `http://127.0.0.1:3000` ünvanında açılır.

Yükləmə qovluğu standart olaraq `~/Downloads/Ultra Media Downloader` olur. Əvvəldən `~/Downloads/YouTube Ultra` qovluğu varsa, tətbiq həmin qovluqdan istifadəni davam etdirir. Hədəf qovluğu UI-dan dəyişmək mümkündür.

Brauzerin avtomatik açılmasını söndürmək:

```bash
NO_OPEN=1 ./start.sh
```

### Windows

1. `setup.bat` faylını işə salın. Skript Node.js və media alətlərini yoxlayıb web testlərini başladır.
2. `start.bat` faylını işə salın.
3. Brauzerdə `http://127.0.0.1:3000` ünvanını açın.

### Əl ilə başlatma

```bash
cd web
npm start
```

Port və bind ünvanı `PORT` və `HOST` environment dəyişənləri ilə təyin edilə bilər:

```bash
PORT=3001 npm start
```

Tətbiqi şəxsi cihazda lokal istifadə üçün nəzərdə tutulub. `HOST`-u şəbəkəyə açmaq autentifikasiya və ya təhlükəsiz uzaqdan istifadə qurmur; cookie funksiyaları loopback olmayan bind ünvanında söndürülür.

## Instagram və TikTok sessiyası

1. UI-dakı rəsmi Instagram və ya TikTok login keçidini açıb həmin platformaya brauzerdə daxil olun.
2. Tətbiqə qayıdıb **Instagram / TikTok hesabına qoşul** bölməsində eyni brauzeri seçin. Alternativ olaraq öz `cookies.txt` faylınızın yolunu verin.
3. Profil linkini və istədiyiniz əməliyyatı seçin.

Tətbiqdə istifadəçi adı/parol forması yoxdur; parol tətbiqə ötürülmür və saxlanılmır. Seçilən browser cookie-si lokal `yt-dlp`/`gallery-dl` prosesinə istifadə üçün verilir. Cookie faylını paylaşmayın və repozitoriyaya əlavə etməyin.

> Avtomatlaşdırılmış sorğular platformanın 429 limitinə və ya təhlükəsizlik yoxlamasına səbəb ola bilər. Belə halda bir müddət gözləyin; tez-tez təkrar cəhd etməyin.

## Hesab arxivi və ZIP yükləmə

**Öz hesabımın arxivi** bölməsi Instagram və ya TikTok-un rəsmi data-exportundan çıxarılmış followers/following JSON fayllarını birbaşa brauzerdə oxuyur.

- ZIP-i əvvəlcə öz cihazınızda açın və uyğun JSON fayllarını seçin.
- Siyahıda axtarış, followers/following filtri, hesab seçimi və CSV/JSON ixrac mövcuddur. CSV/JSON ixracı brauzerdə hazırlanır; həmin fayllar serverə yüklənmir.
- Seçilmiş profillərin posts, repostlar və ya DP bölməsinə, Instagram profillərində isə Highlights bölməsinə baxıb uyğun media varsa yükləmə növbəsinə əlavə etmək olar. Bir dəfəlik profil seçimi 20 hesabla məhdud.
- Data-exportdan seçilmiş profilləri yükləmə sorğusu media işlərini növbəyə əlavə edir; **bu seçim öz-özlüyündə ZIP yaratmır**.
- ZIP lazımdırsa, əsas **Profil** görünüşündə media siyahısını alıb elementləri seçin və ZIP yükləmə əməliyyatını istifadə edin. Bu, tapılmış media elementlərini ZIP64 arxivinə yığır.

Arxiv oxuyucunun limitləri: bir JSON faylı maksimum 50 MB, seçilmiş faylların cəmi 150 MB, ümumilikdə 100.000 qeyd, maksimum 200 JSON faylı.

## WhatsApp üçün lokal fayl hazırlığı

WhatsApp rejimi yalnız lokal fayl hazırlayır. Hesaba qoşulma, mesajlaşma, avtomatik paylaşma və qeyri-rəsmi WhatsApp kitabxanaları yoxdur. Limitlər [web/config/whatsapp.json](web/config/whatsapp.json) faylında saxlanır.

### Status videosu

- Lokal video 1080×1920 (9:16) ölçüyə uyğunlaşdırılır: bulanıq fon, qara haşiyə və ya mərkəzdən kəsmə.
- Hissə müddəti UI-dan 5–90 saniyə seçilir; standart yuxarı limit 90 saniyədir.
- Fayllar `part_01.mp4`, `part_02.mp4` və s. adlanır. MP4/H.264/AAC, yuv420p və `+faststart` formatında hazırlanır.
- Hissələr ardıcıl vaxt aralıqlarından hazırlanır. Hər hissə 16 MB-dan kiçik olmalıdır; ölçüyə sığmadıqda tətbiq sıxmanı yenidən sınayır, yenə alınmasa aydın xəta verir. Daha qısa hissə müddəti seçin.

### Sticker və səs

- Şəkil → 512×512 statik WebP; maksimum ölçü 100 KB.
- Qısa video/GIF → 512×512 animasiyalı WebP; 10 saniyəyədək və 500 KB-dək. WebP encoder (`libwebp`) yoxdursa `/api/health` nəticəsində görünür.
- Audio və ya səsli video → mono OGG/Opus səsli mesaj faylı. Audio axını yoxdursa xəta qaytarılır.
- Sticker önizləməsi UI-da görünür. WhatsApp sticker paketinə əlavə etmək telefonda ayrıca edilir.

Bəzi çevirmələr vaxt apara bilər; eyni anda maksimum iki çevirmə aparılır. Lokal media `ffprobe` ilə yoxlanır. Upload-ların maksimum ölçüsü 500 MB-dır.

## Digər web imkanları

- **Video və profil:** platformaya uyğun media siyahısı, axtarış, element seçimi, səhifələmə və yükləmə növbəsi.
- **Yükləmə növbəsi:** proqres, sürət, qalan vaxt, pause/resume/cancel və uğursuz işlərə təkrar cəhd.
- **ZIP64:** seçilmiş yükləmələri arxiv kimi hazırlamaq və endirmək; uğursuz elementlər ayrılıqda görünür.
- **MP3:** onlayn mənbədən audio çıxarışı və lokal audio/video faylını MP3-ə çevirmə.
- **Vaxt aralığı:** URL yükləmələrində başlanğıc/son vaxtı; lokal fayllarda MP4 və ya MP3 hissəsi.
- **Subtitrlər:** əl ilə yaradılmış və avtomatik subtitr dilləri ayrıca göstərilir; SRT kimi saxlamaq və ya videoya əlavə etmək mümkündür. Subtitr tapılmırsa video yükləməsi davam edə bilər.
- **Yükləmə tarixçəsi:** istifadəçi data qovluğunda JSON Lines; axtarış, platforma filtri, qovluğu açmaq, təkrar cəhd və tarixçə qeydlərini media fayllarını silmədən təmizləmək.
- **Lokal çevirmə upload limiti:** maksimum 500 MB; faylın tipi təkcə uzantıya görə deyil, `ffprobe`-la yoxlanır.
- **UI:** Azərbaycan dili, tünd/açıq tema, responsiv tərtibat və keyboard ilə istifadə.

## API

API lokal web UI tərəfindən istifadə olunur. POST sorğularına mövcud `Host`/`Origin` yoxlamaları tətbiq edilir.

| Metod və yol | Təyinat |
|---|---|
| `GET /api/health` | Alətlərin, `libwebp` və cookie xüsusiyyətinin statusu |
| `GET /api/events` | Serverdən canlı SSE job/batch yeniləmələri |
| `GET /api/jobs` | Job və batch vəziyyəti |
| `POST /api/info` | URL media məlumatları |
| `POST /api/profile/list` | Profilin `posts`, `highlights`, `reposts` və ya `avatar` siyahısı |
| `POST /api/subtitles` | Manual və avtomatik subtitr dilləri |
| `POST /api/jobs` | Media işlərini növbəyə əlavə etmək; `zip` seçimi mövcuddur |
| `POST /api/convert` | Lokal upload-dan MP3 hazırlamaq |
| `POST /api/cut` | Lokal media-nı vaxt aralığına görə kəsmək |
| `POST /api/whatsapp/status` | Lokal videonu WhatsApp statusu üçün hazırlamaq |
| `POST /api/whatsapp/sticker` | Lokal WebP sticker hazırlamaq |
| `POST /api/whatsapp/voice` | Lokal OGG/Opus faylı hazırlamaq |
| `GET /api/history` | Tarixçəni axtarmaq və platformaya görə süzmək |
| `POST /api/history/clear` | Tarixçə qeydlərini təmizləmək |
| `POST /api/history/:id/retry` | Tarixçə işini növbəyə yenidən əlavə etmək |
| `GET /api/batches/:id/file` | Hazır ZIP64 faylını endirmək |
| `POST /api/batches/:id/retry` | Batch-də uğursuz işləri yenidən sınamaq |

## Məxfilik və təhlükəsizlik qeydləri

- Server loopback (`127.0.0.1`) ünvanında işləyir; `Host`/`Origin` yoxlamaları DNS rebinding və CSRF riskini azaltmaq üçün istifadə olunur.
- URL-lər platformaya görə allowlist ilə yoxlanır; istifadəçi tərəfindən verilən URL shell əmri kimi işlədilmir.
- Media alətləri `spawn` və `shell: false` ilə başladılır.
- Cookie funksiyaları yalnız loopback bind ünvanında aktivdir. Serveri şəbəkəyə açmaq onu çoxistifadəçili və ya qorunan servis etmir.
- Media fayllarının tarixçəsinə cookie yolu, cookie və ya token məlumatı yazılmır.
- Lokal çevirmə girişləri serverə fayl kimi yüklənir; faylın media axınları `ffprobe` ilə yoxlanır.
- Lokal çevirmə upload-ları axınla yazılır və 500 MB limitinə tabedir.
- Server WhatsApp hesabına bağlanmır və media-nı avtomatik paylaşmır.
- Yalnız hüququnuz olan və ya yükləməyə icazə aldığınız məzmunu istifadə edin; platformaların şərtlərinə və müəllif hüquqlarına əməl edin.

## Testlər və yoxlama statusu

Node.js web testləri:

```bash
cd web
npm test
```

Hazırkı web test suite 58 Node.js testindən ibarətdir. Media çevirmə testləri üçün `ffmpeg`, bəzi ZIP testləri üçün `unzip` lazımdır.

Python Desktop testləri (Desktop versiyası ayrı saxlanılır):

```bash
python -m unittest discover -s tests -v
```

CI workflow Node.js 18/20/22 və Ubuntu/Windows kombinasiyalarının hər birində web və Python testlərini işə salır. Workflow faylına [.github/workflows/ci.yml](.github/workflows/ci.yml) ünvanından baxın.

### Platformalarda canlı sınaq statusu

- Instagram login, gizli profil mediası, Highlights və repostlar: bu checkout-da canlı hesabla sınaqdan keçirilməyib.
- TikTok login, gizli profil və cavabdakı real məxfilik statusu sahəsi: bu checkout-da canlı hesabla sınaqdan keçirilməyib.
- TikTok Highlights və Instagram profilində bütün Stories-lərin siyahılanması/yüklənməsi funksiyası yoxdur.
- Lokal fixture, `ffmpeg` lavfi media və mock API testləri tətbiqin kod davranışını yoxlayır; platformanın canlı extractor-ının işlədiyini təsdiqləmir.

## Layihə strukturu

```text
Ultra-Media-Downloader/
├── setup.sh / start.sh
├── setup.bat / start.bat
├── web/
│   ├── server.js
│   ├── config/whatsapp.json
│   ├── lib/
│   │   ├── core.js
│   │   ├── jobs.js
│   │   ├── history.js
│   │   ├── whatsapp.js
│   │   ├── converter.js
│   │   ├── zip.js
│   │   └── providers/
│   ├── public/
│   │   ├── index.html
│   │   ├── app.js
│   │   └── account-export.js
│   └── test/
├── full_youtube_playlist_installer.py
├── core.py
└── tests/
```

Python/Tkinter Desktop versionu ayrıca legacy versiyadır; bu README yenilənməsi Desktop koduna dəyişiklik etmir.

## İstifadə qaydaları

Yükləmə hüququnuz olan media ilə istifadə edin. Başqasının məzmununu yükləmək, saxlamaq və paylaşmaq üçün həmin şəxsin və platformanın icazəsi lazım ola bilər. Cookie fayllarını məxfi saxlayın.
