'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http');
const { statusRange, validate, uptime, keywordMatches, requestCheck } = require('../uptime');
test('status va monitor validatsiyasi', () => {
  assert.deepEqual(statusRange('200-399'), [200, 399]);
  assert.throws(() => statusRange('399-200'));
  const v = {
    name: 'Sayt',
    url: 'https://example.com',
    method: 'GET',
    interval: 30,
    timeout: 5,
    expectStatus: '200-399',
    keyword: '',
    enabled: true
  };
  assert.equal(validate(v).name, 'Sayt');
  for (const url of ['file:///etc/passwd', 'http://user:pass@example.com'])
    assert.throws(() => validate({ ...v, url }));
});
test('kalit so‘z va uptime', () => {
  assert.equal(keywordMatches('salom dunyo', 'dunyo'), true);
  assert.equal(keywordMatches('salom', 'dunyo'), false);
  assert.equal(uptime([{ ok: true }, { ok: false }]), 50);
  assert.equal(uptime([]), null);
});
test('HTTP javobi va yo‘naltirish', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { location: 'file:///etc/passwd' });
      res.end();
    } else res.end('salom dunyo');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const m = {
      url: `http://127.0.0.1:${server.address().port}/`,
      method: 'GET',
      timeout: 2,
      expectStatus: '200-399',
      keyword: 'dunyo'
    };
    assert.equal((await requestCheck(m)).ok, true);
    assert.equal((await requestCheck({ ...m, url: m.url + 'redirect' })).ok, false);
  } finally {
    server.close();
  }
});
