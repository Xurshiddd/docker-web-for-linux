# Server Panel

Server Panel — bitta egasi uchun Linux server va Docker boshqaruv paneli. Node.js 20 yoki yangiroq versiyada systemd xizmati sifatida ishlaydi; Caddy HTTPS ulanishlarini qabul qiladi. Docker Engine va Compose kerak.

## Imkoniyatlar

- **Umumiy:** konteynerlar holati, resurslar tarixi, hodisalar, server va backuplar haqida qisqacha ma’lumot.
- **Server:** CPU, RAM, disk, tarmoq, harorat, jarayonlar va portlar monitoringi, tarix va server terminali.
- **Xavfsizlik:** SSH kirishlari, fail2ban, UFW, foydalanuvchilar va SSH kalitlari, tizim yangilanishlari.
- **Ogohlantirishlar:** hodisalar, qoidalar, Telegram xabarlari, HTTP uptime va SSL tekshiruvlari, sokin vaqt.
- **Xizmatlar va loglar:** systemd xizmatlari va taymerlari, journal qidiruvi, filtrlash va yuklab olish.
- **Docker:** Compose loyihalari, konteynerlar, image, tarmoq va volume’larni ko‘rish va boshqarish; konteyner loglari va terminali.
- **Backuplar:** volume, ishlayotgan ma’lumotlar bazasi va Compose loyihasi nusxalari, yuklab olish, tiklash, jadvallar va saqlash qoidalari.

## Xavfsizlik

Audit API `/api/audit?username=login` yozuvlarni foydalanuvchi nomi bo‘yicha filtrlaydi. Ruxsatlar jadvali `permissions.js` da.

Panelga login va parol bilan kiriladi; Authenticator kodi ham talab qilinadi. Xavfli server amallari uchun 10 daqiqalik sudo rejimi qayta tasdiqlashni talab qiladi. O‘zgartirish so‘rovlarining Origin manzili tekshiriladi, muhim amallar audit jurnaliga yoziladi. Sessiyalar xizmat qayta ishga tushganda tugaydi.

`dockerdash` foydalanuvchisi `docker` guruhida ishlaydi. Docker socket’iga kirish host’dagi root huquqiga teng: panelni faqat ishonchli egasi ishlatsin, kuchli parol va 2FA qo‘llasin, HTTPS ortida saqlasin. Backup va loyiha fayllarida maxfiy ma’lumotlar bo‘lishi mumkin. Host amallari Docker orqali bajariladi.

## HTTP himoyasi va IP cheklovi

Javoblarda qat’iy CSP va boshqa xavfsizlik sarlavhalari qo‘llanadi; HTTPS uchun HSTS yoqiladi. `ALLOWED_IPS` orqali IP yoki CIDR manzillarini vergul bilan ko‘rsating. Bo‘sh qiymat barcha manzillarga ruxsat beradi; `/api/health` cheklovdan mustasno. `TRUST_PROXY=1` bo‘lsa, `TRUSTED_PROXIES` ro‘yxatidagi proxylar orqali X-Forwarded-For zanjiri o‘ngdan tekshiriladi. Faqat haqiqatan ishonchli proxylarni kiriting; noto‘g‘ri IP yoki CIDR konfiguratsiyasi xizmat ishga tushishini to‘xtatadi.

## Ubuntu yoki Debian serverga o‘rnatish

1. Domenning DNS yozuvini server IP manziliga yo‘naltiring. Docker Engine va Compose, Node.js 20+, npm, tar, make, g++, python3, curl, git va Caddy o‘rnating. Node tizim foydalanuvchisi uchun ochiq joyda bo‘lsin.
2. Loyiha manbasini serverga oling va loyiha katalogida ishga tushiring:

   ```bash
   sudo bash deploy/install.sh panel.example.com
   sudo -u dockerdash env DATA_DIR=/var/lib/docker-dashboard node /opt/docker-dashboard/auth.js setup
   sudo systemctl restart docker-dashboard
   ```

   Sozlashda login, kamida 12 belgili parol va authenticator ilovasi uchun 2FA sozlamalarini kiriting. Keyin HTTPS manzilida panelga kiring. Skript xizmatni `/opt/docker-dashboard` ga o‘rnatadi, kerakli Docker image’larni yuklaydi va xizmatni ishga tushiradi.
3. `deploy/Caddyfile.example` asosida Caddy konfiguratsiyasini tuzing: domenni almashtiring va `127.0.0.1:3003` ga yo‘naltiring. Caddy’ni qayta yuklang. `/etc/docker-dashboard.env` dagi `PUBLIC_ORIGIN` haqiqiy HTTPS manzilga mos bo‘lsin. Tarmoq ekranida SSH, 80 va 443 portlarini oching; 3003 portini internetga ochmang.

O‘rnatish skripti mavjud muhit faylini saqlaydi. Sozlamalar o‘zgarsa xizmatni qayta ishga tushiring.

## Yangilash

`deploy/update.sh` root sifatida ishlaydi va `APP_DIR` dagi Git ishchi nusxasida `git pull --ff-only` bajaradi. Standart katalog `/opt/docker-dashboard`; u Git ishchi nusxasi bo‘lishi kerak. O‘rnatish skripti boshqa katalogdan nusxalaganda `.git` ni ko‘chirmaydi, shuning uchun bunday o‘rnatishda avval yangilash uchun Git ishchi nusxasini tayyorlang yoki yangi manbadan o‘rnatish skriptini qayta ishga tushiring.

```bash
sudo bash /opt/docker-dashboard/deploy/update.sh
```

Skript zarur bo‘lsa `npm ci` bajaradi, JavaScript sintaksisini va qayta ishga tushgandan keyin xizmat holatini tekshiradi.

## Backuplar

Backuplar bo‘limida nusxa yarating → kompyuterga yuklab oling → kerak bo‘lmasa serverdagi nusxani o‘chiring. Volume, ishlayotgan ma’lumotlar bazasi yoki Compose loyihasini tanlash mumkin. Loyiha arxividagi `manifest.json` natijalarni ko‘rsatadi. Ma’lumotlar bazasi dump’i oddiy volume nusxasidan izchilroq bo‘lishi mumkin; tiklashni alohida tekshiring.

Jadvallar soatlik, kunlik, haftalik yoki oylik ishlaydi va serverning mahalliy vaqtidan foydalanadi. Har bir jadval uchun saqlanadigan nusxalar soni belgilanadi; muvaffaqiyatli backupdan keyin ortiqcha eski nusxalar yuklab olinmagan bo‘lsa ham o‘chirilishi mumkin. Saqlash sozlamalarida yuklab olingan fayllarning yoshi, umumiy hajm chegarasi va yuklab olinmagan fayllarni hajm chegarasida o‘chirish ruxsatini sozlash mumkin. Har bir manbaning so‘nggi 24 soatdagi yagona nusxasi avtomatik tozalashdan himoyalangan. Standart katalog `/var/lib/docker-dashboard/backups`.

## Tashqi backup uchun tayyorgarlik

S3 va SFTP manzillari `/api/offsite/targets` orqali boshqariladi; maxfiy maydonlar API javoblarida ko‘rsatilmaydi. Jadvalga `offsite: {"targets": ["manzil-id"]}` qo‘shilsa, muvaffaqiyatli backup navbat orqali yuboriladi va manzilning `keepLast` qoidasiga ko‘ra eski panel backuplari tozalanadi. Holat va oxirgi 50 natija `/api/offsite/status` da mavjud. Rclone Docker image ishlatadi; Docker daemon uchun backup katalogi hostda mavjud bo‘lishi kerak. Yuklab olish mavjud faylni almashtirmaydi.

## Telegram

Ogohlantirishlar → Sozlamalar bo‘limida ko‘rsatilgan tartibda `@BotFather` orqali bot yarating, unga `/start` yuboring, tokenni saqlang va chatni aniqlang. Chat ID ni saqlab, xabarlarni yoqing va sinov xabari yuboring. Shu bo‘limda qoidalar va sokin vaqt sozlanadi.

## Muhit o‘zgaruvchilari

| O‘zgaruvchi | Standart qiymat va vazifasi |
| --- | --- |
| `HOST` | `127.0.0.1` — tinglash manzili |
| `PORT` | `3003` — panel porti |
| `PUBLIC_ORIGIN` | Ruxsat etilgan tashqi Origin manzillari, vergul bilan ajratiladi |
| `TRUST_PROXY` | `1` Caddy ortida proxy ma’lumotlariga ishonadi; standartda o‘chiq |
| `ALLOWED_IPS` | Ruxsat etilgan IPv4/IPv6 va CIDR ro‘yxati; bo‘sh bo‘lsa cheklov yo‘q |
| `TRUSTED_PROXIES` | Ishonchli proxy IP/CIDR ro‘yxati; standart `127.0.0.1,::1,172.16.0.0/12` |
| `COOKIE_SECURE` | Standartda yoqilgan; `0` faqat mahalliy HTTP uchun |
| `DATA_DIR` | Standartda loyiha ichidagi `data`; xizmatda `/var/lib/docker-dashboard` |
| `BACKUP_DIR` | Standartda `DATA_DIR/backups` |
| `PROJECTS_ROOT` | Standartda loyiha ichidagi `projects`; Compose loyihalari katalogi |
| `DOCKER_CONFIG` | Docker CLI konfiguratsiyasi katalogi |
| `DOCKER_CONTEXT` | Tanlangan Docker context; standart `default` |
| `HOME` | Docker CLI kabi jarayonlar uchun uy katalogi |
| `TELEGRAM_API_BASE` | Telegram API manzili; standart `https://api.telegram.org` |
| `APP_DIR` | Faqat yangilash skripti uchun; standart `/opt/docker-dashboard` |

Xizmat sozlamalari `/etc/docker-dashboard.env` faylida. Docker context butun panelga ta’sir qiladi; masofaviy daemon uchun host bind yo‘llari daemon tomonida mavjud bo‘lishi kerak.

## Muammolarni aniqlash

```bash
sudo systemctl status docker-dashboard
sudo journalctl -u docker-dashboard -n 100 --no-pager
curl http://127.0.0.1:3003/api/health
```

Xizmat ishga tushmasa Node versiyasi, Docker ishlashi, `dockerdash` ning Docker guruhiga a’zoligi va katalog huquqlarini tekshiring. HTTPS ishlamasa DNS, Caddy konfiguratsiyasi va 80/443 portlarini tekshiring. Kirish sozlanmagan bo‘lsa yuqoridagi `node auth.js setup` buyrug‘ini bajaring.

Backuplar → **Tashqi saqlash** bo‘limida S3 yoki SFTP manzillarini boshqarish, ulanishni tekshirish, masofadagi fayllarni ko‘rish va serverga yuklab olish mumkin. Lokal fayllarni tanlangan manzilga yuboring yoki jadvalning **Tashqi nusxa** maydonida avtomatik yuborishni yoqing. Navbat panelida transferlar va xatolar ko‘rsatiladi; manzil sozlamalarini o‘zgartirish uchun sudo tasdig‘i talab qilinadi.

## API integratsiya testlari

`npm test` HTTP API testlarini ham bajaradi. Testlar vaqtinchalik ma’lumotlar katalogi va chaqiruvlarni yozib oladigan soxta Docker yordamida ishlaydi; haqiqiy Docker yoki host buyruqlariga murojaat qilmaydi. Lokal port ochish taqiqlangan muhitda bu testlar o‘tkazib yuboriladi.

`SUDO_DURATION_MS` sudo rejimi muddatini millisekundlarda qisqartirishi mumkin; standart va eng katta qiymat 600000 (10 daqiqa).

## Image yangilanishlari

Ishlayotgan konteynerlarning registry manifest digestlari lokal RepoDigest bilan solishtiriladi. Umumiy sahifada natijalar va qo‘lda tekshirish tugmasi mavjud; konteynerlar ro‘yxatida holat, xato sababi va yangilash amali ko‘rsatiladi. Compose xizmatini yangilash pull va up bajaradi; boshqa konteynerlarda image tortilgach konteynerni qo‘lda qayta yaratish kerak. Bu amallar sudo tasdig‘ini talab qiladi. Ogohlantirishlar sozlamalarida image yangilanishi qoidasi sukutda o‘chiq. `IMAGE_UPDATE_INTERVAL_MS` fon tekshiruvi oralig‘ini millisekundlarda belgilaydi (standart 21600000, kamida 60000).

## Spidometrlar

Umumiy va Server sahifalarida CPU, RAM, asosiy disk va mavjud harorat spidometrlarda ko‘rinadi. Serverda yuklama va so‘nggi bir soatga moslanadigan tarmoq tezligi, resurslar tarixida esa tanlangan konteynerlarning joriy CPU va RAM sarfi ko‘rsatiladi. RAM shkalasi serverning umumiy xotirasiga nisbatan; rangli zonalar mavjud yoqilgan ogohlantirish chegaralaridan foydalanadi.

## Konteyner resurs chegaralari

Konteyner tafsilotlaridagi **Resurslar** bo‘limida CPU, xotira, xotira va swap jami hamda qayta ishga tushirish siyosatini ko‘rish va o‘zgartirish mumkin. Xotira baytlarda kiritiladi; 0 chegarasiz xotira yoki standart swap qiymatini, swap uchun -1 esa cheksiz qiymatni bildiradi. O‘zgartirish sudo tasdig‘ini talab qiladi va audit jurnaliga yoziladi. Compose konteyneri qayta yaratilganda Compose faylidagi sozlamalar qaytadi.

## Nginx virtual hostlari

SSL parametrlari bilan yaratilgan Nginx shabloni HTTP so‘rovlarini HTTPS’ga yo‘naltiradi; ACME challenge yo‘li HTTP orqali ochiq qoladi.

`NGINX_MODE=docker` yoki `host` bo‘lsa, Nginx menyusida virtual hostlarni ko‘rish, yaratish va tahrirlash mumkin; standart `off`. `NGINX_CONTAINER` standartda `nginx`, `NGINX_CONF_DIR` va `NGINX_CONF_DIR_IN_CONTAINER` standartda `/etc/nginx/conf.d`, `CERTBOT_WEBROOT` esa `/var/www/certbot`. Masalan, konteynerga ulangan host katalogi uchun `NGINX_CONF_DIR=/opt/nginx/conf.d` kiriting. Docker rejimida konteyner ichidagi konfiguratsiya katalogi shu host katalogiga ulangan bo‘lishi kerak. ACME webroot ham Nginx va certbot uchun bir xil fayllarga ulangan bo‘lsin. O‘zgartirishlar sudo tasdig‘i bilan tekshiriladi, xato bo‘lsa avvalgi fayl tiklanadi; eski nusxalar konfiguratsiya katalogidagi yashirin `.dashboard-backup-*` fayllarda saqlanadi (oxirgi 20 tasi). Hostda `python3` kerak. Yangi vhost faqat HTTP bilan yaratiladi; konteynerlar bir tarmoqda bo‘lishi kerak.

## SSL sertifikatlari API

`/api/certs` sertifikatlarni, vhost bog‘lanishlarini va avtomatik yangilash holatini ko‘rsatadi. `/api/certs/issue`, `/renew` va `/delete` POST amallari sudo tasdig‘ini talab qiladi; sertifikat olish fon vazifasi holati `/api/certs/jobs/:id` orqali olinadi. Domen DNS yozuvlari serverga yo‘naltirilgan va HTTP 80-portdagi ACME challenge ochiq bo‘lishi kerak. Sertifikat olingach vhost shabloni qayta yaratiladi; qo‘lda qo‘shilgan boshqa direktivalar saqlanmaydi.

`LETSENCRYPT_DIR` host sertifikat katalogi (standart `/etc/letsencrypt`), `CERTBOT_WEBROOT` host ACME katalogi (standart `/var/www/certbot`), `CERTBOT_EMAIL` standart email, `CERTBOT_IMAGE` esa standart `certbot/certbot:v3.1.0`. Docker rejimida Nginx konteyneriga host sertifikat katalogini `/etc/letsencrypt` sifatida ulang; boshqa konteyner yo‘li `NGINX_LETSENCRYPT_DIR_IN_CONTAINER` bilan belgilanadi. ACME webroot ham Nginx va certbot uchun bir xil fayllarga ulangan bo‘lsin. Host certbot timer yoki cron mavjud bo‘lsa panel avtomatik yangilamaydi; aks holda `CERT_AUTO_RENEW=0` bilan panel jadvalini o‘chirish mumkin. Panel kuniga bir marta 30 kundan kam qolgan sertifikatlarni tekshiradi.

Nginx → **Sertifikatlar** bo‘limida sertifikat olish, sinovdan o‘tkazish, yangilash va foydalanilmayotgan sertifikatlarni o‘chirish mumkin. Jarayon logi dialogda ko‘rinadi; muvaffaqiyatli olishdan keyin HTTPS SSL monitorini qo‘shish taklif etiladi. `CERTBOT_EMAIL` kiritilgan bo‘lsa, olish formasida oldindan ko‘rsatiladi.

## Fayl menejeri API

`/api/files/list`, `/read`, `/count`, `/download` va `/archive` GET so‘rovlarida `path` mutlaq normalizatsiya qilingan host yo‘lidir. Ro‘yxat 2000 element bilan cheklanadi va `truncated` holatini qaytaradi. `/read` matn va `mtimeNs` hamda `size` qaytaradi; `/save` POST so‘rovida ular `version` obyektida yuborilib, tashqi o‘zgarish 409 xatosini beradi. `/mkdir`, `/rename`, `/copy`, `/chmod`, `/chown`, `/delete` va `/save` JSON POST qabul qiladi; yo‘l `path`, yangi manzil `target`, huquqlar `mode` (oktal satr), egasi `uid` va `gid` (sonlar) bilan beriladi. `/upload?path=...` xom POST tanasini va `Content-Length` sarlavhasini talab qiladi. Yuklash chegarasi `FILE_UPLOAD_LIMIT` bayt bilan belgilanadi (standart 1 GB). Yozish amallari sudo rejimi talab qiladi; barcha amallar auditga yoziladi. Fayllar menyusida kataloglarni ko‘rish, matnni tahrirlash, fayllarni yuklash va yuklab olish, huquqlarni boshqarish mumkin. Volume oynasidan uning host ulash nuqtasini fayl menejerida ochish mumkin. Yuklashda bir xil nomli fayl almashtiriladi; katalog arxiv sifatida yuklab olinadi.

## Cron muharriri

Xizmatlar → Cron tizim crontablari, foydalanuvchi vazifalari va davriy skriptlarni ko‘rsatadi. Foydalanuvchi crontablarini tahrirlash va vazifani qo‘lda ishga tushirish sudo rejimini talab qiladi; avvalgi crontablar `DATA_DIR/cron-backups` ichida saqlanadi. Keyingi vaqtlar panel serverining mahalliy vaqtida hisoblanadi; `@reboot` uchun aniq vaqt mavjud emas. Hostda `python3`, `crontab` va `runuser` kerak.

## Email va webhook ogohlantirishlari

Ogohlantirishlar sozlamalarida Telegram, SMTP email va webhook kanallarini yoqing va har bir qoida uchun kanallarni tanlang. Email SSL/TLS yoki STARTTLS va PLAIN/LOGIN autentifikatsiyasini qo‘llaydi; bir nechta qabul qiluvchi vergul bilan ajratiladi. Sertifikat tekshiruvini o‘chirish xavfsizlikni kamaytiradi. Webhook HTTPS talab qiladi (lokal HTTP bundan mustasno); JSON, Slack va Discord formatlari mavjud. Maxfiy kalit berilsa `X-Signature` sarlavhasida tana uchun HMAC-SHA256 yuboriladi. Sozlamalarni saqlash sudo tasdig‘ini talab qiladi, parol va kalit API javobida qaytarilmaydi. Sinovdan oldin sozlamalarni saqlang.

## Panel hisoblari

Hisoblar `DATA_DIR/users.json` faylida saqlanadi; eski `auth.json` birinchi ishga tushishda admin hisobiga ko‘chiriladi va `auth.json.migrated` nusxasi saqlanadi. Rollar: `admin`, `operator`, `viewer`. Har bir hisob uchun 2FA majburiy. Taklif havolasi 24 soat amal qiladi va bir marta ishlatiladi; havolani faqat ishonchli kanal orqali yuboring. `PUBLIC_ORIGIN` taklif havolasining asosiy manzilini belgilaydi. Taklif havolasi orqali foydalanuvchi parolini va 2FA kalitini sozlaydi.

Birinchi hisob `node auth.js setup` bilan yaratiladi. Keyingi hisoblar `node auth.js add-user LOGIN ROLE` orqali qo‘shiladi. `list-users`, `set-role LOGIN ROLE`, `disable LOGIN`, `enable LOGIN`, `reset-password LOGIN`, `reset-2fa LOGIN` buyruqlari mavjud. API orqali hisoblarni boshqarish faqat sudo rejimidagi admin uchun ochiq. Rol yoki blok holati keyingi so‘rovda darhol tekshiriladi.

## Hisoblar interfeysi

Hisob menyusidagi **Foydalanuvchilar** orqali admin sudo tasdig‘i bilan hisob yaratadi va bir martalik taklif havolasini nusxalaydi, rollar va sessiyalarni boshqaradi. **Profil** sahifasida har bir foydalanuvchi parolini o‘zgartirishi va sessiyalarini ko‘rishi mumkin. Audit jurnalini login bo‘yicha filtrlash mumkin. Menyular serverdagi rol ruxsatlariga mos ko‘rsatiladi.

## API

Cookie sessiyasi bilan sudo rejimini yoqib, `POST /api/tokens` ga `{"name":"Integratsiya","days":90,"scope":"read"}` yuboring. `days` 30, 90, 365 yoki cheksiz muddat uchun `null`; `scope` esa `read` yoki foydalanuvchining joriy rolidan foydalanadigan `role`. Token faqat yaratilganda bir marta ko‘rsatiladi. `GET /api/tokens` tokenlarni ko‘rsatadi, `DELETE /api/tokens/:id` tokenni bekor qiladi; admin `GET /api/tokens?all=1` orqali hammasini ko‘radi.

```bash
curl -H "Authorization: Bearer ddp_..." https://panel/api/status
curl -X POST -H "Authorization: Bearer ddp_..." https://panel/api/containers/CONTAINER_ID/restart
```

Asosiy yo‘llar: `GET /api/status`, `POST /api/containers/:id/start`, `/stop`, `/restart`, `GET /api/containers/:id/logs`, `/api/backups`, `/api/host/summary`. Ruxsatlar egasining joriy roliga bog‘liq; `read` token faqat GET va HEAD so‘rovlarini bajaradi. Tokenlar sudo talab qiluvchi amallar, autentifikatsiya, foydalanuvchilar va tokenlarni boshqarish, fayl menejeri (`/api/files`) hamda WebSocket oqimlari uchun ishlamaydi.

## API tokenlar interfeysi

**Profil** oynasida token yaratish, holati va oxirgi foydalanilishini ko‘rish yoki tokenni bekor qilish mumkin. Yaratilgan maxfiy token faqat bir marta ko‘rsatiladi; uni shu payt nusxalang. Admin **Foydalanuvchilar** oynasida barcha foydalanuvchilarning tokenlarini ko‘rishi va bekor qilishi mumkin.
