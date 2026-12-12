'use strict';
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto'),
  http = require('http'),
  https = require('https');
function statusRange(s) {
  const m = typeof s === 'string' && s.match(/^([1-5]\d\d)-([1-5]\d\d)$/);
  if (!m || +m[1] > +m[2]) throw Error('Status oralig‘i noto‘g‘ri');
  return [+m[1], +m[2]];
}
function validate(b) {
  if (
    !b ||
    typeof b !== 'object' ||
    Array.isArray(b) ||
    Object.keys(b).some(
      k => !['name', 'url', 'method', 'interval', 'timeout', 'expectStatus', 'keyword', 'enabled'].includes(k)
    )
  )
    throw Error('Monitor ma’lumoti noto‘g‘ri');
  if (
    typeof b.name !== 'string' ||
    !b.name.trim() ||
    b.name.length > 100 ||
    typeof b.url !== 'string' ||
    b.url.length > 2048
  )
    throw Error('Monitor nomi yoki manzili noto‘g‘ri');
  let u;
  try {
    u = new URL(b.url);
  } catch {
    throw Error('Manzil noto‘g‘ri');
  }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw Error('Manzil noto‘g‘ri');
  if (
    !['GET', 'HEAD'].includes(b.method) ||
    !Number.isInteger(b.interval) ||
    b.interval < 30 ||
    b.interval > 3600 ||
    !Number.isInteger(b.timeout) ||
    b.timeout < 1 ||
    b.timeout > 30 ||
    typeof b.enabled !== 'boolean' ||
    typeof b.keyword !== 'string' ||
    b.keyword.length > 1024 ||
    (b.method === 'HEAD' && b.keyword)
  )
    throw Error('Monitor sozlamalari noto‘g‘ri');
  statusRange(b.expectStatus);
  return {
    name: b.name.trim(),
    url: u.href,
    method: b.method,
    interval: b.interval,
    timeout: b.timeout,
    expectStatus: b.expectStatus,
    keyword: b.keyword,
    enabled: b.enabled
  };
}
function uptime(rows) {
  return rows.length ? (100 * rows.filter(x => x.ok).length) / rows.length : null;
}
function keywordMatches(body, keyword) {
  return !keyword || body.includes(keyword);
}
function requestCheck(m) {
  return new Promise(resolve => {
    const started = Date.now(),
      deadline = started + m.timeout * 1000;
    let done = false,
      cert = null,
      active;
    const finish = (ok, status, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({
        time: new Date().toISOString(),
        ok,
        status: status || null,
        ms: Date.now() - started,
        error: error || null,
        certificate: cert
      });
    };
    const timer = setTimeout(() => {
      active?.destroy();
      finish(false, null, 'Vaqt tugadi');
    }, m.timeout * 1000);
    function visit(address, redirects) {
      let u;
      try {
        u = new URL(address);
        if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw Error();
      } catch {
        return finish(false, null, 'Yo‘naltirish manzili noto‘g‘ri');
      }
      if (Date.now() >= deadline) return finish(false, null, 'Vaqt tugadi');
      active = (u.protocol === 'https:' ? https : http).request(u, { method: m.method }, res => {
        if (u.protocol === 'https:') {
          const c = res.socket.getPeerCertificate();
          if (c?.valid_to) {
            const validTo = new Date(c.valid_to).toISOString();
            cert = {
              validTo,
              issuer: c.issuer?.O || c.issuer?.CN || '',
              daysLeft: (Date.parse(validTo) - Date.now()) / 86400000
            };
          }
        }
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirects >= 3) return finish(false, res.statusCode, 'Yo‘naltirishlar juda ko‘p');
          try {
            return visit(new URL(res.headers.location, u).href, redirects + 1);
          } catch {
            return finish(false, res.statusCode, 'Yo‘naltirish manzili noto‘g‘ri');
          }
        }
        let chunks = [],
          size = 0;
        res.on('data', chunk => {
          if (size < 1048576) {
            const part = chunk.subarray(0, 1048576 - size);
            chunks.push(part);
            size += part.length;
          }
        });
        res.on('error', () => finish(false, res.statusCode, 'Javobni o‘qib bo‘lmadi'));
        res.on('end', () => {
          const [lo, hi] = statusRange(m.expectStatus),
            ok =
              res.statusCode >= lo &&
              res.statusCode <= hi &&
              keywordMatches(Buffer.concat(chunks).toString('utf8'), m.keyword);
          finish(ok, res.statusCode, ok ? null : 'Status yoki kalit so‘z mos emas');
        });
      });
      active.on('error', () => finish(false, null, 'Ulanib bo‘lmadi'));
      active.end();
    }
    visit(m.url, 0);
  });
}
function createUptime(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'monitors.json'),
    base = path.join(dir, 'uptime');
  let monitors = [];
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(v))
      monitors = v
        .map(x => ({ id: x.id, ...validate(Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'id'))) }))
        .filter(x => /^[a-f0-9]{32}$/.test(x.id));
  } catch {}
  const running = new Set(),
    last = new Map(),
    memory = new Map(),
    pending = new Set();
  function save() {
    const tmp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(monitors, null, 2), { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
  }
  function rows(id, days) {
    const d = path.join(base, id),
      out = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      for (let n = 5; n >= 0; n--) {
        try {
          for (const l of fs.readFileSync(path.join(d, date + '.jsonl' + (n ? '.' + n : '')), 'utf8').split('\n'))
            if (l)
              try {
                out.push(JSON.parse(l));
              } catch {}
        } catch {}
      }
    }
    return out.filter(x => Date.parse(x.time) >= Date.now() - days * 86400000);
  }
  function check(id) {
    const p = runCheck(id);
    pending.add(p);
    p.finally(() => pending.delete(p)).catch(() => {});
    return p;
  }
  async function runCheck(id) {
    const m = monitors.find(x => x.id === id);
    if (!m) throw Error('Monitor topilmadi');
    if (running.has(id)) throw Error('Tekshiruv bajarilmoqda');
    running.add(id);
    try {
      const result = await requestCheck(m);
      if (!monitors.some(x => x.id === id)) return result;
      const d = path.join(base, id);
      fs.mkdirSync(d, { recursive: true, mode: 0o700 });
      require('./log-storage').append(path.join(d, result.time.slice(0, 10) + '.jsonl'), JSON.stringify(result) + '\n');
      for (const f of fs.readdirSync(d))
        if (
          /^\d{4}-\d\d-\d\d\.jsonl(?:\.[1-5])?$/.test(f) &&
          f.slice(0, 10) < new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
        )
          fs.unlinkSync(path.join(d, f));
      memory.set(id, rows(id, 1));
      last.set(id, Date.now());
      return result;
    } finally {
      running.delete(id);
    }
  }
  function list() {
    return monitors.map(m => {
      const all = rows(m.id, 7),
        day = all.filter(x => Date.parse(x.time) >= Date.now() - 86400000),
        latest = all.at(-1);
      return {
        ...m,
        state: latest ? (latest.ok ? 'up' : 'down') : 'unknown',
        uptime24: uptime(day),
        uptime7: uptime(all),
        avgMs: day.length ? day.reduce((a, x) => a + x.ms, 0) / day.length : null,
        checks: day.slice(-60),
        certificate: latest?.certificate || null
      };
    });
  }
  function tick() {
    for (const m of monitors)
      if (m.enabled && !running.has(m.id) && Date.now() - (last.get(m.id) || 0) >= m.interval * 1000)
        check(m.id).catch(() => {});
  }
  const timer = setInterval(tick, 1000);
  timer.unref();
  tick();
  async function handle(req, res, url, json, auth) {
    if (!/^\/api\/monitors(?:\/|$)/.test(url.pathname)) return false;
    const match = url.pathname.match(/^\/api\/monitors(?:\/([a-f0-9]{32})(?:\/(check))?)?$/);
    if (!match) {
      json(res, 404, { error: 'Topilmadi' });
      return true;
    }
    const id = match[1],
      action = match[2];
    try {
      if (req.method === 'GET' && !id) {
        json(res, 200, { monitors: list() });
        return true;
      }
      if (req.method === 'POST' && id && action) {
        auth.audit(req, 'monitor.check', { id });
        json(res, 200, { check: await check(id) });
        return true;
      }
      if (
        !['POST', 'PUT', 'DELETE'].includes(req.method) ||
        action ||
        (req.method === 'POST' && id) ||
        (req.method !== 'POST' && !id)
      ) {
        json(res, 405, { error: 'Usul noto‘g‘ri' });
        return true;
      }
      if (!auth.requireSudo(req, res, json)) return true;
      const index = monitors.findIndex(x => x.id === id);
      if (id && index < 0) {
        json(res, 404, { error: 'Monitor topilmadi' });
        return true;
      }
      if (req.method === 'DELETE') {
        monitors.splice(index, 1);
        save();
        auth.audit(req, 'monitor.delete', { id });
        json(res, 200, { ok: true });
        return true;
      }
      let raw = '';
      for await (const c of req) {
        raw += c;
        if (raw.length > 8192) throw Error('So‘rov juda katta');
      }
      const value = validate(JSON.parse(raw || '{}'));
      if (req.method === 'POST') {
        const item = { id: crypto.randomBytes(16).toString('hex'), ...value };
        monitors.push(item);
        save();
        auth.audit(req, 'monitor.create', { id: item.id });
        json(res, 201, { monitor: item });
      } else {
        monitors[index] = { id, ...value };
        save();
        last.delete(id);
        auth.audit(req, 'monitor.update', { id });
        json(res, 200, { monitor: monitors[index] });
      }
      return true;
    } catch (e) {
      json(res, 400, { error: e.message });
      return true;
    }
  }
  return {
    handle,
    list,
    check,
    tick,
    close: () => clearInterval(timer),
    drain: () => Promise.allSettled([...pending])
  };
}
module.exports = { statusRange, validate, uptime, keywordMatches, requestCheck, createUptime };
