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
| 7 | Ogohlantirishlar: Telegram bot, uptime va SSL tekshiruvlari, ogohlantirish qoidalari | ⏳ |
| 8 | Jadval bo'yicha backuplar va eski nusxalarni avtomatik tozalash | ⏳ |
| 9 | Hujjatlar, `install.sh` yangilanishi, to'liq qayta sinov | ⏳ |
