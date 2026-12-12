'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { headers, apply } = require('../security-headers');
test('security headers and HTTPS handling', () => {
  const previous = process.env.PUBLIC_ORIGIN;
  delete process.env.PUBLIC_ORIGIN;
  try {
    const req = { headers: {}, socket: {} },
      h = headers(req);
    assert.match(h['Content-Security-Policy'], /script-src 'self'/);
    assert.doesNotMatch(h['Content-Security-Policy'], /script-src[^;]*unsafe/);
    assert.match(h['Content-Security-Policy'], /style-src 'self' 'unsafe-inline'/);
    assert.equal(h['Strict-Transport-Security'], undefined);
    assert.equal(h['X-Frame-Options'], 'DENY');
    assert.equal(h['Cross-Origin-Opener-Policy'], 'same-origin');
    const target = {};
    apply(req, { setHeader: (k, v) => (target[k] = v) });
    assert.deepEqual(target, h);
    req.headers['x-forwarded-proto'] = 'https';
    assert.ok(headers(req)['Strict-Transport-Security']);
    delete req.headers['x-forwarded-proto'];
    process.env.PUBLIC_ORIGIN = 'http://localhost,https://panel.example.com';
    assert.ok(headers(req)['Strict-Transport-Security']);
  } finally {
    if (previous === undefined) delete process.env.PUBLIC_ORIGIN;
    else process.env.PUBLIC_ORIGIN = previous;
  }
});
