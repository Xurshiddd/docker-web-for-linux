'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-flow-'));
process.env.DATA_DIR = dir;
const auth = require('../auth');
const secret = auth.base32Encode(crypto.randomBytes(20));
const config = { username: 'owner', passwordHash: auth.hashPassword('correct password'), totpSecret: secret };
function writeConfig(value) {
  fs.writeFileSync(path.join(dir, 'auth.json'), JSON.stringify(value));
}
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
async function request(endpoint, body, ip = '127.0.0.1') {
  const req = {
    method: 'POST',
    headers: {},
    socket: { remoteAddress: ip },
    async *[Symbol.asyncIterator]() {
      yield JSON.stringify(body);
    }
  };
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    writeHead(status, headers) {
      this.status = status;
      Object.entries(headers).forEach(([k, v]) => this.setHeader(k, v));
    },
    end(body) {
      this.body = JSON.parse(body);
    }
  };
  assert.equal(await auth.handle(req, res, new URL(endpoint, 'http://localhost'), json), true);
  return res;
}
test('two-step login and direct login', async () => {
  writeConfig(config);
  let res = await request('/api/auth/login', { username: 'owner', password: 'wrong' });
  assert.equal(res.status, 401);
  assert.equal(res.body.error, 'Login yoki parol noto‘g‘ri');
  res = await request('/api/auth/login', { username: 'owner', password: 'correct password' });
  assert.equal(res.body.step, 'totp');
  assert.equal(res.body.expiresIn, 300);
  assert.equal(res.headers['set-cookie'], undefined);
  const ticket = res.body.ticket;
  res = await request('/api/auth/totp', { ticket, code: 'invalid' });
  assert.equal(res.status, 401);
  assert.equal(res.body.attemptsLeft, 4);
  res = await request('/api/auth/totp', { ticket, code: '000000' }, '127.0.0.2');
  assert.equal(res.status, 401);
  assert.equal(res.body.restart, true);
  const code = auth.hotp(auth.base32Decode(secret), Math.floor(Date.now() / 30000));
  res = await request('/api/auth/totp', { ticket, code });
  assert.equal(res.body.ok, true);
  assert.match(res.headers['set-cookie'], /^dd_session=/);
  assert.ok(
    auth.getSession({ headers: { cookie: res.headers['set-cookie'] }, socket: { remoteAddress: '127.0.0.1' } })
  );
  res = await request('/api/auth/totp', { ticket, code });
  assert.equal(res.status, 401);
  assert.equal(res.body.restart, true);
  const users = require('../users');
  users.byName('owner').totpSecret = null;
  users.save();
  res = await request('/api/auth/login', { username: 'owner', password: 'correct password' });
  assert.equal(res.body.step, 'setup');
  assert.ok(res.body.invite);
  assert.equal(res.headers['set-cookie'], undefined);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
