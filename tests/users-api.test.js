'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

for (const role of ['admin', 'operator', 'viewer']) {
  test(`HTTP: ${role} roli uchun ruxsatlar`, async t => {
    let server;
    try {
      server = await startServer({ users: [{ username: 'tester', role }] });
    } catch (error) {
      if (/listen EPERM|listen EACCES/.test(error.message)) {
        t.skip('Sandbox lokal port ochishga ruxsat bermaydi');
        return;
      }
      throw error;
    }
    t.after(() => server.stop());
    const cookie = await server.login();
    const me = await server.request('/api/auth/me', { cookie });
    assert.equal(me.body.role, role);
    assert.equal((await server.request('/api/auth/sessions', { cookie })).status, 200);
    assert.equal((await server.request('/api/users', { cookie })).status, 403);
    if (role === 'viewer')
      assert.equal((await server.request('/api/backups', { method: 'POST', cookie, body: {} })).status, 403);
  });
}
