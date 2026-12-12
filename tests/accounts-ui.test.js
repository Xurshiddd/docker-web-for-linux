'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'public', name), 'utf8');

test('hisob interfeysi CSP bilan tashqi skript orqali ulanadi', () => {
  const html = read('index.html');
  assert.match(html, /src="\/accounts\.js"/);
  assert.match(html, /id="profile-open"/);
  assert.match(html, /id="users-open" hidden/);
  assert.doesNotMatch(html, /\sonclick\s*=/i);
  assert.doesNotThrow(() => new vm.Script(read('accounts.js')));
});

test('taklif shakli va uning API bosqichlari mavjud', () => {
  const html = read('login.html');
  const script = read('login.js');
  assert.match(html, /id="invite-form"/);
  for (const endpoint of ['info', 'start', 'accept']) assert.ok(script.includes('/api/auth/invite/' + endpoint));
  assert.match(script, /data\.step === 'setup'/);
  assert.doesNotMatch(html, /\sonclick\s*=/i);
  assert.doesNotThrow(() => new vm.Script(script));
});
