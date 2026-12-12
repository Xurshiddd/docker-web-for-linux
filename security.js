'use strict';
const fs = require('fs').promises,
  path = require('path'),
  net = require('net'),
  crypto = require('crypto');
const { hostExec } = require('./hostexec');
const validJail = s => typeof s === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(s);
const validUser = s => typeof s === 'string' && /^[a-z_][a-z0-9_.-]{0,31}[$]?$/.test(s);
const validAddress = s => {
  if (typeof s !== 'string') return false;
  if (s === 'any') return true;
  const a = s.split('/');
  const v = net.isIP(a[0]);
  return (
    !!v &&
    (a.length === 1 || (a.length === 2 && /^(0|[1-9]\d{0,2})$/.test(a[1]) && Number(a[1]) <= (v === 4 ? 32 : 128)))
  );
};
const validRule = b =>
  b &&
  ['allow', 'deny', 'limit'].includes(b.action) &&
  typeof b.port === 'string' &&
  /^[1-9]\d{0,4}$/.test(b.port) &&
  Number(b.port) <= 65535 &&
  ['tcp', 'udp', 'any'].includes(b.proto) &&
  validAddress(b.from) &&
  typeof b.comment === 'string' &&
  /^[\w .:-]{0,60}$/.test(b.comment);
function parseSshLine(line, time) {
  let m,
    kind,
    user = '',
    ip = '',
    method = '';
  if ((m = line.match(/Accepted (password|publickey) for (\S+) from (\S+) port \d+/))) {
    kind = 'accepted';
    [, method, user, ip] = m;
  } else if ((m = line.match(/Failed password for (?:invalid user )?(\S+) from (\S+) port \d+/))) {
    kind = 'failed';
    [, user, ip] = m;
  } else if ((m = line.match(/Invalid user (\S+) from (\S+)/))) {
    kind = 'failed';
    [, user, ip] = m;
  } else if ((m = line.match(/Disconnected from authenticating user (\S+) (\S+)/))) {
    kind = 'failed';
    [, user, ip] = m;
  } else if ((m = line.match(/maximum authentication attempts exceeded for (?:invalid user )?(\S+) from (\S+)/))) {
    kind = 'failed';
    [, user, ip] = m;
  } else return null;
  if (!net.isIP(ip)) return null;
  return { kind, user, ip, method, time };
}
function parseSshLogs(text, days = 1, now = Date.now()) {
  const cutoff = now - days * 86400000,
    entries = [];
  for (const l of text.split('\n')) {
    let message = l,
      t;
    try {
      const j = JSON.parse(l);
      message = String(j.MESSAGE || '');
      t = Number(j.__REALTIME_TIMESTAMP) / 1000;
    } catch {
      const m = l.match(/^(\w{3}\s+\d{1,2}\s+\d\d:\d\d:\d\d)/);
      if (m) {
        t = Date.parse(`${m[1]} ${new Date(now).getFullYear()}`);
        if (t > now + 86400000) t = Date.parse(`${m[1]} ${new Date(now).getFullYear() - 1}`);
      } else {
        const iso = l.match(/^\d{4}-\d\d-\d\dT\S+/);
        if (iso) t = Date.parse(iso[0]);
      }
    }
    if (!Number.isFinite(t) || t < cutoff || t > now) continue;
    const x = parseSshLine(message, new Date(t).toISOString());
    if (x) entries.push(x);
  }
  const failed = entries.filter(x => x.kind === 'failed'),
    accepted = entries.filter(x => x.kind === 'accepted'),
    ips = new Map(),
    hist = new Map();
  for (const x of failed) {
    const a = ips.get(x.ip) || { ip: x.ip, count: 0, users: [], last: x.time };
    a.count++;
    if (x.user && !a.users.includes(x.user)) a.users.push(x.user);
    if (x.time > a.last) a.last = x.time;
    ips.set(x.ip, a);
    const h = x.time.slice(0, 13) + ':00:00.000Z';
    hist.set(h, (hist.get(h) || 0) + 1);
  }
  const histogram = [];
  for (let t = Math.floor(cutoff / 3600000) * 3600000; t <= now; t += 3600000) {
    const time = new Date(t).toISOString();
    histogram.push({ time, count: hist.get(time) || 0 });
  }
  return {
    totals: { failed: failed.length, accepted: accepted.length },
    attackers: [...ips.values()].sort((a, b) => b.count - a.count).slice(0, 20),
    logins: accepted.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 50),
    histogram
  };
}
function parseJails(s) {
  return (s.match(/Jail list:\s*(.*)/i)?.[1] || '')
    .split(',')
    .map(x => x.trim())
    .filter(validJail);
}
function parseFail2ban(s) {
  const n = k => Number(s.match(new RegExp(k + ':\\s*(\\d+)', 'i'))?.[1] || 0);
  return {
    currentlyFailed: n('Currently failed'),
    totalFailed: n('Total failed'),
    currentlyBanned: n('Currently banned'),
    totalBanned: n('Total banned'),
    banned: (s.match(/Banned IP list:\s*(.*)/i)?.[1] || '')
      .trim()
      .split(/\s+/)
      .filter(x => net.isIP(x))
  };
}
function parseUfw(verbose, numbered) {
  const d = verbose.match(/^Default:\s*(\w+)\s*\(incoming\),\s*(\w+)\s*\(outgoing\)/im);
  const rules = [];
  for (const l of numbered.split('\n')) {
    const m = l.match(/^\[\s*(\d+)\]\s+(.+?)\s{2,}(ALLOW|DENY|LIMIT|REJECT)(?:\s+(IN|OUT|FWD))?\s{2,}(.+?)\s*$/i);
    if (!m) continue;
    let from = m[5],
      comment = '';
    const i = from.indexOf(' # ');
    if (i >= 0) {
      comment = from.slice(i + 3);
      from = from.slice(0, i);
    }
    rules.push({
      num: Number(m[1]),
      to: m[2].trim(),
      action: (m[3] + ' ' + (m[4] || 'IN')).trim(),
      from: from.trim(),
      v6: /\(v6\)/.test(m[2] + ' ' + from),
      comment
    });
  }
  return {
    active: /^Status:\s*active\s*$/im.test(verbose),
    defaults: { incoming: d?.[1] || '', outgoing: d?.[2] || '' },
    rules
  };
}
function parseUfwAdded(text) {
  const rules = [];
  for (const l of text.split('\n')) {
    const m = l
      .trim()
      .match(/^ufw\s+(allow|deny|limit|reject)\s+(\d+(?::\d+)?(?:\/(?:tcp|udp))?)(?:\s+comment\s+.*)?$/i);
    if (m)
      rules.push({
        num: rules.length + 1,
        to: m[2],
        action: m[1].toUpperCase() + ' IN',
        from: 'Anywhere',
        v6: false,
        comment: ''
      });
    else {
      const a = l
        .trim()
        .match(
          /^ufw\s+(allow|deny|limit|reject)(?:\s+proto\s+(tcp|udp))?\s+from\s+any\s+to\s+any\s+port\s+(\d+)(?:\s+comment\s+.*)?$/i
        );
      if (a)
        rules.push({
          num: rules.length + 1,
          to: a[3] + (a[2] ? '/' + a[2] : ''),
          action: a[1].toUpperCase() + ' IN',
          from: 'Anywhere',
          v6: false,
          comment: ''
        });
    }
  }
  return rules;
}
// Only an unrestricted inbound allow for TCP (or either protocol) is a safe lockout guarantee.
function allowsSsh(rule, port) {
  if (!/^ALLOW(?:\s+IN)?$/i.test(rule.action || '') || !/^Anywhere(?: \(v6\))?$/i.test(rule.from || '')) return false;
  const to = rule.to
    .replace(/\s*\(v6\)/, '')
    .trim()
    .toLowerCase();
  return (
    to === 'anywhere' ||
    to === String(port) ||
    to === `${port}/tcp` ||
    (/^\d+:\d+(?:\/tcp)?$/.test(to) &&
      Number(to.split(':')[0]) <= port &&
      Number(to.split(':')[1].split('/')[0]) >= port)
  );
}
const canDeleteRule = (rules, num, port) =>
  !allowsSsh(rules.find(x => x.num === num) || {}, port) || rules.some(x => x.num !== num && allowsSsh(x, port));
function parseSshd(s) {
  const out = {};
  for (const l of s.split('\n')) {
    const m = l
      .trim()
      .match(/^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|maxauthtries|x11forwarding)\s+(\S+)/i);
    if (m && !Object.hasOwn(out, m[1].toLowerCase())) out[m[1].toLowerCase()] = m[2].toLowerCase();
  }
  out.port = /^\d+$/.test(out.port) && +out.port <= 65535 ? +out.port : 22;
  return out;
}
function parseLast(s) {
  return s
    .split('\n')
    .map(l => {
      const m = l.match(
        /^(\S+)\s+(\S+)\s+(\S+)\s+((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+\w+\s+\d+\s+\d\d:\d\d:\d\d\s+\d{4})\s+-\s+(.*)$/
      );
      return m ? { user: m[1], terminal: m[2], from: m[3], time: m[4], end: m[5] } : null;
    })
    .filter(Boolean);
}
function parseKeys(s) {
  const out = [];
  for (const line of s.split('\n')) {
    const m = line.match(
      /(?:^|\s)((?:ssh-(?:ed25519|rsa)|ecdsa-sha2-nistp(?:256|384|521)|sk-ssh-ed25519@openssh\.com))\s+([A-Za-z0-9+/=]+)(?:\s+(.*))?$/
    );
    if (!m) continue;
    const blob = Buffer.from(m[2], 'base64');
    if (blob.length < 4) continue;
    const len = blob.readUInt32BE(0);
    if (len !== Buffer.byteLength(m[1]) || blob.length < 4 + len || blob.subarray(4, 4 + len).toString() !== m[1])
      continue;
    out.push({
      type: m[1],
      comment: m[3] || '',
      options: line.slice(0, m.index).trim(),
      fingerprint: 'SHA256:' + crypto.createHash('sha256').update(blob).digest('base64').replace(/=+$/, ''),
      line
    });
  }
  return out;
}
function validKey(s) {
  if (
    typeof s !== 'string' ||
    !/^(ssh-(ed25519|rsa)|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com) [A-Za-z0-9+/=]+( [^\r\n]{0,200})?$/.test(
      s
    )
  )
    return false;
  const k = parseKeys(s);
  if (k.length !== 1) return false;
  const blob = Buffer.from(s.split(' ')[1], 'base64');
  let p = 0,
    fields = [];
  while (p + 4 <= blob.length) {
    const n = blob.readUInt32BE(p);
    p += 4;
    if (n > blob.length - p) return false;
    fields.push(blob.subarray(p, p + n));
    p += n;
  }
  return (
    p === blob.length &&
    fields.length >= 2 &&
    (k[0].type !== 'ssh-ed25519' || (fields.length === 2 && fields[1].length === 32))
  );
}
const canDeleteKey = (name, keys, fingerprint, passwordAuth) =>
  name !== 'root' || passwordAuth === 'yes' || keys.some(x => x.fingerprint !== fingerprint);
function parseApt(s) {
  return s
    .split('\n')
    .map(l => {
      const m = l.match(/^([^/\s]+)\/([^\s]+)\s+(\S+)\s+\S+\s+\[upgradable from:\s*([^\]]+)\]/);
      return m
        ? { name: m[1], suite: m[2], version: m[3], oldVersion: m[4], security: m[2].includes('-security') }
        : null;
    })
    .filter(Boolean);
}
function parseDnf(s) {
  return s
    .split('\n')
    .map(l => {
      const m = l.trim().match(/^(\S+\.\S+)\s+(\S+)\s+(\S+)$/);
      return m
        ? { name: m[1], version: m[2], oldVersion: '', suite: m[3], security: m[3].includes('-security') }
        : null;
    })
    .filter(Boolean);
}
function createSecurity({ run = hostExec, read = fs.readFile, ports = require('./hostmetrics').ports } = {}) {
  let cache = null,
    job = null,
    overviewCache = null,
    overviewGeneration = 0;
  const invalidateOverview = () => {
    overviewCache = null;
    overviewGeneration++;
  };
  const tryRun = async (a, o) => {
    try {
      return (await run(a, o)).stdout;
    } catch {
      return null;
    }
  };
  const installed = async name => (await tryRun(['sh', '-c', 'command -v "$1" >/dev/null 2>&1', 'sh', name])) !== null;
  async function ssh(days = 1) {
    let s = await tryRun([
      'journalctl',
      '-o',
      'json',
      '--no-pager',
      '--since',
      `-${Math.ceil(days * 86400)} seconds`,
      '-u',
      'ssh',
      '-u',
      'sshd'
    ]);
    if (!s?.trim())
      s = await tryRun([
        'journalctl',
        '-o',
        'json',
        '--no-pager',
        '--since',
        `-${Math.ceil(days * 86400)} seconds`,
        '_COMM=sshd'
      ]);
    if (!s?.trim())
      s =
        ((await tryRun(['tail', '-n', '20000', '/var/log/auth.log'])) || '') +
        '\n' +
        ((await tryRun(['tail', '-n', '20000', '/var/log/secure'])) || '');
    return parseSshLogs(s, days);
  }
  async function fail2ban() {
    if (!(await installed('fail2ban-client'))) return { installed: false, jails: [] };
    const s = await run(['fail2ban-client', 'status']);
    const jails = [];
    for (const name of parseJails(s.stdout)) {
      const v = await tryRun(['fail2ban-client', 'status', name]);
      if (v !== null) jails.push({ name, ...parseFail2ban(v) });
    }
    return { installed: true, jails };
  }
  async function firewall() {
    if (!(await installed('ufw'))) return { installed: false, active: false, defaults: {}, rules: [] };
    const [v, n] = await Promise.all([run(['ufw', 'status', 'verbose']), run(['ufw', 'status', 'numbered'])]);
    const result = parseUfw(v.stdout, n.stdout);
    if (!result.active) {
      const added = await tryRun(['ufw', 'show', 'added']);
      if (added !== null) result.rules = parseUfwAdded(added);
    }
    return { installed: true, ...result };
  }
  async function sshd() {
    if (await installed('sshd')) {
      const s = await tryRun(['sshd', '-T']);
      if (s !== null) return { installed: true, ...parseSshd(s) };
    }
    const s = await read('/etc/ssh/sshd_config', 'utf8').catch(() => '');
    return { installed: false, ...parseSshd(s) };
  }
  async function users() {
    const [p, g, who, last] = await Promise.all([
      read('/etc/passwd', 'utf8'),
      read('/etc/group', 'utf8'),
      tryRun(['who']),
      tryRun(['last', '-n', '20', '-F', '-w'])
    ]);
    const groups = g
        .split('\n')
        .map(l => l.split(':'))
        .filter(x => x.length >= 4),
      online = new Set((who || '').split('\n').map(l => l.split(/\s+/)[0]));
    const rows = p
      .split('\n')
      .map(l => l.split(':'))
      .filter(
        a =>
          a.length >= 7 &&
          validUser(a[0]) &&
          (a[0] === 'root' || (+a[2] >= 1000 && !/(?:nologin|false)$/.test(a[6]))) &&
          path.isAbsolute(a[5]) &&
          !a[5].includes('\0')
      )
      .map(a => ({
        name: a[0],
        uid: +a[2],
        home: path.normalize(a[5]),
        shell: a[6],
        groups: groups.filter(g => g[2] === a[3] || g[3].split(',').includes(a[0])).map(g => g[0]),
        online: online.has(a[0])
      }));
    for (const u of rows) {
      u.sudo = u.groups.some(x => ['sudo', 'wheel', 'admin'].includes(x));
      const [ll, k] = await Promise.all([
        tryRun(['lastlog', '-u', u.name]),
        tryRun(['cat', path.join(u.home, '.ssh', 'authorized_keys')])
      ]);
      u.lastLogin = ll?.split('\n').slice(1).join(' ').trim() || '';
      u.keys = parseKeys(k || '').map(({ line, ...x }) => x);
    }
    return { users: rows, logins: parseLast(last || '') };
  }
  async function updates(refresh = false) {
    if (!refresh && cache && Date.now() - cache.time < 600000) return cache.value;
    const apt = await installed('apt'),
      dnf = !apt && (await installed('dnf'));
    if (refresh) {
      if (!apt) throw Object.assign(Error('apt o‘rnatilmagan'), { status: 409 });
      await run(['apt-get', 'update'], { timeout: 600000 });
    }
    let packages = [];
    if (apt) packages = parseApt((await run(['apt', 'list', '--upgradable'], { timeout: 120000 })).stdout);
    else if (dnf) {
      const s = await tryRun(['sh', '-c', 'dnf -q check-update; c=$?; [ "$c" -eq 0 ] || [ "$c" -eq 100 ]']);
      packages = parseDnf(s || '');
    }
    const reboot = await read('/var/run/reboot-required', 'utf8').then(
        () => true,
        () => false
      ),
      rebootPackages = (await read('/var/run/reboot-required.pkgs', 'utf8').catch(() => ''))
        .split('\n')
        .filter(Boolean);
    const value = {
      installed: apt || dnf,
      manager: apt ? 'apt' : dnf ? 'dnf' : null,
      packages,
      reboot,
      rebootPackages
    };
    cache = { time: Date.now(), value };
    return value;
  }
  async function buildOverview(totp) {
    const [s, f, b, u, c, p, us] = await Promise.all([
      ssh(),
      firewall(),
      fail2ban(),
      updates(),
      sshd(),
      ports(),
      users()
    ]);
    const findings = [];
    const add = (id, severity, title, detail, tab) =>
      findings.push({ id, severity, title, detail: String(detail), tab });
    const rootKeyOnly = ['prohibit-password', 'without-password', 'forced-commands-only'].includes(c.permitrootlogin);
    add(
      'root',
      c.permitrootlogin === 'yes' ? 'high' : rootKeyOnly ? 'low' : 'ok',
      'Root SSH kirishi',
      rootKeyOnly ? 'Root faqat SSH kalit bilan kira oladi' : c.permitrootlogin || 'Noma’lum',
      'ssh'
    );
    add(
      'password',
      c.passwordauthentication === 'yes' ? 'medium' : 'ok',
      'Parol orqali SSH',
      c.passwordauthentication || 'Noma’lum',
      'ssh'
    );
    add(
      'firewall',
      !f.installed || !f.active ? 'high' : 'ok',
      'Firewall',
      !f.installed ? 'O‘rnatilmagan' : f.active ? 'Faol' : 'Faol emas',
      'firewall'
    );
    add(
      'fail2ban',
      !b.installed || !b.jails.some(x => x.name === 'sshd') ? 'medium' : 'ok',
      'Fail2ban',
      !b.installed ? 'O‘rnatilmagan' : b.jails.map(x => x.name).join(', '),
      'fail2ban'
    );
    const sec = u.packages.filter(x => x.security).length;
    add('updates', sec ? 'high' : 'ok', 'Xavfsizlik yangilanishlari', sec, 'updates');
    add('reboot', u.reboot ? 'medium' : 'ok', 'Qayta yuklash', u.reboot ? 'Kerak' : 'Kerak emas', 'updates');
    add('attempts', s.totals.failed > 100 ? 'high' : 'ok', 'SSH urinishlari', s.totals.failed, 'ssh');
    const exposed = p
      .filter(
        x =>
          x.scope === 'public' &&
          ![22, 80, 443, c.port].includes(x.port) &&
          (/^tcp6?$/.test(x.proto) || (/^udp6?$/.test(x.proto) && x.port < 32768))
      )
      .filter(
        (x, i, a) => a.findIndex(y => y.proto.replace('6', '') === x.proto.replace('6', '') && y.port === x.port) === i
      );
    const portDetail =
      exposed
        .slice(0, 10)
        .map(x => `${x.port} (${x.process || '—'})`)
        .join(', ') + (exposed.length > 10 ? ` +${exposed.length - 10} ta` : '');
    add('ports', exposed.length ? 'medium' : 'ok', 'Ochiq portlar', portDetail || 'Yo‘q', 'ports');
    add('2fa', totp ? 'ok' : 'high', 'Panel 2FA', totp ? 'Yoqilgan' : 'O‘chirilgan', 'overview');
    add(
      'sudo',
      'low',
      'Sudo foydalanuvchilari',
      us.users
        .filter(x => x.sudo)
        .map(x => x.name)
        .join(', ') || 'Yo‘q',
      'users'
    );
    return {
      findings,
      score: Math.max(0, 100 - findings.reduce((n, x) => n + { high: 20, medium: 10, low: 2, ok: 0 }[x.severity], 0))
    };
  }
  async function overview(totp) {
    const now = Date.now();
    if (overviewCache && overviewCache.totp === totp && (overviewCache.promise || now - overviewCache.time < 60000))
      return overviewCache.promise || overviewCache.value;
    const generation = overviewGeneration;
    const promise = buildOverview(totp);
    overviewCache = { totp, promise };
    try {
      const value = await promise;
      if (generation === overviewGeneration && overviewCache?.promise === promise)
        overviewCache = { totp, time: Date.now(), value };
      return value;
    } catch (e) {
      if (overviewCache?.promise === promise) overviewCache = null;
      throw e;
    }
  }
  async function handle(req, res, url, json, auth) {
    if (!url.pathname.startsWith('/api/security/')) return false;
    const send = (status, obj) => {
      if (
        status >= 200 &&
        status < 300 &&
        (req.method === 'POST' ||
          req.method === 'DELETE' ||
          (url.pathname === '/api/security/updates' && url.searchParams.has('refresh')))
      )
        invalidateOverview();
      json(res, status, obj);
      return true;
    };
    try {
      const method = req.method,
        p = url.pathname;
      if (method === 'GET') {
        if (p === '/api/security/ssh') {
          const d = url.searchParams.get('days') || '1';
          if (!['1', '7'].includes(d)) return send(400, { error: 'Oraliq noto‘g‘ri' });
          return send(200, await ssh(+d));
        }
        if (p === '/api/security/fail2ban') return send(200, await fail2ban());
        if (p === '/api/security/firewall') return send(200, { ...(await firewall()), ssh: await sshd() });
        if (p === '/api/security/users') return send(200, await users());
        if (p === '/api/security/sshd') return send(200, await sshd());
        if (p === '/api/security/updates') {
          const r = url.searchParams.get('refresh');
          if (r !== null && r !== '1') return send(400, { error: 'So‘rov noto‘g‘ri' });
          if (r && !auth.requireSudo(req, res, json)) return true;
          if (r) auth.audit(req, 'security.updates.refresh', {});
          return send(200, await updates(!!r));
        }
        if (p === '/api/security/overview') {
          return send(200, await overview(auth.totpEnabled()));
        }
        const jm = p.match(/^\/api\/security\/jobs\/([a-f0-9]{32})$/);
        if (jm) return job?.id === jm[1] ? send(200, job) : send(404, { error: 'Vazifa topilmadi' });
        return send(404, { error: 'Topilmadi' });
      }
      if (!['POST', 'DELETE'].includes(method)) return send(405, { error: 'Usul noto‘g‘ri' });
      if (!auth.requireSudo(req, res, json)) return true;
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 16384) return send(413, { error: 'So‘rov juda katta' });
      }
      let b;
      try {
        b = JSON.parse(raw || '{}');
      } catch {
        return send(400, { error: 'So‘rov noto‘g‘ri' });
      }
      if (method === 'POST' && /^\/api\/security\/fail2ban\/(ban|unban)$/.test(p)) {
        const action = p.split('/').pop();
        if (!validJail(b.jail) || !net.isIP(b.ip)) return send(400, { error: 'Jail yoki IP noto‘g‘ri' });
        if (!(await installed('fail2ban-client'))) return send(409, { error: 'Fail2ban o‘rnatilmagan' });
        const j = await fail2ban();
        if (!j.jails.some(x => x.name === b.jail)) return send(404, { error: 'Jail topilmadi' });
        auth.audit(req, 'security.fail2ban.' + action, { jail: b.jail, ip: b.ip });
        await run(['fail2ban-client', 'set', b.jail, action === 'ban' ? 'banip' : 'unbanip', b.ip]);
        return send(200, { ok: true });
      }
      if (p.startsWith('/api/security/firewall/')) {
        if (!(await installed('ufw'))) return send(409, { error: 'UFW o‘rnatilmagan' });
        if (method === 'POST' && p.endsWith('/rules')) {
          if (!validRule(b)) return send(400, { error: 'Qoida noto‘g‘ri' });
          const a = ['ufw', b.action];
          if (b.proto !== 'any') a.push('proto', b.proto);
          a.push('from', b.from, 'to', 'any', 'port', b.port);
          if (b.comment) a.push('comment', b.comment);
          auth.audit(req, 'security.firewall.add', b);
          await run(a);
          return send(200, { ok: true });
        }
        const m = p.match(/\/rules\/(\d+)$/);
        if (method === 'DELETE' && m) {
          const n = +m[1],
            f = await firewall(),
            c = await sshd();
          if (!f.active)
            return send(409, { error: 'Faol bo‘lmagan firewall qoidalarini raqam bilan o‘chirib bo‘lmaydi' });
          if (!Number.isSafeInteger(n) || !f.rules.some(x => x.num === n))
            return send(404, { error: 'Qoida topilmadi' });
          if (!canDeleteRule(f.rules, n, c.port))
            return send(409, { error: 'SSH uchun oxirgi ruxsat qoidasini o‘chirib bo‘lmaydi' });
          auth.audit(req, 'security.firewall.delete', { num: n });
          await run(['ufw', '--force', 'delete', String(n)]);
          return send(200, { ok: true });
        }
        if (method === 'POST' && ['/api/security/firewall/enable', '/api/security/firewall/disable'].includes(p)) {
          const action = p.split('/').pop();
          if (action === 'enable') {
            const [f, c] = await Promise.all([firewall(), sshd()]);
            if (!f.rules.some(x => allowsSsh(x, c.port)))
              return send(409, { error: 'Avval SSH portiga ruxsat qo‘shing' });
          }
          auth.audit(req, 'security.firewall.' + action, {});
          await run(action === 'enable' ? ['ufw', '--force', 'enable'] : ['ufw', 'disable']);
          return send(200, { ok: true });
        }
      }
      const km = p.match(/^\/api\/security\/users\/([^/]+)\/keys(?:\/([^/]+))?$/);
      if (km) {
        const name = decodeURIComponent(km[1]),
          fingerprint = km[2] ? decodeURIComponent(km[2]) : '';
        if (!validUser(name)) return send(400, { error: 'Foydalanuvchi noto‘g‘ri' });
        const user = (await users()).users.find(x => x.name === name);
        if (!user) return send(404, { error: 'Foydalanuvchi topilmadi' });
        const dir = path.join(user.home, '.ssh'),
          file = path.join(dir, 'authorized_keys'),
          existing = await tryRun(['cat', file]);
        if (existing === null) {
          const test = await tryRun(['sh', '-c', 'test ! -e "$1"', 'sh', file]);
          if (test === null) return send(409, { error: 'Kalit faylini o‘qib bo‘lmadi' });
        }
        let content = existing || '';
        if (method === 'POST' && !fingerprint) {
          if (!validKey(b.key)) return send(400, { error: 'Kalit noto‘g‘ri' });
          content = content.replace(/\n?$/, '\n') + b.key + '\n';
        } else if (method === 'DELETE' && /^SHA256:[A-Za-z0-9+/]{43}$/.test(fingerprint)) {
          const keys = parseKeys(content),
            target = keys.find(x => x.fingerprint === fingerprint);
          if (!target) return send(404, { error: 'Kalit topilmadi' });
          if (!canDeleteKey(name, keys, fingerprint, (await sshd()).passwordauthentication))
            return send(409, { error: 'Root uchun oxirgi kalitni o‘chirib bo‘lmaydi' });
          content = content
            .split('\n')
            .filter(l => !parseKeys(l).some(x => x.fingerprint === fingerprint))
            .join('\n');
        } else return send(400, { error: 'So‘rov noto‘g‘ri' });
        auth.audit(req, 'security.key.' + (method === 'POST' ? 'add' : 'delete'), {
          user: name,
          fingerprint: method === 'POST' ? parseKeys(b.key)[0].fingerprint : fingerprint
        });
        await run(
          [
            'sh',
            '-c',
            'umask 077; mkdir -p "$1" && cat > "$2.tmp" && chown "$3" "$1" "$2.tmp" && mv "$2.tmp" "$2"',
            'sh',
            dir,
            file,
            name
          ],
          { input: content }
        );
        return send(200, { ok: true });
      }
      if (method === 'POST' && p === '/api/security/updates/upgrade') {
        if (job?.status === 'running') return send(409, { error: 'Yangilash allaqachon ishlayapti' });
        if (!(await installed('apt-get'))) return send(409, { error: 'apt o‘rnatilmagan' });
        job = { id: crypto.randomBytes(16).toString('hex'), status: 'running', output: '' };
        const current = job;
        auth.audit(req, 'security.upgrade.start', { id: job.id });
        run(
          [
            'sh',
            '-c',
            'apt-get update && DEBIAN_FRONTEND=noninteractive apt-get -y -o Dpkg::Options::=--force-confold upgrade'
          ],
          {
            timeout: 1800000,
            maxBuffer: 50 * 1024 * 1024,
            onOutput: chunk => {
              current.output = (current.output + chunk).slice(-204800);
            }
          }
        )
          .then(
            r => {
              if (!current.output) current.output = (r.stdout + '\n' + r.stderr).slice(-204800);
              current.status = 'complete';
              cache = null;
              invalidateOverview();
            },
            e => {
              current.output = (current.output + '\n' + e.message).slice(-204800);
              current.status = 'failed';
              cache = null;
              invalidateOverview();
            }
          )
          .finally(() => auth.audit(req, 'security.upgrade.finish', { id: current.id, status: current.status }));
        return send(202, { id: job.id });
      }
      return send(404, { error: 'Topilmadi' });
    } catch (e) {
      return send(e.status || 500, { error: e.message });
    }
  }
  return { handle, ssh, fail2ban, firewall, sshd, users, updates, overview };
}
module.exports = {
  createSecurity,
  parseSshLine,
  parseSshLogs,
  parseJails,
  parseFail2ban,
  parseUfw,
  parseUfwAdded,
  allowsSsh,
  canDeleteRule,
  parseSshd,
  parseLast,
  parseKeys,
  validKey,
  canDeleteKey,
  parseApt,
  parseDnf,
  validJail,
  validUser,
  validAddress,
  validRule
};
