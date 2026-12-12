'use strict';
// Bitta foydalanuvchi uchun kirish: parol (scrypt), ixtiyoriy TOTP 2FA, sessiyalar, brute-force himoyasi va audit log.
const crypto = require('crypto'),
  fs = require('fs'),
  path = require('path');

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const configFile = path.join(dataDir, 'auth.json');
const auditFile = path.join(dataDir, 'audit.log');
const COOKIE = 'dd_session';
const SESSION_IDLE = 2 * 3600e3,
  SESSION_MAX = 12 * 3600e3;
const MAX_FAILS = 5,
  FAIL_WINDOW = 15 * 60e3,
  BLOCK_TIME = 15 * 60e3;
const cookieSecure = process.env.COOKIE_SECURE !== '0';
const { clientIp } = require('./ipfilter');
const users = require('./users');
const tokens = require('./tokens');

const sessions = new Map(),
  failures = new Map(),
  tickets = new Map();
const TICKET_LIFETIME = 5 * 60e3;
const configuredSudoMs = Number(process.env.SUDO_DURATION_MS);
const SUDO_DURATION =
  Number.isSafeInteger(configuredSudoMs) && configuredSudoMs > 0 && configuredSudoMs <= 600000
    ? configuredSudoMs
    : 600000;
const lastTotpSteps = new Map();

function loadConfig() {
  return users.load()[0] || null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16),
    N = 32768,
    r = 8,
    p = 1;
  const hash = crypto.scryptSync(password, salt, 64, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(password, stored) {
  const [kind, N, r, p, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'base64'), expected.length, {
    N: +N,
    r: +r,
    p: +p,
    maxmem: 64 * 1024 * 1024
  });
  return crypto.timingSafeEqual(actual, expected);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buf) {
  let bits = 0,
    val = 0,
    out = '';
  for (const b of buf) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
    val &= (1 << bits) - 1;
  }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function base32Decode(s) {
  let bits = 0,
    val = 0;
  const out = [];
  for (const c of s.toUpperCase().replace(/[\s=]/g, '')) {
    const i = B32.indexOf(c);
    if (i < 0) throw Error('base32');
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
    val &= (1 << bits) - 1;
  }
  return Buffer.from(out);
}
function hotp(key, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(msg).digest(),
    o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// Qayta ishlatilgan kodni rad etadi (replay himoyasi).
function verifyTotp(secret, code, commit = true) {
  if (!/^\d{6}$/.test(String(code || ''))) return false;
  const key = base32Decode(secret),
    now = Math.floor(Date.now() / 30000);
  for (const step of [now - 1, now, now + 1]) {
    if (step <= (lastTotpSteps.get(secret) || 0)) continue;
    if (crypto.timingSafeEqual(Buffer.from(hotp(key, step)), Buffer.from(String(code)))) {
      if (commit) lastTotpSteps.set(secret, step);
      return true;
    }
  }
  return false;
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0)
      try {
        out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
      } catch {}
  }
  return out;
}
function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${cookieSecure ? '; Secure' : ''}`;
}

function audit(req, action, extra = {}) {
  const session = req ? getSession(req) : null;
  const username = session ? session.username : '';
  const actor = session?.tokenId ? { actor: `${username} (token:${session.tokenName})` } : {};
  const line =
    JSON.stringify({
      ...actor,
      time: new Date().toISOString(),
      ip: req ? clientIp(req) : '',
      action,
      ...extra,
      username: username || extra.username || ''
    }) + '\n';
  try {
    require('./log-storage').append(auditFile, line);
  } catch (e) {
    console.error('Audit:', e.message);
  }
}
async function readAudit(limit = 300, username = '') {
  const rows = [];
  for (const file of [auditFile, auditFile + '.1']) {
    if (rows.length >= limit) break;
    try {
      const text = await fs.promises.readFile(file, 'utf8');
      for (const line of text.trim().split('\n').reverse()) {
        try {
          const row = JSON.parse(line);
          if (!username || row.username === username) rows.push(row);
        } catch {}
        if (rows.length >= limit) break;
      }
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  return rows;
}

function getSession(req) {
  if (/^Bearer(?:\s|$)/i.test(String(req.headers.authorization || ''))) {
    if (req.tokenAuthentication !== undefined) return req.tokenAuthentication;
    const ip = clientIp(req);
    if (blocked(ip)) {
      req.tokenBlocked = true;
      req.tokenAuthentication = null;
      return null;
    }
    const match = String(req.headers.authorization).match(/^Bearer\s+(\S+)$/i);
    const session = match ? tokens.verify(match[1], ip) : null;
    if (!session && recordFailure(ip)) req.tokenBlocked = true;
    req.tokenAuthentication = session;
    return session;
  }
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const id = crypto.createHash('sha256').update(token).digest('hex'),
    s = sessions.get(id),
    now = Date.now();
  if (!s) return null;
  if (now - s.lastSeen > SESSION_IDLE || now - s.created > SESSION_MAX) {
    sessions.delete(id);
    return null;
  }
  const user = s.userId ? users.find(s.userId) : users.byName(s.username);
  if (
    !user ||
    user.disabled ||
    (s.passwordHash && (s.passwordHash !== user.passwordHash || s.totpSecret !== user.totpSecret))
  ) {
    sessions.delete(id);
    return null;
  }
  s.userId = user.id;
  s.lastSeen = now;
  const { passwordHash, totpSecret, ...details } = s;
  return { ...details, sessionId: id, id: user.id, username: user.username, role: user.role };
}

function createSession(req, res, ip, user) {
  failures.delete(ip);
  const token = crypto.randomBytes(32).toString('base64url'),
    id = crypto.createHash('sha256').update(token).digest('hex');
  sessions.set(id, {
    userId: user.id,
    username: user.username,
    passwordHash: user.passwordHash,
    totpSecret: user.totpSecret,
    created: Date.now(),
    lastSeen: Date.now(),
    ip,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200)
  });
  audit(req, 'login.success', { username: user.username });
  res.setHeader('Set-Cookie', cookie(token, SESSION_MAX / 1000));
}
function ticketHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function blocked(ip) {
  const f = failures.get(ip);
  return f && f.blockedUntil > Date.now() ? f.blockedUntil : 0;
}
function recordFailure(ip) {
  const now = Date.now(),
    f = failures.get(ip) || { times: [], blockedUntil: 0 };
  f.times = f.times.filter(t => now - t < FAIL_WINDOW);
  f.times.push(now);
  if (f.times.length >= MAX_FAILS) {
    f.blockedUntil = now + BLOCK_TIME;
    f.times = [];
  }
  failures.set(ip, f);
  return f.blockedUntil > now;
}
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions)
    if (now - s.lastSeen > SESSION_IDLE || now - s.created > SESSION_MAX) sessions.delete(id);
  for (const [ip, f] of failures)
    if (f.blockedUntil < now && !f.times.some(t => now - t < FAIL_WINDOW)) failures.delete(ip);
  for (const [id, ticket] of tickets) if (now - ticket.created >= TICKET_LIFETIME) tickets.delete(id);
}, 60e3).unref();

async function readJson(req) {
  let s = '';
  for await (const c of req) {
    s += c;
    if (s.length > 4096) throw Error('So‘rov juda katta');
  }
  return JSON.parse(s || '{}');
}

function sudoActive(session, now = Date.now()) {
  return !!session && Number.isFinite(session.sudoUntil) && session.sudoUntil > now;
}
function requireSudo(req, res, json) {
  if (sudoActive(getSession(req))) return true;
  json(res, 403, { error: 'Bu amal uchun 2FA tasdig‘i kerak', sudo: true });
  return false;
}

// /api/auth/* yo‘llari. true qaytarsa, so‘rovga javob berilgan.
async function handle(req, res, url, json) {
  let config = loadConfig();
  if (url.pathname === '/api/auth/status' && req.method === 'GET')
    return (json(res, 200, { configured: !!config, totp: !!config?.totpSecret, loggedIn: !!getSession(req) }), true);
  if (url.pathname.startsWith('/api/auth/invite/') && req.method === 'POST') {
    const ip = clientIp(req);
    if (blocked(ip)) return (json(res, 429, { error: 'Juda ko‘p urinish' }), true);
    const b = await readJson(req);
    const item = users.invite(b.token);
    if (!item) {
      recordFailure(ip);
      return (json(res, 401, { error: 'Taklif yaroqsiz yoki muddati tugagan' }), true);
    }
    if (url.pathname === '/api/auth/invite/info') return (json(res, 200, { username: item.user.username }), true);
    if (url.pathname === '/api/auth/invite/start') {
      const secret = base32Encode(crypto.randomBytes(20));
      users.startInvite(b.token, secret);
      const uri = `otpauth://totp/${encodeURIComponent('Docker Dashboard:' + item.user.username)}?secret=${secret}&issuer=${encodeURIComponent('Docker Dashboard')}`;
      return (json(res, 200, { totpSecret: secret, uri }), true);
    }
    if (url.pathname === '/api/auth/invite/accept') {
      if (typeof b.password !== 'string' || b.password.length < 12 || b.password.length > 1024)
        return (json(res, 400, { error: 'Parol kamida 12 belgidan iborat bo‘lsin' }), true);
      if (!item.entry.secret || b.totpSecret !== item.entry.secret || !verifyTotp(item.entry.secret, b.totpCode)) {
        recordFailure(ip);
        return (json(res, 401, { error: '2FA kodi noto‘g‘ri' }), true);
      }
      item.user.passwordHash = hashPassword(b.password);
      item.user.passwordChanged = new Date().toISOString();
      item.user.totpSecret = item.entry.secret;
      users.save();
      users.consume(b.token);
      revokeUserSessions(item.user.id);
      createSession(req, res, ip, item.user);
      audit(req, 'invite.accept', { username: item.user.username });
      return (json(res, 200, { ok: true }), true);
    }
    return false;
  }
  if (url.pathname === '/api/auth/login' && req.method === 'POST') {
    const ip = clientIp(req),
      until = blocked(ip);
    if (until)
      return (
        json(res, 429, {
          error: `Juda ko‘p xato urinish. ${Math.ceil((until - Date.now()) / 60000)} daqiqadan keyin urinib ko‘ring`
        }),
        true
      );
    if (!config)
      return (json(res, 503, { error: 'Panel sozlanmagan: serverda `node auth.js setup` buyrug‘ini bajaring' }), true);
    const b = await readJson(req);
    config = typeof b.username === 'string' ? users.byName(b.username) : null;
    const okUser =
      typeof b.username === 'string' &&
      b.username.length <= 128 &&
      crypto.timingSafeEqual(
        crypto.createHash('sha256').update(b.username).digest(),
        crypto
          .createHash('sha256')
          .update(config?.username || '')
          .digest()
      );
    const okPass =
      typeof b.password === 'string' && b.password.length <= 1024 && verifyPassword(b.password, config?.passwordHash);
    if (!(okUser && okPass && !config.disabled)) {
      const nowBlocked = recordFailure(ip);
      audit(req, 'login.failed', { username: String(b.username || '').slice(0, 64), reason: 'password' });
      if (nowBlocked) audit(req, 'login.blocked');
      await new Promise(r => setTimeout(r, 800));
      return (json(res, 401, { error: 'Login yoki parol noto‘g‘ri' }), true);
    }
    if (!config.totpSecret) {
      const token = users.invitation(config.id);
      return (json(res, 200, { step: 'setup', invite: token }), true);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    if (tickets.size >= 100) tickets.delete(tickets.keys().next().value);
    tickets.set(ticketHash(token), {
      ip,
      userId: config.id,
      passwordHash: config.passwordHash,
      totpSecret: config.totpSecret,
      created: Date.now(),
      attempts: 0
    });
    audit(req, 'login.password_ok');
    return (json(res, 200, { step: 'totp', ticket: token, expiresIn: 300 }), true);
  }
  if (url.pathname === '/api/auth/totp' && req.method === 'POST') {
    const ip = clientIp(req),
      until = blocked(ip);
    if (until)
      return (
        json(res, 429, {
          error: `Juda ko‘p xato urinish. ${Math.ceil((until - Date.now()) / 60000)} daqiqadan keyin urinib ko‘ring`
        }),
        true
      );
    const b = await readJson(req);
    const id = typeof b.ticket === 'string' ? ticketHash(b.ticket) : '',
      ticket = tickets.get(id);
    config = ticket ? users.find(ticket.userId) : null;
    if (
      !ticket ||
      config?.disabled ||
      ticket.passwordHash !== config?.passwordHash ||
      ticket.totpSecret !== config?.totpSecret ||
      Date.now() - ticket.created >= TICKET_LIFETIME ||
      ticket.ip !== ip ||
      !config?.totpSecret
    ) {
      if (ticket && (Date.now() - ticket.created >= TICKET_LIFETIME || !config?.totpSecret)) tickets.delete(id);
      return (json(res, 401, { error: 'Sessiya muddati tugadi, qaytadan kiring', restart: true }), true);
    }
    if (!verifyTotp(config.totpSecret, b.code)) {
      ticket.attempts++;
      const attemptsLeft = Math.max(0, 5 - ticket.attempts),
        nowBlocked = recordFailure(ip);
      if (!attemptsLeft) tickets.delete(id);
      audit(req, 'login.failed', { reason: 'totp' });
      if (nowBlocked) audit(req, 'login.blocked');
      await new Promise(r => setTimeout(r, 800));
      return (
        json(res, 401, { error: '2FA kodi noto‘g‘ri', attemptsLeft, ...(!attemptsLeft ? { restart: true } : {}) }),
        true
      );
    }
    tickets.delete(id);
    createSession(req, res, ip, config);
    return (json(res, 200, { ok: true }), true);
  }
  if (
    [
      '/api/auth/password',
      '/api/auth/me',
      '/api/auth/sudo',
      '/api/auth/sessions',
      '/api/auth/sessions/revoke',
      '/api/auth/sessions/revoke-others'
    ].includes(url.pathname)
  ) {
    const s = getSession(req);
    if (!s) return (json(res, 401, { error: 'Avval tizimga kiring' }), true);
    config = users.find(s.id);
    if (url.pathname === '/api/auth/password' && req.method === 'POST') {
      const ip = clientIp(req);
      if (blocked(ip)) return (json(res, 429, { error: 'Juda ko‘p urinish' }), true);
      const b = await readJson(req);
      if (typeof b.new !== 'string' || b.new.length < 12 || b.new.length > 1024)
        return (json(res, 400, { error: 'Parol kamida 12 belgidan iborat bo‘lsin' }), true);
      if (
        typeof b.old !== 'string' ||
        b.old.length > 1024 ||
        !verifyPassword(b.old, config.passwordHash) ||
        !verifyTotp(config.totpSecret, b.code)
      ) {
        recordFailure(ip);
        return (json(res, 401, { error: 'Tasdiqlash ma’lumoti noto‘g‘ri' }), true);
      }
      config.passwordHash = hashPassword(b.new);
      config.passwordChanged = new Date().toISOString();
      users.save();
      sessions.get(s.sessionId).passwordHash = config.passwordHash;
      failures.delete(ip);
      for (const [id, value] of sessions) if (value.userId === s.id && id !== s.sessionId) sessions.delete(id);
      audit(req, 'password.changed');
      return (json(res, 200, { ok: true }), true);
    }
    if (url.pathname === '/api/auth/me' && req.method === 'GET')
      return (
        json(res, 200, {
          username: config?.username,
          role: config.role,
          sudoUntil: s.sudoUntil || 0,
          totp: !!config?.totpSecret,
          session: { created: s.created, ip: s.ip }
        }),
        true
      );
    if (url.pathname === '/api/auth/sudo' && req.method === 'POST') {
      const ip = clientIp(req),
        until = blocked(ip);
      if (until) {
        audit(req, 'sudo.failed', { reason: 'blocked' });
        return (json(res, 429, { error: 'Juda ko‘p xato urinish. Keyinroq urinib ko‘ring' }), true);
      }
      const b = await readJson(req);
      let ok = false;
      if (config?.totpSecret)
        ok = typeof b.code === 'string' && /^\d{6}$/.test(b.code) && verifyTotp(config.totpSecret, b.code);
      else
        ok =
          typeof b.password === 'string' &&
          b.password.length <= 1024 &&
          verifyPassword(b.password, config?.passwordHash);
      if (!ok) {
        recordFailure(ip);
        audit(req, 'sudo.failed');
        return (json(res, 401, { error: 'Tasdiqlash ma’lumoti noto‘g‘ri' }), true);
      }
      failures.delete(ip);
      const sudoUntil = Date.now() + SUDO_DURATION;
      sessions.get(s.sessionId).sudoUntil = sudoUntil;
      audit(req, 'sudo.granted');
      return (json(res, 200, { ok: true, sudoUntil }), true);
    }
    if (url.pathname === '/api/auth/sessions' && req.method === 'GET') {
      const now = Date.now();
      const list = [];
      for (const [id, v] of sessions) {
        if (now - v.lastSeen > SESSION_IDLE || now - v.created > SESSION_MAX) {
          sessions.delete(id);
          continue;
        }
        if (v.userId !== s.id) continue;
        list.push({
          id: id.slice(0, 8),
          created: v.created,
          lastSeen: v.lastSeen,
          ip: v.ip,
          userAgent: v.userAgent,
          current: id === s.sessionId
        });
      }
      return (json(res, 200, { sessions: list }), true);
    }
    if (url.pathname === '/api/auth/sessions/revoke' && req.method === 'POST') {
      const b = await readJson(req);
      if (typeof b.id !== 'string' || !/^[a-f0-9]{8}$/.test(b.id))
        return (json(res, 400, { error: 'Sessiya identifikatori noto‘g‘ri' }), true);
      const matches = [...sessions.entries()]
        .filter(([id, v]) => v.userId === s.id && id.startsWith(b.id))
        .map(([id]) => id);
      if (matches.length !== 1) return (json(res, 409, { error: 'Sessiya topilmadi yoki identifikator noaniq' }), true);
      sessions.delete(matches[0]);
      audit(req, 'session.revoke', { id: b.id });
      return (json(res, 200, { ok: true }), true);
    }
    if (url.pathname === '/api/auth/sessions/revoke-others' && req.method === 'POST') {
      let count = 0;
      for (const [id, v] of sessions)
        if (v.userId === s.id && id !== s.sessionId) {
          sessions.delete(id);
          count++;
        }
      audit(req, 'session.revoke_others', { count });
      return (json(res, 200, { ok: true, count }), true);
    }
    return false;
  }
  if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
    const s = getSession(req);
    if (s) {
      sessions.delete(s.sessionId);
      audit(req, 'logout');
    }
    res.setHeader('Set-Cookie', cookie('', 0));
    return (json(res, 200, { ok: true }), true);
  }
  return false;
}

function revokeUserSessions(userId) {
  let count = 0;
  for (const [id, session] of sessions) {
    if (session.userId === userId) {
      sessions.delete(id);
      count++;
    }
  }
  return count;
}
function inviteLink(token) {
  const origin = (process.env.PUBLIC_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '');
  return `${origin}/login?invite=${encodeURIComponent(token)}`;
}
async function handleUsers(req, res, url, json) {
  if (!/^\/api\/users(?:\/|$)/.test(url.pathname)) return false;
  const session = getSession(req);
  if (!session) return (json(res, 401, { error: 'Avval tizimga kiring' }), true);
  if (session.role !== 'admin') return (json(res, 403, { error: 'Ruxsat yo‘q' }), true);
  if (!requireSudo(req, res, json)) return true;
  const match = url.pathname.match(/^\/api\/users\/([0-9a-f-]{36})(?:\/(reset-2fa|revoke-sessions|invite))?$/);
  try {
    if (url.pathname === '/api/users' && req.method === 'GET') {
      audit(req, 'users.list');
      return (json(res, 200, { users: users.load().map(users.publicUser) }), true);
    }
    if (url.pathname === '/api/users' && req.method === 'POST') {
      const b = await readJson(req);
      const user = users.add(b.username, b.role, hashPassword(crypto.randomBytes(32).toString('base64url')));
      const link = inviteLink(users.invitation(user.id));
      audit(req, 'users.create', { target: user.username });
      return (json(res, 201, { user: users.publicUser(user), invite: link }), true);
    }
    if (!match) return (json(res, 404, { error: 'Topilmadi' }), true);
    const user = users.find(match[1]);
    if (!user) return (json(res, 404, { error: 'Foydalanuvchi topilmadi' }), true);
    if (req.method === 'PATCH' && !match[2]) {
      const b = await readJson(req);
      if (Object.keys(b).some(key => !['role', 'disabled'].includes(key)))
        return (json(res, 400, { error: 'Maydon noto‘g‘ri' }), true);
      users.update(user.id, b, session.id);
      audit(req, 'users.update', { target: user.username, username: session.username });
      return (json(res, 200, { user: users.publicUser(user) }), true);
    }
    if (req.method === 'DELETE' && !match[2]) {
      users.update(user.id, { remove: true }, session.id);
      revokeUserSessions(user.id);
      audit(req, 'users.delete', { target: user.username });
      return (json(res, 200, { ok: true }), true);
    }
    if (req.method === 'POST' && match[2]) {
      if (match[2] === 'reset-2fa') {
        user.totpSecret = null;
        users.save();
        revokeUserSessions(user.id);
      }
      if (match[2] === 'revoke-sessions') revokeUserSessions(user.id);
      const link = match[2] === 'invite' ? inviteLink(users.invitation(user.id)) : undefined;
      audit(req, 'users.' + match[2], { target: user.username, username: session.username });
      return (json(res, 200, link ? { invite: link } : { ok: true }), true);
    }
    return (json(res, 404, { error: 'Topilmadi' }), true);
  } catch (error) {
    return (json(res, error.status || 400, { error: error.message }), true);
  }
}
function cli(command, username, role) {
  if (command === 'list-users') return users.load().map(users.publicUser);
  if (command === 'setup') {
    if (users.load().length) throw Error('Hisoblar allaqachon mavjud');
    return users.add(username, 'admin', hashPassword(role.password), role.totpSecret);
  }
  if (command === 'add-user') {
    const password = crypto.randomBytes(18).toString('base64url');
    const user = users.add(username, role, hashPassword(password));
    return { username, password, invite: inviteLink(users.invitation(user.id)) };
  }
  const user = users.byName(username);
  if (!user) throw Error('Foydalanuvchi topilmadi');
  if (command === 'set-role') users.update(user.id, { role });
  else if (command === 'disable' || command === 'enable') users.update(user.id, { disabled: command === 'disable' });
  else if (command === 'reset-2fa') {
    user.totpSecret = null;
    users.save();
    revokeUserSessions(user.id);
  } else if (command === 'reset-password') {
    const password = crypto.randomBytes(18).toString('base64url');
    user.passwordHash = hashPassword(password);
    user.passwordChanged = new Date().toISOString();
    users.save();
    revokeUserSessions(user.id);
    return { username, password, invite: inviteLink(users.invitation(user.id)) };
  } else throw Error('Noma’lum buyruq');
  return users.publicUser(user);
}

// ---- CLI: node auth.js setup ----
function ask(rl, question, hidden) {
  return new Promise(resolve => {
    if (!hidden) return rl.question(question, resolve);
    const write = rl._writeToOutput;
    rl._writeToOutput = s => {
      if (s.includes(question)) process.stdout.write(s);
    };
    rl.question(question, v => {
      rl._writeToOutput = write;
      process.stdout.write('\n');
      resolve(v);
    });
  });
}
async function setup() {
  const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  try {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    if (users.load().length) throw Error('Hisoblar allaqachon mavjud');
    const username = (await ask(rl, 'Login: ')).trim();
    if (!/^[a-zA-Z0-9_.@-]{3,64}$/.test(username)) throw Error('Login 3–64 belgi: harf, raqam, _ . @ -');
    const password = await ask(rl, 'Parol (kamida 12 belgi): ', true);
    if (password.length < 12) throw Error('Parol kamida 12 belgidan iborat bo‘lishi kerak');
    if ((await ask(rl, 'Parolni takrorlang: ', true)) !== password) throw Error('Parollar mos emas');
    let totpSecret = null;
    {
      totpSecret = base32Encode(crypto.randomBytes(20));
      const uri = `otpauth://totp/${encodeURIComponent('Docker Dashboard:' + username)}?secret=${totpSecret}&issuer=${encodeURIComponent('Docker Dashboard')}`;
      console.log(
        `\nAuthenticator ilovasiga qo‘shing:\n  Kalit: ${totpSecret}\n  URI:   ${uri}\n  (QR uchun: qrencode -t ansiutf8 '${uri}')\n`
      );
      for (let i = 0; ; i++) {
        if (verifyTotp(totpSecret, (await ask(rl, 'Ilovadagi 6 xonali kod: ')).trim(), false)) break;
        if (i >= 2) throw Error('Kod uch marta noto‘g‘ri kiritildi');
        console.log('Kod noto‘g‘ri, qayta urinib ko‘ring.');
      }
    }
    cli('setup', username, { password, totpSecret });
    console.log(`Saqlandi: ${users.file}.`);
  } catch (e) {
    console.error('Xato: ' + e.message);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}
if (require.main === module) {
  if (process.argv[2] === 'setup') setup();
  else {
    try {
      console.log(JSON.stringify(cli(process.argv[2], process.argv[3], process.argv[4]), null, 2));
    } catch (error) {
      console.error('Xato: ' + error.message);
      process.exitCode = 1;
    }
  }
}

module.exports = {
  cli,
  handleUsers,
  revokeUserSessions,
  totpEnabled: () => !!loadConfig()?.totpSecret,
  sudoActive,
  requireSudo,
  handle,
  getSession,
  audit,
  readAudit,
  clientIp,
  dataDir,
  hashPassword,
  verifyPassword,
  verifyTotp,
  hotp,
  base32Encode,
  base32Decode
};
