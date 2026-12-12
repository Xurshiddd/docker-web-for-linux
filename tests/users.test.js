'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'users-test-'));
process.env.DATA_DIR = dir;
const auth = require('../auth');
const users = require('../users');
const permissions = require('../permissions');
const secret = auth.base32Encode(crypto.randomBytes(20));
fs.writeFileSync(
  path.join(dir, 'auth.json'),
  JSON.stringify({ username: 'owner', passwordHash: auth.hashPassword('correct password'), totpSecret: secret })
);
function json(res, status, body) {
  res.status = status;
  res.body = body;
}
async function request(endpoint, body, cookie, method = 'POST') {
  const req = {
    method,
    headers: { cookie: cookie || '' },
    socket: { remoteAddress: '127.0.0.7' },
    async *[Symbol.asyncIterator]() {
      yield JSON.stringify(body || {});
    }
  };
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    }
  };
  const handler = endpoint.startsWith('/api/users') ? auth.handleUsers : auth.handle;
  assert.equal(await handler(req, res, new URL(endpoint, 'http://localhost'), json), true);
  return res;
}
test('migration, CLI, invitation and live session roles', async () => {
  const owner = users.load()[0];
  assert.equal(owner.role, 'admin');
  assert.ok(fs.existsSync(path.join(dir, 'auth.json.migrated')));
  assert.equal(fs.statSync(users.file).mode & 0o777, 0o600);
  assert.throws(() => auth.cli('disable', 'owner'), /admin/);
  const added = auth.cli('add-user', 'worker', 'operator');
  assert.ok(added.password);
  const token = new URL(added.invite, 'http://localhost').searchParams.get('invite');
  let response = await request('/api/auth/invite/info', { token });
  assert.equal(response.body.username, 'worker');
  response = await request('/api/auth/invite/start', { token });
  const enrollment = response.body.totpSecret;
  const code = auth.hotp(auth.base32Decode(enrollment), Math.floor(Date.now() / 30000));
  response = await request('/api/auth/invite/accept', {
    token,
    password: 'a new strong password',
    totpSecret: enrollment,
    totpCode: code
  });
  assert.equal(response.status, 200);
  const cookie = response.headers['Set-Cookie'];
  const req = { headers: { cookie }, socket: { remoteAddress: '127.0.0.7' } };
  assert.equal(auth.getSession(req).role, 'operator');
  auth.cli('set-role', 'worker', 'viewer');
  assert.equal(auth.getSession(req).role, 'viewer');
  assert.equal(permissions.allowed('viewer', 'POST', '/api/backups'), false);
  assert.equal(permissions.allowed('operator', 'POST', '/api/backups'), true);
  assert.equal(permissions.allowed('viewer', 'GET', '/api/auth/me'), true);
  assert.equal(permissions.allowed('admin', 'DELETE', '/api/users/id'), true);
  response = await request('/api/auth/invite/info', { token });
  assert.equal(response.status, 401);
  auth.cli('disable', 'worker');
  assert.equal(auth.getSession(req), null);
  response = await request('/api/auth/me', {}, cookie, 'GET');
  assert.equal(response.status, 401);
  auth.cli('enable', 'worker');
  const expiredToken = users.invitation(users.byName('worker').id);
  const invitePath = path.join(dir, 'invites.json');
  const entries = JSON.parse(fs.readFileSync(invitePath));
  entries[crypto.createHash('sha256').update(expiredToken).digest('hex')].expires = Date.now() - 1;
  fs.writeFileSync(invitePath, JSON.stringify(entries));
  assert.equal(users.invite(expiredToken), null);
  assert.ok(auth.cli('reset-password', 'worker').password);
  assert.equal(auth.cli('reset-2fa', 'worker').totp, false);
  assert.equal(auth.cli('list-users').length, 2);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('admin API sudo va oxirgi admin himoyasi', async () => {
  let response = await request('/api/auth/login', { username: 'owner', password: 'correct password' }, '', 'POST');
  const loginCode = auth.hotp(auth.base32Decode(secret), Math.floor(Date.now() / 30000) - 1);
  response = await request('/api/auth/totp', { ticket: response.body.ticket, code: loginCode });
  const cookie = response.headers['Set-Cookie'];
  response = await request('/api/users', {}, cookie, 'GET');
  assert.equal(response.status, 403);
  const sudoCode = auth.hotp(auth.base32Decode(secret), Math.floor(Date.now() / 30000));
  response = await request('/api/auth/sudo', { code: sudoCode }, cookie);
  assert.equal(response.status, 200);
  const id = users.byName('owner').id;
  response = await request('/api/users/' + id, { role: 'viewer' }, cookie, 'PATCH');
  assert.equal(response.status, 409);
  response = await request('/api/users/' + id, {}, cookie, 'DELETE');
  assert.equal(response.status, 409);
  response = await request('/api/users', { username: 'another', role: 'viewer' }, cookie);
  assert.equal(response.status, 201);
  assert.ok(response.body.invite);
});
