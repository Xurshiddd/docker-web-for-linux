'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const users = require('./users');
const dir = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const file = path.join(dir, 'tokens.json');

function load() {
  try {
    const items = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(items)) throw Error('tokens.json noto‘g‘ri');
    return items;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function save(items) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = file + '.' + crypto.randomBytes(8).toString('hex');
  try {
    fs.writeFileSync(temp, JSON.stringify(items, null, 2), { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
    fs.chmodSync(file, 0o600);
  } finally {
    try {
      fs.unlinkSync(temp);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}

function publicItem(item) {
  const { hash, ...result } = item;
  return result;
}

function active(item, now = Date.now()) {
  return !item.revokedAt && (item.expiresAt === null || Date.parse(item.expiresAt) > now);
}

function create(userId, name, days, scope) {
  if (typeof name !== 'string' || !name.trim() || name.length > 64) throw Error('Token nomi noto‘g‘ri');
  if (![30, 90, 365, null].includes(days)) throw Error('Token muddati noto‘g‘ri');
  if (!['read', 'role'].includes(scope)) throw Error('Token huquqi noto‘g‘ri');
  const items = load();
  if (items.filter(item => item.userId === userId && active(item)).length >= 20)
    throw Error('Faol tokenlar soni 20 tadan oshmasligi kerak');
  const token = 'ddp_' + crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const item = {
    id: crypto.randomUUID(),
    userId,
    name,
    scope,
    createdAt: new Date(now).toISOString(),
    expiresAt: days === null ? null : new Date(now + days * 86400000).toISOString(),
    lastUsedAt: null,
    lastUsedIp: null,
    revokedAt: null,
    hash: crypto.createHash('sha256').update(token).digest('hex')
  };
  items.push(item);
  save(items);
  return { token, item: publicItem(item) };
}

function verify(token, ip) {
  if (typeof token !== 'string' || !/^ddp_[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const digest = crypto.createHash('sha256').update(token).digest();
  const items = load();
  const item = items.find(
    row =>
      typeof row.hash === 'string' &&
      /^[a-f0-9]{64}$/.test(row.hash) &&
      crypto.timingSafeEqual(digest, Buffer.from(row.hash, 'hex'))
  );
  if (!item || !active(item)) return null;
  const user = users.find(item.userId);
  if (!user || user.disabled) return null;
  const now = Date.now();
  if (!item.lastUsedAt || now - Date.parse(item.lastUsedAt) >= 60000) {
    item.lastUsedAt = new Date(now).toISOString();
    item.lastUsedIp = ip;
    save(items);
  }
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    sudoUntil: 0,
    tokenId: item.id,
    tokenName: item.name,
    readOnly: item.scope === 'read'
  };
}

function removeUser(userId) {
  const items = load();
  const remaining = items.filter(item => item.userId !== userId);
  if (remaining.length !== items.length) save(remaining);
}

async function handle(req, res, url, json, auth) {
  if (!/^\/api\/tokens(?:\/|$)/.test(url.pathname)) return false;
  const session = auth.getSession(req);
  if (!session || session.tokenId) return (json(res, 403, { error: 'Ruxsat yo‘q' }), true);
  try {
    if (url.pathname === '/api/tokens' && req.method === 'GET') {
      const all = session.role === 'admin' && url.searchParams.get('all') === '1';
      const items = load()
        .filter(item => all || item.userId === session.id)
        .map(item => {
          const result = publicItem(item);
          if (all) result.username = users.find(item.userId)?.username || '';
          return result;
        });
      return (json(res, 200, { items }), true);
    }
    if (url.pathname === '/api/tokens' && req.method === 'POST') {
      if (!auth.requireSudo(req, res, json)) return true;
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) throw Error('So‘rov juda katta');
      }
      const data = JSON.parse(body || '{}');
      const result = create(session.id, data.name, data.days, data.scope);
      auth.audit(req, 'token.create', { tokenId: result.item.id, tokenName: result.item.name });
      return (json(res, 201, result), true);
    }
    const match = url.pathname.match(/^\/api\/tokens\/([0-9a-f-]{36})$/);
    if (match && req.method === 'DELETE') {
      const items = load();
      const item = items.find(row => row.id === match[1] && (row.userId === session.id || session.role === 'admin'));
      if (!item) return (json(res, 404, { error: 'Token topilmadi' }), true);
      if (!item.revokedAt) {
        item.revokedAt = new Date().toISOString();
        save(items);
      }
      auth.audit(req, 'token.revoke', { tokenId: item.id, tokenName: item.name });
      return (json(res, 200, { ok: true }), true);
    }
    return (json(res, 404, { error: 'Topilmadi' }), true);
  } catch (error) {
    return (json(res, 400, { error: error.message }), true);
  }
}

module.exports = { create, verify, removeUser, handle, load, file };
