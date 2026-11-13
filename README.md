# Docker Dashboard v2.0

Linux uchun mahalliy Docker boshqaruv paneli. Docker Engine va Compose kerak.

```bash
mkdir -p "$HOME/.docker/contexts"
docker compose up -d --build
```

Panel: http://localhost:3003. Konteyner faqat `127.0.0.1:3003` manzilida e’lon qilinadi. Docker socket o‘rnatilganligi sababli panel Docker daemon ustidan to‘liq vakolatga ega. Panelda alohida login yoki foydalanuvchi rollari yo‘q; uni umumiy yoki internetga ochiq tarmoqqa chiqarmang.

Loyihalar, konteynerlar, image, volume va tarmoqlarni ko‘rish va boshqarish, terminal va loglardan foydalanish, CPU/RAM tarixi va bildirishnomalarni ko‘rish mumkin. Compose YAML orqali loyiha yaratish va panel orqali yaratilgan loyihalarning YAML fayllarini o‘zgartirish mumkin. Ular `projects/` ichida saqlanadi. Konteyner yaratish oynasi image, port, volume, environment va tarmoqni qabul qiladi.

Volume fayllari dastlabki uch darajagacha ko‘riladi, `.tar.gz` backup olinadi va faqat bo‘sh volume’ga tiklanadi. Tiklash uchun arxiv 100 MB dan, ochilgan fayllar 1 GB dan katta bo‘lmasligi kerak; symlink va maxsus fayllar qabul qilinmaydi. Backup/browse uchun `alpine:3.21` image’i kerak.

Docker context tanlovi konteynerga o‘qish uchun ulangan `~/.docker/contexts` dagi mavjud context’lardan foydalanadi. SSH context uchun qo‘shimcha SSH dasturi va kalit sozlamalari kerak bo‘lishi mumkin. Context butun panelga ta’sir qiladi va panel qayta ishga tushganda default holatga qaytadi. Masofaviy daemonlarda Compose’ning mahalliy bind mount yo‘llari va volume yordamchilari daemon tomonida ham mavjud bo‘lishi kerak; ular tekshirilmagan.

CPU va RAM namunalari 15 soniyada olinadi; oxirgi 240 ta namuna va 200 ta hodisa dastur xotirasida saqlanadi. Brauzer bildirishnomalari sahifa ochiq va ruxsat berilgan paytda ishlaydi. Sevimlilar va ko‘rinish sozlamalari brauzerda saqlanadi.

Panelni to‘xtatish: `docker compose stop`. Yangi o‘zgarishlardan keyin: `docker compose up -d --build`.
