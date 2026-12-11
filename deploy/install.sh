#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo 'Skriptni root sifatida ishga tushiring' >&2; exit 1; fi
DOMAIN=${1:-}
if [[ ! $DOMAIN =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]; then echo 'Domenni kiriting: install.sh panel.example.com' >&2; exit 1; fi
for cmd in node npm docker tar make g++ python3; do command -v "$cmd" >/dev/null || { echo "$cmd topilmadi" >&2; exit 1; }; done
NODE=$(readlink -f "$(command -v node)")
case "$NODE" in /root/*|/home/*) echo "Node.js $NODE da: dockerdash foydalanuvchisi uni ishlata olmaydi. Node.js’ni tizimga (masalan, NodeSource apt) o‘rnating" >&2; exit 1;; esac
if (( $(node -p 'Number(process.versions.node.split(".")[0])') < 20 )); then echo 'Node.js 20 yoki yangiroq kerak' >&2; exit 1; fi
getent group docker >/dev/null || groupadd --system docker
id dockerdash >/dev/null 2>&1 || useradd --system --user-group --home-dir /var/lib/docker-dashboard --shell /usr/sbin/nologin dockerdash
usermod -aG docker dockerdash
SRC=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p /opt/docker-dashboard
if [[ $SRC != /opt/docker-dashboard ]]; then tar -C "$SRC" --exclude=./.git --exclude=./node_modules --exclude=./data --exclude=./projects -cf - . | tar -C /opt/docker-dashboard -xf -; fi
cd /opt/docker-dashboard
npm ci --omit=dev
install -d -m 0700 -o dockerdash -g dockerdash /var/lib/docker-dashboard /var/lib/docker-dashboard/projects /var/lib/docker-dashboard/docker-config
if [[ ! -e /etc/docker-dashboard.env ]]; then sed "s|https://panel.example.com|https://$DOMAIN|" deploy/docker-dashboard.env.example > /etc/docker-dashboard.env; chown root:dockerdash /etc/docker-dashboard.env; chmod 0640 /etc/docker-dashboard.env; fi
sed "s|ExecStart=/usr/bin/node |ExecStart=$NODE |" deploy/docker-dashboard.service > /etc/systemd/system/docker-dashboard.service
systemctl daemon-reload
systemctl enable docker-dashboard
docker pull alpine:3.21
docker pull python:3.12-alpine
if ! systemctl restart docker-dashboard; then
  journalctl -u docker-dashboard -n 50 --no-pager >&2 || true
  exit 1
fi
health_port=${PORT:-$(sed -n 's/^PORT=//p' /etc/docker-dashboard.env | tail -n 1)}
health_port=${health_port:-3003}
health_host=$(sed -n 's/^HOST=//p' /etc/docker-dashboard.env 2>/dev/null | tail -n 1)
health_host=${health_host:-127.0.0.1}
healthy=0
for ((i=0; i<20; i++)); do
  if curl -fsS --max-time 1 "http://${health_host}:${health_port}/api/health" >/dev/null; then healthy=1; break; fi
  sleep 1
done
if (( ! healthy )); then
  echo 'Xizmat ishga tushmadi' >&2
  journalctl -u docker-dashboard -n 50 --no-pager >&2 || true
  exit 1
fi
cat <<MSG
Keyingi qadamlar:
  sudo -u dockerdash env DATA_DIR=/var/lib/docker-dashboard node /opt/docker-dashboard/auth.js setup
  systemctl restart docker-dashboard
Caddy uchun deploy/Caddyfile.example faylida domenni $DOMAIN ga almashtiring.
Tarmoq ekranida faqat 22, 80 va 443 portlarini oching.
MSG
