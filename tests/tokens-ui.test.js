'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'public', name), 'utf8');

test('token interfeysi profil va admin oynalariga ulangan', () => {
  const html = read('index.html');
  const accounts = read('accounts.js');
  const script = read('tokens.js');
  assert.match(html, /src="\/tokens\.js"/);
  assert.match(accounts, /initTokens\(\$\('profile-tokens'\), false\)/);
  assert.match(accounts, /initTokens\(\$\('admin-tokens'\), true\)/);
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /esc\(item\.name\)/);
  assert.match(script, /esc\(item\.username/);
  assert.match(script, /esc\(item\.lastUsedIp/);
  assert.match(script, /\/api\/tokens\?all=1/);
  assert.match(script, /api\(\s*'\/api\/tokens',\s*accountJson/);
  assert.match(script, /api\('\/api\/tokens\/' \+ encodeURIComponent\(id\), \{ method: 'DELETE' \}\)/);
  assert.match(script, /confirmDialog/);
  assert.match(script, /days: days \? Number\(days\) : null/);
  assert.doesNotMatch(script, /style\s*=/);
});
