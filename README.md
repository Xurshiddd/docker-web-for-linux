# Docker Dashboard

Docker Engine va Compose uchun bitta egali boshqaruv paneli. Panel Linux serverda bevosita systemd xizmati sifatida ishlaydi; Caddy HTTPS ulanishlarini qabul qiladi.

## Serverga o‘rnatish

Node.js 20+, Docker, tar, make, g++ va python3 kerak. Domen DNS yozuvini serverga yo‘naltiring, so‘ng loyiha katalogida:

```bash
sudo bash deploy/install.sh panel.example.com
sudo -u dockerdash env DATA_DIR=/var/lib/docker-dashboard node /opt/docker-dashboard/auth.js setup
sudo systemctl restart docker-dashboard
```

`deploy/Caddyfile.example` faylidan foydalanib domenni Caddy’da sozlang va Caddy’ni qayta yuklang. Tarmoq ekranida faqat 22, 80 va 443 portlarini oching; 3003 portini internetga ochmang. `/etc/docker-dashboard.env` da `PUBLIC_ORIGIN` haqiqiy HTTPS manzilga mos bo‘lsin. O‘rnatish skriptini yangilash uchun qayta ishga tushirish mumkin; mavjud sozlamalar saqlanadi.

Sozlash vaqtida login, kamida 12 belgili parol va authenticator ilovasidagi 2FA kodi kiritiladi. 2FA’ni yoqib qoldiring. Sozlamani o‘zgartirgach xizmatni qayta ishga tushiring. Sessiyalar xizmat qayta ishga tushganda tugaydi.

## Backuplar

Backuplar bo‘limida volume, ishlayotgan ma’lumotlar bazasi yoki Compose loyihasi uchun serverda backup yarating, kompyuteringizga yuklab oling va joy bo‘shatish uchun serverdagi nusxani o‘chiring. Loyiha arxividagi `manifest.json` muvaffaqiyatli, o‘tkazib yuborilgan va xatoli elementlarni ko‘rsatadi. Ma’lumotlar bazasi dump’i ishlayotgan bazaning oddiy volume nusxasidan izchilroq; tiklashni alohida tekshiring. Backup fayllari `/var/lib/docker-dashboard/backups` da saqlanadi; `BACKUP_DIR` orqali o‘zgartirish mumkin.

## Xavfsizlik

Docker socket’ga kirish host’da root vakolatiga teng. Panelni faqat ishonchli egasi ishlatsin, kuchli parol va 2FA qo‘llang, doim HTTPS ortida saqlang. Backup va loyiha fayllarida maxfiy ma’lumotlar bo‘lishi mumkin. Audit jurnali serverdagi ma’lumotlar katalogida saqlanadi. Docker context butun panelga ta’sir qiladi; masofaviy daemonlarda host bind yo‘llari daemon tomonida mavjud bo‘lishi kerak.

Mahalliy konteyner rejimi ham mavjud: `docker compose up -d --build`. Unda autentifikatsiyani alohida sozlash va oddiy HTTP uchun `COOKIE_SECURE=0` ni belgilash kerak; serverga tavsiya etilgan usul yuqoridagi systemd o‘rnatishidir.
