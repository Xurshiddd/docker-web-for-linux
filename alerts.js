'use strict';
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto'),
  os = require('os'),
  http = require('http'),
  https = require('https');
const channels = require('./alert-channels');
const tokenValid = x => typeof x === 'string' && /^\d{5,12}:[A-Za-z0-9_-]{30,60}$/.test(x);
const chatValid = x => typeof x === 'string' && /^(?:-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/.test(x);
const mask = x => (x ? x.slice(0, x.indexOf(':') + 3) + '…' + x.slice(-3) : '');
function quiet(q, date = new Date()) {
  if (!q.enabled) return false;
  const n = date.getHours() * 60 + date.getMinutes(),
    a = +q.from.slice(0, 2) * 60 + +q.from.slice(3),
    b = +q.to.slice(0, 2) * 60 + +q.to.slice(3);
  return a === b ? true : a < b ? n >= a && n < b : n >= a || n < b;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
function formatTelegram(event, date = new Date()) {
  const clock = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0'),
    emoji = event.resolved ? '✅' : { critical: '🔴', warning: '🟠', info: '🔵' }[event.severity] || '🔵';
  return (
    emoji +
    ' <b>' +
    escapeHtml((event.resolved ? 'Hal bo‘ldi: ' : '') + event.title) +
    '</b>\n' +
    escapeHtml(event.detail) +
    '\n<i>server: ' +
    escapeHtml(os.hostname()) +
    ' · ' +
    clock +
    '</i>'
  );
}
function telegram(token, method, data) {
  return new Promise((resolve, reject) => {
    if (!tokenValid(token) || !['sendMessage', 'getUpdates'].includes(method))
      return reject(Error('Telegram sozlamalari noto‘g‘ri'));
    let u;
    try {
      u = new URL(
        (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '') + '/bot' + token + '/' + method
      );
      if (!['http:', 'https:'].includes(u.protocol)) throw Error();
    } catch {
      return reject(Error('Telegram manzili noto‘g‘ri'));
    }
    const body = JSON.stringify(data),
      req = (u.protocol === 'https:' ? https : http).request(
        u,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
        res => {
          let raw = '';
          res.on('data', c => {
            raw += c;
            if (raw.length > 1048576) req.destroy();
          });
          res.on('end', () => {
            try {
              const v = JSON.parse(raw);
              if (!v.ok) {
                const description =
                  typeof v.description === 'string'
                    ? v.description.split(token).join('[redacted]')
                    : 'Telegram javobi noto‘g‘ri';
                return reject(Error(description));
              }
              resolve(v.result);
            } catch {
              reject(Error('Telegram javobi noto‘g‘ri'));
            }
          });
        }
      );
    req.setTimeout(10000, () => req.destroy());
    req.on('error', () => reject(Error('Telegram bilan bog‘lanib bo‘lmadi')));
    req.end(body);
  });
}
function createStateMachine(emit) {
  const state = new Map();
  return {
    evaluate(key, active, options, now = Date.now()) {
      let s = state.get(key);
      if (!active) {
        if (s?.fired) emit({ ...s.options, key, resolved: true });
        state.delete(key);
        return;
      }
      if (!s) {
        s = { since: now, fired: false, last: 0 };
        state.set(key, s);
      }
      if (now - s.since < (options.durationMinutes || 0) * 60000) return;
      if (!s.fired || now - s.last >= (options.repeatMinutes ?? 60) * 60000) {
        s.fired = true;
        s.last = now;
        s.options = options;
        emit({ ...options, key, resolved: false });
      }
    },
    state
  };
}
const defaults = {
  telegram: { enabled: false, botToken: '', chatId: '' },
  rules: {},
  quietHours: { enabled: false, from: '23:00', to: '07:00' }
};
const ruleDefaults = {
  cpu: { enabled: true, threshold: 90 },
  ram: { enabled: true, threshold: 90 },
  disk: { enabled: true, threshold: 90 },
  temperature: { enabled: true, threshold: 80 },
  load: { enabled: true, threshold: 1 },
  containers: { enabled: true },
  restartLoop: { enabled: true },
  systemd: { enabled: true },
  sshFailed: { enabled: true, threshold: 10 },
  sshLogin: { enabled: false },
  panelLogin: { enabled: true },
  panelFailed: { enabled: true, threshold: 5 },
  backup: { enabled: true },
  offsite_failed: { enabled: true },
  cert_renew_failed: { enabled: true },
  image_update: { enabled: false },
  uptime: { enabled: true },
  ssl: { enabled: true },
  updates: { enabled: true },
  reboot: { enabled: true }
};
function diskDetail(d) {
  return (
    Number(d.percent).toFixed(1) +
    '% band' +
    (Number.isFinite(d.used) && Number.isFinite(d.total)
      ? ` (${(d.used / 1073741824).toFixed(1)} GiB / ${(d.total / 1073741824).toFixed(1)} GiB)`
      : '')
  );
}
function stoppedDetail(state) {
  if (!state || typeof state !== 'object') return '';
  const parts = [];
  if (Number.isInteger(state.ExitCode)) parts.push('Chiqish kodi: ' + state.ExitCode);
  if (
    typeof state.FinishedAt === 'string' &&
    Number.isFinite(Date.parse(state.FinishedAt)) &&
    !state.FinishedAt.startsWith('0001-')
  )
    parts.push('Tugash vaqti: ' + state.FinishedAt);
  if (state.OOMKilled === true) parts.push('xotira yetmadi (OOM)');
  return parts.join('; ');
}
function createAlerts(dir, sources = {}) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'alerts.json'),
    history = path.join(dir, 'alerts.jsonl'),
    readFile = path.join(dir, 'alerts-read.json');
  let settings;
  try {
    settings = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    settings = structuredClone(defaults);
  }
  settings.email = { ...channels.emailDefaults, ...settings.email };
  settings.webhook = { ...channels.webhookDefaults, ...settings.webhook };
  const channelStatus = { email: { lastError: null, lastSent: null }, webhook: { lastError: null, lastSent: null } };
  function visible() {
    return {
      ...settings,
      telegram: { ...settings.telegram, botToken: mask(settings.telegram.botToken), lastError, lastSent },
      email: { ...settings.email, password: '', passwordSet: !!settings.email.password, ...channelStatus.email },
      webhook: { ...settings.webhook, secret: '', secretSet: !!settings.webhook.secret, ...channelStatus.webhook }
    };
  }

  function save(b) {
    if (
      !b ||
      typeof b !== 'object' ||
      !b.telegram ||
      !b.quietHours ||
      !b.rules ||
      typeof b.rules !== 'object' ||
      Array.isArray(b.rules) ||
      typeof b.telegram.enabled !== 'boolean' ||
      typeof b.quietHours.enabled !== 'boolean' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.quietHours.from) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.quietHours.to)
    )
      throw Error('Sozlamalar noto‘g‘ri');
    let token = b.telegram.botToken;
    if (token === mask(settings.telegram.botToken)) token = settings.telegram.botToken;
    if (
      (token !== '' && !tokenValid(token)) ||
      (b.telegram.chatId !== '' && !chatValid(b.telegram.chatId)) ||
      (b.telegram.enabled && (!tokenValid(token) || !chatValid(b.telegram.chatId)))
    )
      throw Error('Telegram ma’lumoti noto‘g‘ri');
    for (const [name, v] of Object.entries(b.rules)) {
      if (
        !ruleDefaults[name] ||
        !v ||
        typeof v !== 'object' ||
        Array.isArray(v) ||
        Object.keys(v).some(k => !['enabled', 'threshold', 'repeatMinutes', 'channels'].includes(k)) ||
        (v.channels !== undefined &&
          (!Array.isArray(v.channels) ||
            v.channels.some(c => !['telegram', 'email', 'webhook'].includes(c)) ||
            new Set(v.channels).size !== v.channels.length)) ||
        (v.enabled !== undefined && typeof v.enabled !== 'boolean') ||
        (v.threshold !== undefined && (!Number.isFinite(v.threshold) || v.threshold < 0 || v.threshold > 100000)) ||
        (v.repeatMinutes !== undefined &&
          (!Number.isFinite(v.repeatMinutes) || v.repeatMinutes < 1 || v.repeatMinutes > 10080))
      )
        throw Error('Qoida sozlamalari noto‘g‘ri');
    }
    const email = { ...settings.email, ...b.email };
    const webhook = { ...settings.webhook, ...b.webhook };
    if (b.email && !b.email.password) email.password = settings.email.password;
    if (b.webhook && !b.webhook.secret) webhook.secret = settings.webhook.secret;
    delete email.passwordSet;
    delete email.lastError;
    delete email.lastSent;
    delete webhook.secretSet;
    delete webhook.lastError;
    delete webhook.lastSent;
    channels.validateEmail(email);
    channels.validateWebhook(webhook);
    settings = {
      email,
      webhook,
      telegram: { enabled: b.telegram.enabled, botToken: token, chatId: b.telegram.chatId },
      rules: b.rules,
      quietHours: { enabled: b.quietHours.enabled, from: b.quietHours.from, to: b.quietHours.to }
    };
    const tmp = file + '.' + crypto.randomBytes(8).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
  }
  function entries() {
    const out = [];
    for (let i = 0; i <= 5; i++) {
      try {
        for (const line of fs
          .readFileSync(history + (i ? '.' + i : ''), 'utf8')
          .split('\n')
          .reverse())
          if (line)
            try {
              out.push(JSON.parse(line));
            } catch {}
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
    return out;
  }
  let lastError = null,
    lastSent = null,
    timer = null,
    running = null,
    monitorsDown = 0;
  const now = () => (sources.now ? sources.now() : Date.now()),
    active = new Map(),
    groups = new Map(),
    due = new Map(),
    restartHistory = new Map(),
    seenEvents = new Set(),
    backupQueue = [];
  let failedLogins = [],
    auditOffset = 0,
    auditInode = null,
    auditRemainder = '';
  // Reconcile persisted events before the first evaluation; preserve malformed lines.
  const carriedStopped = new Set();
  {
    const last = new Map();
    for (let i = 5; i >= 0; i--) {
      try {
        for (const line of fs.readFileSync(history + (i ? '.' + i : ''), 'utf8').split('\n'))
          if (line)
            try {
              const e = JSON.parse(line);
              if (e.key) last.set(e.key, e);
            } catch {}
      } catch {}
    }
    for (const [k, e] of last) if (e.resolved === false && /^container:[^:]+:stopped$/.test(k)) carriedStopped.add(k);
  }
  for (let i = 0; i <= 5; i++) {
    const historyPath = history + (i ? '.' + i : '');
    try {
      const raw = fs.readFileSync(historyPath, 'utf8'),
        stamp = new Date(now()).toISOString();
      let changed = false;
      const lines = raw.split('\n').map(line => {
        try {
          const e = JSON.parse(line);
          if (e.resolved === false) {
            changed = true;
            return JSON.stringify({ ...e, resolved: true, resolvedAt: stamp, resolvedReason: 'restart' });
          }
        } catch {}
        return line;
      });
      if (changed) {
        const tmp = historyPath + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
        try {
          fs.writeFileSync(tmp, lines.join('\n'), { mode: 0o600, flag: 'wx' });
          fs.renameSync(tmp, historyPath);
        } finally {
          try {
            fs.unlinkSync(tmp);
          } catch {}
        }
      }
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  const knownFile = path.join(dir, 'known-ips.json');
  let known = {};
  try {
    known = JSON.parse(fs.readFileSync(knownFile, 'utf8'));
  } catch {}
  const rule = name => ({ ...ruleDefaults[name], ...(settings.rules?.[name] || {}) });
  async function sendChannel(name, event) {
    try {
      if (name === 'telegram') {
        await telegram(settings.telegram.botToken, 'sendMessage', {
          chat_id: settings.telegram.chatId,
          text: formatTelegram(event, new Date(now())),
          parse_mode: 'HTML'
        });
        lastError = null;
        lastSent = new Date(now()).toISOString();
      } else {
        await (name === 'email'
          ? channels.sendEmail(settings.email, event)
          : channels.sendWebhook(settings.webhook, event));
        channelStatus[name] = { lastError: null, lastSent: new Date(now()).toISOString() };
      }
    } catch (e) {
      const message = String(e.message)
        .split(settings.telegram.botToken || '\0')
        .join('[redacted]')
        .split(settings.email.password || '\0')
        .join('[redacted]')
        .split(settings.webhook.secret || '\0')
        .join('[redacted]');
      if (name === 'telegram') lastError = message;
      else channelStatus[name] = { ...channelStatus[name], lastError: message };
      throw Error(message);
    }
  }
  const emitEvent = event => {
    const time = new Date(now()).toISOString(),
      entry = { ...event, time };
    if (event.resolved) active.delete(event.key);
    else if (!event.transient) active.set(event.key, entry);
    require('./log-storage').append(history, JSON.stringify(entry) + '\n');
    if (!event.silent && (event.severity === 'critical' || !quiet(settings.quietHours, new Date(now())))) {
      const selected = rule(event.rule).channels;
      for (const name of ['telegram', 'email', 'webhook'])
        if (settings[name].enabled && (!selected || selected.includes(name)))
          sendQueue = sendQueue.then(() => sendChannel(name, entry).catch(() => {}));
    }
  };
  const machine = createStateMachine(emitEvent);
  let sendQueue = Promise.resolve();
  if (sources.onBackupFinished) sources.onBackupFinished(job => backupQueue.push(job));
  function updateGroup(name, conditions, t) {
    const old = groups.get(name) || new Map(),
      next = new Map(conditions.map(c => [c.key, c]));
    for (const [key, c] of old) if (!next.has(key)) machine.evaluate(key, false, c, t);
    for (const c of conditions)
      machine.evaluate(
        c.key,
        c.active,
        { ...c, durationMinutes: c.forMinutes || 0, repeatMinutes: rule(c.rule).repeatMinutes ?? 60 },
        t
      );
    groups.set(name, next);
  }
  function condition(ruleName, key, activeValue, severity, title, detail, forMinutes = 0) {
    return { rule: ruleName, key, active: !!activeValue, severity, title, detail: String(detail), forMinutes };
  }
  async function poll(name, interval, fn, build, t) {
    if (!fn || (due.has(name) && t - due.get(name) < interval)) return;
    try {
      const data = await fn();
      if (data == null) return;
      const conditions = build(data);
      updateGroup(name, conditions, t);
      due.set(name, t);
    } catch (e) {
      if (sources.onError) sources.onError(name, e);
    }
  }
  function readAudit() {
    const file = path.join(dir, 'audit.log');
    let stat;
    try {
      stat = fs.statSync(file);
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
    if (auditInode !== stat.ino || stat.size < auditOffset) {
      auditOffset = 0;
      auditRemainder = '';
      auditInode = stat.ino;
    }
    const fd = fs.openSync(file, 'r');
    let buf;
    try {
      buf = Buffer.alloc(stat.size - auditOffset);
      fs.readSync(fd, buf, 0, buf.length, auditOffset);
      auditOffset = stat.size;
    } finally {
      fs.closeSync(fd);
    }
    const lines = (auditRemainder + buf.toString('utf8')).split('\n');
    auditRemainder = lines.pop();
    return lines.flatMap(l => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
  }
  async function evaluate() {
    if (running) return running;
    running = (async () => {
      const t = now(),
        r = rule,
        c = condition;
      await poll(
        'host',
        0,
        sources.host,
        h => {
          const out = [];
          if (r('cpu').enabled)
            out.push(
              c(
                'cpu',
                'host:cpu',
                h.cpu?.percent > r('cpu').threshold,
                'warning',
                `CPU yuqori: ${Number(h.cpu?.percent).toFixed(1)}% (5 daqiqa)`,
                '',
                5
              )
            );
          if (r('ram').enabled && h.memory?.total)
            out.push(
              c(
                'ram',
                'host:ram',
                (100 * h.memory.used) / h.memory.total > r('ram').threshold,
                'warning',
                `RAM yuqori: ${((100 * h.memory.used) / h.memory.total).toFixed(1)}%`,
                ''
              )
            );
          if (r('disk').enabled)
            for (const d of h.disks || []) {
              out.push(
                c(
                  'disk',
                  'host:disk:' + d.mount + ':warning',
                  d.percent >= 80 && d.percent < r('disk').threshold,
                  'warning',
                  `Disk to‘lmoqda: ${d.mount}`,
                  diskDetail(d)
                )
              );
              out.push(
                c(
                  'disk',
                  'host:disk:' + d.mount + ':critical',
                  d.percent >= r('disk').threshold,
                  'critical',
                  `Disk deyarli to‘ldi: ${d.mount}`,
                  diskDetail(d)
                )
              );
            }
          if (r('temperature').enabled && Number.isFinite(h.temperature?.max))
            out.push(
              c(
                'temperature',
                'host:temperature',
                h.temperature.max > r('temperature').threshold,
                'warning',
                `Harorat yuqori: ${h.temperature.max.toFixed(1)} °C`,
                ''
              )
            );
          if (r('load').enabled && h.cpu?.count)
            out.push(
              c(
                'load',
                'host:load',
                h.load?.[0] > h.cpu.count * r('load').threshold,
                'warning',
                'Load yuqori',
                h.load?.[0] + ' / ' + h.cpu.count
              )
            );
          return out;
        },
        t
      );
      await poll(
        'containers',
        0,
        sources.containers,
        data => {
          const out = [],
            rows = data.containers || [];
          for (const e of data.events || []) {
            if (seenEvents.has(e.id)) continue;
            seenEvents.add(e.id);
            if (seenEvents.size > 1000) seenEvents.delete(seenEvents.values().next().value);
            if (r('containers').enabled && ['stopped', 'unhealthy'].includes(e.type)) {
              const key = 'container:' + e.containerId + ':' + e.type;
              machine.evaluate(
                key,
                true,
                {
                  ...c(
                    'containers',
                    key,
                    true,
                    'warning',
                    (e.type === 'stopped' ? 'Konteyner to‘xtadi: ' : 'Konteyner sog‘lom emas: ') + e.name,
                    e.type === 'stopped' ? stoppedDetail(rows.find(x => x.ID === e.containerId)?.InspectState) : ''
                  ),
                  durationMinutes: 0,
                  repeatMinutes: 1e9
                },
                t
              );
              if (!groups.has('containerEvents')) groups.set('containerEvents', new Map());
              groups
                .get('containerEvents')
                .set(
                  key,
                  c(
                    'containers',
                    key,
                    true,
                    'warning',
                    (e.type === 'stopped' ? 'Konteyner to‘xtadi: ' : 'Konteyner sog‘lom emas: ') + e.name,
                    e.type === 'stopped' ? stoppedDetail(rows.find(x => x.ID === e.containerId)?.InspectState) : ''
                  )
                );
            }
          }
          for (const row of rows.filter(
            x => x.State === 'exited' && carriedStopped.has('container:' + x.ID + ':stopped')
          )) {
            const key = 'container:' + row.ID + ':stopped';
            carriedStopped.delete(key);
            if (!groups.has('containerEvents')) groups.set('containerEvents', new Map());
            const tracked = groups.get('containerEvents');
            if (r('containers').enabled && !tracked.has(key)) {
              const v = c(
                'containers',
                key,
                true,
                'warning',
                'Konteyner to‘xtadi: ' + row.Names,
                stoppedDetail(row.InspectState)
              );
              tracked.set(key, v);
              machine.evaluate(key, true, { ...v, silent: true, durationMinutes: 0, repeatMinutes: 1e9 }, t);
            }
          }
          const tracked = groups.get('containerEvents') || new Map();
          for (const [key, v] of tracked) {
            const row = rows.find(
              x => key === 'container:' + x.ID + ':stopped' || key === 'container:' + x.ID + ':unhealthy'
            );
            if (
              !r('containers').enabled ||
              (row &&
                (key.endsWith(':stopped')
                  ? row.State === 'running'
                  : row.HealthStatus !== 'unhealthy' && row.State === 'running'))
            ) {
              machine.evaluate(key, false, v, t);
              tracked.delete(key);
            }
          }
          for (const row of rows) {
            if (!Number.isFinite(row.RestartCount)) continue;
            let points = restartHistory.get(row.ID) || [];
            points = points.filter(x => x.time >= t - 600000);
            if (points.length && row.RestartCount < points.at(-1).count) points = [];
            points.push({ time: t, count: row.RestartCount });
            restartHistory.set(row.ID, points);
            if (r('restartLoop').enabled)
              out.push(
                c(
                  'restartLoop',
                  'container:' + row.ID + ':restart',
                  row.RestartCount - points[0].count >= 3,
                  'warning',
                  'Konteyner qayta-qayta ishga tushmoqda: ' + row.Names,
                  ''
                )
              );
          }
          return out;
        },
        t
      );
      await poll(
        'systemd',
        300000,
        sources.systemd,
        rows =>
          r('systemd').enabled
            ? rows
                .filter(x => x.active === 'failed')
                .map(x => c('systemd', 'systemd:' + x.unit, true, 'warning', 'Xizmat xato holatida: ' + x.unit, ''))
            : [],
        t
      );
      await poll(
        'ssh',
        300000,
        sources.ssh,
        data => {
          const out = [];
          if (r('sshFailed').enabled)
            out.push(
              c(
                'sshFailed',
                'ssh:failed',
                data.totals.failed > r('sshFailed').threshold,
                'warning',
                `SSH: 10 daqiqada ${data.totals.failed} ta muvaffaqiyatsiz urinish`,
                ''
              )
            );
          if (r('sshLogin').enabled)
            for (const x of data.logins || []) {
              const key = 'ssh:login:' + x.time + ':' + x.ip;
              if (!seenEvents.has(key)) {
                seenEvents.add(key);
                out.push(c('sshLogin', key, true, 'info', 'SSH kirish', x.user + ' ' + x.ip));
              }
            }
          return out;
        },
        t
      );
      await poll(
        'panel',
        0,
        sources.audit || readAudit,
        rows => {
          const out = [];
          for (const row of rows) {
            const tm = Date.parse(row.time);
            if (!Number.isFinite(tm) || tm > t) continue;
            if (row.action === 'login.success' && row.ip) {
              const previous = known[row.ip];
              if (r('panelLogin').enabled && tm >= t - 60000 && (!previous || tm - previous > 30 * 86400000))
                out.push(
                  c(
                    'panelLogin',
                    'panel:login:' + row.time + ':' + row.ip,
                    true,
                    'info',
                    'Panelga yangi IP’dan kirildi: ' + row.ip,
                    ''
                  )
                );
              known[row.ip] = Math.max(previous || 0, tm);
            }
            if (row.action === 'login.failed' && tm >= t - 600000) failedLogins.push(tm);
          }
          failedLogins = failedLogins.filter(x => x >= t - 600000);
          for (const [ip, tm] of Object.entries(known)) if (tm < t - 30 * 86400000) delete known[ip];
          const entries = Object.entries(known)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 1000);
          known = Object.fromEntries(entries);
          fs.writeFileSync(knownFile, JSON.stringify(known), { mode: 0o600 });
          if (r('panelFailed').enabled)
            out.push(
              c(
                'panelFailed',
                'panel:failed',
                failedLogins.length >= r('panelFailed').threshold,
                'warning',
                'Panelga kirish xatolari',
                failedLogins.length
              )
            );
          return out;
        },
        t
      );
      const jobs = backupQueue.splice(0);
      updateGroup(
        'backup',
        r('backup').enabled
          ? jobs
              .filter(x => x.status === 'error')
              .map(x =>
                c('backup', 'backup:' + x.id, true, 'critical', `Backup xatosi: ${x.type} ${x.target}`, x.error || '')
              )
          : [],
        t
      );
      await poll(
        'uptime',
        0,
        sources.uptime,
        rows => {
          const out = [];
          monitorsDown = 0;
          for (const m of rows.filter(x => x.enabled)) {
            const checks = m.checks || [],
              down = checks.length >= 2 && !checks.at(-1).ok && !checks.at(-2).ok;
            if (down) monitorsDown++;
            if (r('uptime').enabled)
              out.push(
                c(
                  'uptime',
                  'uptime:' + m.id,
                  down,
                  'critical',
                  'Monitor ishlamayapti: ' + m.name,
                  m.url + ' — ' + (checks.at(-1)?.error || 'HTTP ' + checks.at(-1)?.status)
                )
              );
            const days = m.certificate?.daysLeft;
            if (r('ssl').enabled && Number.isFinite(days)) {
              out.push(
                c(
                  'ssl',
                  'ssl:' + m.id + ':warning',
                  days < 14 && days >= 3,
                  'warning',
                  `SSL muddati tugayapti: ${new URL(m.url).hostname} (${Math.round(days)} kun)`,
                  ''
                )
              );
              out.push(
                c(
                  'ssl',
                  'ssl:' + m.id + ':critical',
                  days < 3,
                  'critical',
                  `SSL muddati tugayapti: ${new URL(m.url).hostname} (${Math.round(days)} kun)`,
                  ''
                )
              );
            }
          }
          return out;
        },
        t
      );
      await poll(
        'updates',
        86400000,
        sources.updates,
        data => {
          const n = (data.packages || []).filter(x => x.security).length;
          return [
            r('updates').enabled && c('updates', 'updates:security', n > 0, 'info', 'Xavfsizlik yangilanishlari', n),
            r('reboot').enabled && c('reboot', 'updates:reboot', data.reboot, 'info', 'Qayta yuklash kerak', '')
          ].filter(Boolean);
        },
        t
      );
      await sendQueue;
    })().finally(() => {
      running = null;
    });
    return running;
  }
  function start() {
    if (timer) return;
    evaluate().catch(() => {});
    timer = setInterval(() => evaluate().catch(() => {}), 60000);
    timer.unref?.();
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }
  function status() {
    const counts = { critical: 0, warning: 0, info: 0 };
    for (const x of active.values()) counts[x.severity]++;
    return {
      active: counts,
      monitorsDown,
      telegram: { enabled: settings.telegram.enabled, lastError, lastSent },
      email: { enabled: settings.email.enabled, ...channelStatus.email },
      webhook: { enabled: settings.webhook.enabled, ...channelStatus.webhook }
    };
  }
  async function handle(req, res, url, json, auth) {
    if (!/^\/api\/alerts(?:\/|$)/.test(url.pathname)) return false;
    try {
      const p = url.pathname;
      if (req.method === 'GET' && p === '/api/alerts/active') {
        json(res, 200, { alerts: [...active.values()] });
        return true;
      }
      if (req.method === 'GET' && p === '/api/alerts/status') {
        json(res, 200, status());
        return true;
      }
      if (req.method === 'GET' && p === '/api/alerts/settings') {
        json(res, 200, visible());
        return true;
      }
      if (req.method === 'GET' && p === '/api/alerts') {
        const l = url.searchParams.get('limit') || '200',
          severity = url.searchParams.get('severity') || '';
        if (!/^\d{1,3}$/.test(l) || +l < 1 || +l > 200 || !['', 'critical', 'warning', 'info'].includes(severity))
          throw Error('Filtr noto‘g‘ri');
        let read = 0;
        try {
          read = JSON.parse(fs.readFileSync(readFile, 'utf8')).time;
        } catch {}
        const all = entries();
        json(res, 200, {
          alerts: all.filter(x => !severity || x.severity === severity).slice(0, +l),
          unread: all.filter(x => Date.parse(x.time) > read).length
        });
        return true;
      }
      if (req.method === 'POST' && p === '/api/alerts/read') {
        fs.writeFileSync(readFile, JSON.stringify({ time: Date.now() }), { mode: 0o600 });
        auth.audit(req, 'alerts.read', {});
        json(res, 200, { ok: true });
        return true;
      }
      if (req.method === 'PUT' && p === '/api/alerts/settings') {
        if (!auth.requireSudo(req, res, json)) return true;
        let raw = '';
        for await (const c of req) {
          raw += c;
          if (raw.length > 8192) throw Error('So‘rov juda katta');
        }
        save(JSON.parse(raw || '{}'));
        auth.audit(req, 'alerts.settings', {});
        json(res, 200, visible());
        return true;
      }
      if (
        req.method === 'POST' &&
        (p === '/api/alerts/test' || /^\/api\/alerts\/test\/(telegram|email|webhook)$/.test(p))
      ) {
        const name = p.split('/')[4] || 'telegram';
        auth.audit(req, 'alerts.test', { channel: name });
        await sendChannel(name, { title: 'Docker Dashboard: sinov xabari', detail: '', severity: 'info' });
        json(res, 200, { ok: true });
        return true;
      }
      if (req.method === 'GET' && p === '/api/alerts/telegram/chats') {
        auth.audit(req, 'alerts.telegram.chats', {});
        const updates = await telegram(settings.telegram.botToken, 'getUpdates', {}),
          seen = new Map();
        for (const v of updates) {
          const c = v.message?.chat || v.channel_post?.chat;
          if (c)
            seen.set(String(c.id), {
              id: String(c.id),
              title: c.title || c.first_name || '',
              username: c.username || '',
              type: c.type
            });
        }
        json(res, 200, { chats: [...seen.values()] });
        return true;
      }
      json(res, 404, { error: 'Topilmadi' });
      return true;
    } catch (e) {
      json(res, 400, { error: e.message });
      return true;
    }
  }
  function raise(severity, title, detail, ruleName = 'backup') {
    if (!rule(ruleName).enabled) return false;
    emitEvent({
      key: ruleName + ':' + crypto.randomUUID(),
      rule: ruleName,
      severity,
      title,
      detail,
      resolved: false,
      transient: true
    });
    return true;
  }
  return {
    handle,
    visible,
    save,
    evaluate,
    start,
    stop,
    status,
    active,
    raise,
    drain: async () => {
      if (running) await running;
      await sendQueue;
    }
  };
}
module.exports = {
  stoppedDetail,
  formatTelegram,
  tokenValid,
  chatValid,
  mask,
  quiet,
  escapeHtml,
  telegram,
  createStateMachine,
  createAlerts
};
