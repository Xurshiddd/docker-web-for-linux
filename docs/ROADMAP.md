# Docker Dashboard → Server paneli: reja

Har bir bosqichni Codex yozadi. Claude kodni o'qiydi, kompyuterda sinaydi va yaxshi bo'lsa commit qiladi. Holat har bosqichdan keyin shu yerda yangilanadi.

## Asosiy qarorlar

- **Arxitektura A:** panel serverda `dockerdash` nomli systemd xizmati sifatida ishlaydi. Oldida Caddy HTTPS'ni ta'minlaydi.
- **Host'dagi amallar** (systemd, journal, firewall, terminal) Docker orqali bajariladi: `docker run --privileged --pid=host --network=host -v /:/host alpine chroot /host ...`. Docker socket'iga kirish baribir root'ga teng, shuning uchun qo'shimcha sudo huquqi berilmaydi. Hamma host buyruqlari bitta `hostexec.js` modulidan o'tadi va audit jurnaliga yoziladi.
- **Xavfli amallar** (host terminali, firewall qoidalari, tizimni yangilash, xizmatni to'xtatish) uchun "sudo rejimi" bor: 2FA kodi qayta so'raladi va 10 daqiqa amal qiladi.
- **npm paketlari qo'shilmaydi.** Ma'lumotlar `DATA_DIR` ichida JSON/JSONL fayllarda saqlanadi.

## Bosqichlar

| # | Bosqich | Holat |
|---|---------|-------|
| 1 | Login, 2FA, audit, backuplar, serverga o'rnatish | ✅ `fd5fb7a` |
| 2 | Ikki bosqichli login (6 katak), Umumiy sahifa, dialoglar, mobil menyu | ✅ `b16ccb6` |
| 3 | Vizual sayqal: SVG ikonkalar, ixcham mobil header, skeleton, ranglar | ✅ |
| 4 | Server monitoringi: CPU, RAM, disk, tarmoq, load, harorat, jarayonlar, portlar, 7 kunlik tarix | ✅ |
| 5 | Server boshqaruvi: systemd xizmatlari, journal loglari, host terminali, sudo rejimi, panel sessiyalari | ✅ |
| 6 | Xavfsizlik: SSH urinishlari, fail2ban, UFW qoidalari, foydalanuvchilar va SSH kalitlari, yangilanishlar | ✅ |
| 7 | Ogohlantirishlar: Telegram bot, uptime va SSL tekshiruvlari, ogohlantirish qoidalari | ✅ |
| 8 | Jadval bo'yicha backuplar va eski nusxalarni avtomatik tozalash | ✅ |
| 9 | Hujjatlar, `install.sh` yangilanishi, to'liq qayta sinov | ✅ |

## 2-bosqich: kuchaytirish va yangi imkoniyatlar (`improvements` branch)

| # | Vazifa | Holat |
|---|--------|-------|
| 1 | CSP, HSTS, ALLOWED_IPS, ishonchli proxy | ✅ `694c225` |
| 2 | Tashqi backup (S3/SFTP, rclone) | ✅ `e7c5265`, `65591d8` |
| 3 | API integratsiya testlari | ✅ `5577e07` |
| 4 | Image yangilanishlari, konteyner resurs chegaralari | ✅ `cf6cfd3`, `bff76c2` |
| 5 | Nginx virtual hostlar | ✅ `d618cee` |
| 6 | SSL sertifikatlari (certbot) | ✅ `f7bf1d8`, `2a330e4` |
| 7 | Fayl menejeri | ✅ `8fb585d`, `def5c84` |
| 8 | Cron muharriri | ✅ `68f7672` |
| 9 | Email va webhook ogohlantirishlari | ✅ `3b627b5` |
| 10 | Ko'p foydalanuvchi va rollar (admin/operator/viewer), takliflar | ✅ `26b6c11`, `a417349`, `c3dcc27` |
| 11 | API tokenlar | ✅ `f60468b`, `0de59e7` |
| 12 | Spidometr ko'rinishidagi ko'rsatkichlar | ✅ `2e01bc8` |

Jonli sinalmaganlar: haqiqiy Let's Encrypt sertifikat olish (ochiq domen kerak), cron yozish (foydalanuvchi crontabini o'zgartirmaslik uchun), haqiqiy SMTP/S3. Nginx, fayl menejeri va cron uchun host'da python3 kerak.
