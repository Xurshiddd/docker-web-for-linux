'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-tokens-'));
process.env.DATA_DIR = dir;
const users = require('../users');
const tokens = require('../tokens');
const auth = require('../auth');
const { startServer } = require('./helpers/server');

test('tokenlar xeshlanadi, tekshiriladi va foydalanuvchi holatiga bog‘liq', () => {
  const user = users.add('tokenuser', 'operator', 'hash');
  const created = tokens.create(user.id, 'Test', 30, 'role');
  const rows = tokens.load();
  assert.match(created.token, /^ddp_[A-Za-z0-9_-]{43}$/);
  assert.equal(created.item.hash, undefined);
  assert.equal(rows[0].hash, crypto.createHash('sha256').update(created.token).digest('hex'));
  assert.equal(fs.readFileSync(tokens.file, 'utf8').includes(created.token), false);
  assert.equal(fs.statSync(tokens.file).mode & 0o777, 0o600);
  assert.equal(tokens.verify(created.token, '127.0.0.1').role, 'operator');
  const req = { headers: { authorization: 'Bearer ' + created.token }, socket: { remoteAddress: '127.0.0.1' } };
  let status;
  assert.equal(
    auth.requireSudo(req, {}, (_res, code) => {
      status = code;
    }),
    false
  );
  assert.equal(status, 403);
  const firstUsed = tokens.load()[0].lastUsedAt;
  tokens.verify(created.token, 'another');
  assert.equal(tokens.load()[0].lastUsedAt, firstUsed);
  assert.equal(tokens.load()[0].lastUsedIp, '127.0.0.1');
  assert.equal(tokens.verify('ddp_' + 'a'.repeat(43), 'ip'), null);
  users.update(user.id, { role: 'viewer' });
  assert.equal(tokens.verify(created.token, 'ip').role, 'viewer');
  users.update(user.id, { disabled: true });
  assert.equal(tokens.verify(created.token, 'ip'), null);
  users.update(user.id, { disabled: false });
  const expired = tokens.load();
  expired[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  fs.writeFileSync(tokens.file, JSON.stringify(expired));
  assert.equal(tokens.verify(created.token, 'ip'), null);
  expired[0].expiresAt = null;
  expired[0].revokedAt = new Date().toISOString();
  fs.writeFileSync(tokens.file, JSON.stringify(expired));
  assert.equal(tokens.verify(created.token, 'ip'), null);
  users.update(user.id, { remove: true }, 'other');
  assert.deepEqual(tokens.load(), []);
});

test('token cheklovlari va sudo', () => {
  const user = users.add('another', 'viewer', 'hash');
  for (let i = 0; i < 20; i++) tokens.create(user.id, 'T', null, 'read');
  assert.throws(() => tokens.create(user.id, 'T', null, 'read'));
  assert.throws(() => tokens.create(user.id, '', 30, 'read'));
  const item = tokens.create('new-user', 'Read', null, 'read');
  const req = { headers: { authorization: 'Bearer ' + item.token }, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(auth.getSession(req), null);
});

test('API token integratsiyasi', async t => {
  let server;
  try {
    server = await startServer({
      users: [{ username: 'tester', role: 'operator' }],
      env: { SUDO_DURATION_MS: '600000' }
    });
  } catch (error) {
    if (/listen EPERM|listen EACCES/.test(error.message)) return t.skip('Sandbox lokal port ochishga ruxsat bermaydi');
    throw error;
  }
  t.after(() => server.stop());
  const cookie = await server.login();
  const sudo = await server.request('/api/auth/sudo', {
    method: 'POST',
    cookie,
    body: { password: server.password, code: server.totp() }
  });
  assert.equal(sudo.status, 200);
  const create = async scope =>
    server.request('/api/tokens', { method: 'POST', cookie, body: { name: scope, scope, days: null } });
  const read = await create('read');
  const role = await create('role');
  assert.equal(read.status, 201);
  assert.equal(role.status, 201);
  const bearer = token => ({ authorization: 'Bearer ' + token, requestOrigin: null });
  const id = 'a'.repeat(12);
  assert.equal(
    (await server.request(`/api/containers/${id}/start`, { ...bearer(read.body.token), method: 'POST' })).status,
    403
  );
  assert.equal(
    (await server.request(`/api/containers/${id}/start`, { ...bearer(role.body.token), method: 'POST' })).status,
    200
  );
  assert.equal((await server.request('/api/users', bearer(role.body.token))).status, 403);
  assert.equal((await server.request('/api/tokens', bearer(role.body.token))).status, 403);
  assert.equal((await server.request('/api/auth/status', bearer(role.body.token))).status, 403);
  assert.equal(
    (await server.request('/api/host/services/test.service/stop', { ...bearer(role.body.token), method: 'POST' }))
      .status,
    403
  );
  assert.equal(
    (await server.request(`/api/containers/${id}/start`, { cookie, requestOrigin: null, method: 'POST' })).status,
    403
  );
  assert.equal((await server.request('/api/status', { ...bearer('ddp_' + 'x'.repeat(43)), cookie })).status, 401);
  const tokenFile = path.join(server.dir, 'tokens.json');
  const saved = JSON.parse(fs.readFileSync(tokenFile));
  saved.find(item => item.id === read.body.item.id).expiresAt = new Date(Date.now() - 1000).toISOString();
  fs.writeFileSync(tokenFile, JSON.stringify(saved));
  assert.equal((await server.request('/api/status', bearer(read.body.token))).status, 401);
  assert.equal((await server.request('/api/tokens/' + role.body.item.id, { method: 'DELETE', cookie })).status, 200);
  assert.equal((await server.request('/api/status', bearer(role.body.token))).status, 401);
  const replacement = await create('role');
  role.body.token = replacement.body.token;
  const rows = JSON.parse(fs.readFileSync(path.join(server.dir, 'users.json')));
  rows[0].role = 'viewer';
  fs.writeFileSync(path.join(server.dir, 'users.json'), JSON.stringify(rows));
  assert.equal(
    (await server.request(`/api/containers/${id}/start`, { ...bearer(role.body.token), method: 'POST' })).status,
    403
  );
  rows[0].disabled = true;
  fs.writeFileSync(path.join(server.dir, 'users.json'), JSON.stringify(rows));
  assert.equal((await server.request('/api/status', bearer(role.body.token))).status, 401);
});

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
