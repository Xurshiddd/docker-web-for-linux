'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
  const page = { innerHTML: '', addEventListener() {} };
  const sort = { value: '' };
  const context = {
    $: id => (id === 'files-page' ? page : sort),
    document: { querySelector: () => ({ addEventListener() {} }) },
    esc: value =>
      String(value ?? '').replace(
        /[&<>"']/g,
        c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
      ),
    readableBytes: n => `${n} B`,
    fmtDate: value => value,
    Date,
    encodeURIComponent
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('public/files.js', 'utf8'), context);
  return { context, page };
}

test('ro‘yxat nom va symlink nishonini xavfsiz ko‘rsatadi, yashirin fayllarni filtrlaydi', () => {
  const { context, page } = setup();
  vm.runInContext(
    `filesState.entries = [
    {name: '<img>\\nfile', type: 'symlink', target: '<script>', size: 1, permissions: 'rwxr-xr-x', mode: '0755', owner: '<root>', group: 'root', mtime: 1},
    {name: '.hidden', type: 'file', size: 0, permissions: 'rw-------', mode: '0600', owner: 'root', group: 'root', mtime: 1}
  ]; renderFiles()`,
    context
  );
  assert.match(page.innerHTML, /&lt;img&gt;/);
  assert.match(page.innerHTML, /&lt;script&gt;/);
  assert.doesNotMatch(page.innerHTML, /\.hidden/);
  vm.runInContext('filesState.hidden = true; renderFiles()', context);
  assert.match(page.innerHTML, /\.hidden/);
});

test('yuklab olish manzilida maxsus belgilar kodlanadi va limit ogohlantiriladi', () => {
  const { context, page } = setup();
  vm.runInContext(
    `filesState.path = '/a b'; filesState.truncated = true; filesState.entries = [
    {name: 'x&y', type: 'file', size: 1, permissions: 'rw-------', mode: '0600', owner: 'u', group: 'g', mtime: 1}
  ]; renderFiles()`,
    context
  );
  assert.match(page.innerHTML, /path=%2Fa%20b%2Fx%26y/);
  assert.match(page.innerHTML, /2000 ta element/);
});
