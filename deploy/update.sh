#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo 'Skriptni root sifatida ishga tushiring' >&2; exit 1; fi
APP_DIR=${APP_DIR:-/opt/docker-dashboard}
fail() { echo 'Yangilash amalga oshmadi' >&2; journalctl -u docker-dashboard -n 50 --no-pager >&2 || true; }
trap fail ERR
before=$(sha256sum "$APP_DIR/package-lock.json" | cut -d ' ' -f 1)
git -C "$APP_DIR" pull --ff-only
after=$(sha256sum "$APP_DIR/package-lock.json" | cut -d ' ' -f 1)
if [[ $before != "$after" ]]; then (cd "$APP_DIR" && npm ci --omit=dev); fi
for file in "$APP_DIR"/*.js; do node --check "$file"; done
health_port=${PORT:-$(sed -n 's/^PORT=//p' /etc/docker-dashboard.env 2>/dev/null | tail -n 1)}
health_port=${health_port:-3003}
health_host=$(sed -n 's/^HOST=//p' /etc/docker-dashboard.env 2>/dev/null | tail -n 1)
health_host=${health_host:-127.0.0.1}
systemctl restart docker-dashboard
for ((i=0; i<20; i++)); do
  if curl -fsS --max-time 1 "http://${health_host}:${health_port}/api/health" >/dev/null; then exit 0; fi
  sleep 1
done
false
