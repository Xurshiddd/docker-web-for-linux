'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startServer, password } = require('./helpers/server');

async function server(t, options) {
  try {
    const instance = await startServer(options);
    t.after(() => instance.stop());
    return instance;
  } catch (error) {
    if (/listen EPERM|listen EACCES/.test(error.message)) {
      t.skip('Sandbox lokal port ochishga ruxsat bermaydi');
      return null;
    }
    throw error;
  }
}

test('HTTP: login, 2FA, cookie, origin, sessiya va xavfsizlik sarlavhalari', async t => {
  const s = await server(t);
  if (!s) return;
  const health = await s.request('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.match(health.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await s.request('/api/status')).status, 401);
  assert.equal(
    (await s.request('/api/auth/login', { method: 'POST', requestOrigin: 'http://evil.test', body: {} })).status,
    403
  );
  assert.equal((await s.request('/api/auth/login', { method: 'POST', requestOrigin: null, body: {} })).status, 403);
  assert.equal(
    (await s.request('/api/auth/login', { method: 'POST', body: { username: 'tester', password: 'wrong' } })).status,
    401
  );
  const first = await s.request('/api/auth/login', { method: 'POST', body: { username: 'tester', password } });
  assert.equal(first.body.step, 'totp');
  assert.equal(
    (await s.request('/api/auth/totp', { method: 'POST', body: { ticket: first.body.ticket, code: 'invalid' } }))
      .status,
    401
  );
  const login = await s.request('/api/auth/totp', {
    method: 'POST',
    body: { ticket: first.body.ticket, code: s.totp(-1) }
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  assert.match(setCookie, /; Secure/i);
  const cookie = setCookie.split(';')[0];
  assert.equal((await s.request('/api/auth/me', { cookie })).status, 200);
  assert.equal((await s.request('/api/auth/logout', { method: 'POST', cookie })).status, 200);
  assert.equal((await s.request('/api/auth/me', { cookie })).status, 401);
});

test('HTTP: xato urinishlar bloklanadi', async t => {
  const s = await server(t);
  if (!s) return;
  for (let i = 0; i < 5; i++) {
    const result = await s.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'tester', password: 'wrong' }
    });
    assert.equal(result.status, 401);
  }
  assert.equal(
    (await s.request('/api/auth/login', { method: 'POST', body: { username: 'tester', password } })).status,
    429
  );
});

test('HTTP: sudo muddati, Docker argumentlari, audit va nom validatsiyasi', async t => {
  const s = await server(t, { env: { SUDO_DURATION_MS: '3000' } });
  if (!s) return;
  const cookie = await s.login();
  const service = '/api/host/services/example.service/stop';
  assert.equal((await s.request(service, { method: 'POST', cookie })).status, 403);
  assert.equal((await s.request('/api/auth/sudo', { method: 'POST', cookie, body: { code: s.totp() } })).status, 200);
  assert.equal((await s.request(service, { method: 'POST', cookie })).status, 200);
  for (const action of ['start', 'stop']) {
    assert.equal((await s.request(`/api/containers/example/${action}`, { method: 'POST', cookie })).status, 200);
  }
  for (const name of ['..%2Fbad', 'bad%3Bname', 'bad%20name']) {
    assert.equal((await s.request(`/api/containers/${name}/start`, { method: 'POST', cookie })).status, 400);
  }
  const calls = fs.readFileSync(s.log, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(calls.some(args => JSON.stringify(args) === JSON.stringify(['start', 'example'])));
  assert.ok(calls.some(args => JSON.stringify(args) === JSON.stringify(['stop', 'example'])));
  assert.ok(calls.some(args => args[0] === 'run' && args.slice(-4).join(' ') === 'systemctl stop -- example.service'));
  const audit = fs.readFileSync(`${s.dir}/audit.log`, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(audit.some(row => row.action === 'service.stop'));
  assert.ok(audit.some(row => row.action === 'api' && row.path === '/api/containers/example/start'));
  assert.ok(audit.some(row => row.action === 'api' && row.path === '/api/containers/example/stop'));
  await new Promise(resolve => setTimeout(resolve, 3100));
  assert.equal((await s.request(service, { method: 'POST', cookie })).status, 403);
});

test('HTTP: ALLOWED_IPS health uchun istisno beradi', async t => {
  const s = await server(t, { env: { ALLOWED_IPS: '192.0.2.1' } });
  if (!s) return;
  assert.equal((await s.request('/api/health')).status, 200);
  assert.equal((await s.request('/api/auth/status')).status, 403);
});
