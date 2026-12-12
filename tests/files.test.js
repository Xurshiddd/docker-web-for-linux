'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createFiles, validPath } = require('../files');

test('yo‘l faqat normalizatsiya qilingan mutlaq manzil bo‘ladi', () => {
  for (const value of ['', 'etc', '/a/../etc', '/a/', '/a\0b']) assert.equal(validPath(value), false);
  for (const value of ['/', '/a/bo sh\nliq']) assert.equal(validPath(value), true);
});

test('API sessiyada ko‘rish va yozishda sudo hamda auditni tekshiradi', async () => {
  const calls = [];
  const files = createFiles({
    hostExec: async (args, options) => {
      calls.push({ args, options });
      return { stdout: JSON.stringify({ entries: [{ name: 'a\nb' }], truncated: false }) };
    }
  });
  const audit = [];
  let sudo = false;
  const auth = { audit: (...args) => audit.push(args), requireSudo: () => sudo };
  const json = (res, status, data) => {
    res.status = status;
    res.data = data;
    return true;
  };
  const get = { method: 'GET' };
  let res = {};
  await files.handle(get, res, new URL('http://local/api/files/list?path=%2Ftmp'), json, auth);
  assert.equal(res.data.entries[0].name, 'a\nb');
  assert.equal(audit[0][2].path, '/tmp');
  let req = Readable.from([Buffer.from(JSON.stringify({ path: '/tmp/new' }))]);
  req.method = 'POST';
  res = {};
  await files.handle(req, res, new URL('http://local/api/files/mkdir'), json, auth);
  assert.equal(calls.length, 1);
  sudo = true;
  req = Readable.from([Buffer.from(JSON.stringify({ path: '/etc' }))]);
  req.method = 'POST';
  await files.handle(req, res, new URL('http://local/api/files/delete'), json, auth);
  assert.equal(res.status, 400);
  assert.equal(calls.length, 1);
});

test('saqlash versiyani tekshiradi va argumentlarni alohida uzatadi', async () => {
  let call;
  const files = createFiles({
    hostExec: async (args, options) => {
      call = { args, options };
      return { stdout: '' };
    }
  });
  const body = { path: '/tmp/a;touch x', content: 'salom', version: { mtimeNs: '123', size: 5 } };
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST';
  const res = {};
  await files.handle(
    req,
    res,
    new URL('http://local/api/files/save'),
    (r, status, data) => {
      r.status = status;
      r.data = data;
      return true;
    },
    { requireSudo: () => true, audit: () => {} }
  );
  assert.equal(res.status, 200);
  assert.equal(call.args.at(-1), body.path);
  assert.deepEqual(JSON.parse(call.options.input).version, body.version);
});
