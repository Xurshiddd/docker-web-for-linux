'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { parseList, matches, createFilter } = require('../ipfilter');
const req = (ip, xff) => ({ socket: { remoteAddress: ip }, headers: { 'x-forwarded-for': xff } });
test('IPv4 and IPv6 networks, boundaries and mapped IPv4', () => {
  const list = parseList('10.0.0.0/8,2001:db8::/32,::1,192.0.2.1');
  for (const ip of ['10.255.1.2', '::ffff:10.1.2.3', '2001:db8:ffff::1', '::1', '192.0.2.1'])
    assert.equal(matches(ip, list), true, ip);
  for (const ip of ['11.0.0.1', '2001:db9::1', '192.0.2.2', 'invalid']) assert.equal(matches(ip, list), false, ip);
  assert.equal(matches('ffff::1', parseList('::/0')), true);
  assert.equal(matches('1.2.3.4', parseList('0.0.0.0/0')), true);
  assert.equal(matches('192.0.2.4', parseList('::ffff:192.0.2.0/120')), true);
});
test('invalid configurations fail closed', () => {
  for (const s of ['1.2.3.4/33', '2001:db8::/129', 'bad', '1.1.1.1/', '1.1.1.1,,::1'])
    assert.throws(() => parseList(s));
});
test('trusted chain selects rightmost untrusted address and ignores spoofing', () => {
  const f = createFilter({ allowed: '198.51.100.0/24', trusted: '127.0.0.1,10.0.0.0/8,::1', trustProxy: true });
  assert.equal(f.clientIp(req('::ffff:127.0.0.1', '203.0.113.8, 198.51.100.3, 10.0.0.2')), '198.51.100.3');
  assert.equal(f.allowed(req('127.0.0.1', '198.51.100.3, 10.0.0.2')), true);
  assert.equal(f.clientIp(req('203.0.113.2', '198.51.100.3')), '203.0.113.2');
  assert.equal(f.clientIp(req('127.0.0.1', '198.51.100.3, invalid')), '127.0.0.1');
  assert.equal(createFilter({ trustProxy: false }).clientIp(req('::ffff:192.0.2.1', '198.51.100.1')), '192.0.2.1');
  assert.equal(createFilter({ allowed: '' }).allowed(req('1.2.3.4')), true);
});
