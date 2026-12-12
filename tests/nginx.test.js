'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNginx, generateVhost, parseConfig } = require('../nginx');

function fixture(mode = 'docker') {
  const files = new Map([['site.conf', 'server { listen 80; server_name example.com; }']]);
  const calls = [];
  let fail = '';
  const hostExec = async (args, options = {}) => {
    calls.push(args);
    if (args[0] === 'python3') {
      const p = JSON.parse(options.input);
      if (p.op === 'list') return { stdout: JSON.stringify([...files.keys()]) };
      if (p.op === 'read') {
        if (!files.has(p.name)) throw Error('Topilmadi');
        return { stdout: files.get(p.name) };
      }
      if (p.op === 'write') files.set(p.name, p.content);
      if (p.op === 'remove') files.delete(p.name);
      if (p.op === 'rename') {
        if (files.has(p.target) || !files.has(p.name)) throw Error('Nomlash xatosi');
        files.set(p.target, files.get(p.name));
        files.delete(p.name);
      }
      return { stdout: '' };
    }
    if (args.includes(fail) && fail) throw Error('nginx xatosi');
    return { stdout: '', stderr: 'nginx muvaffaqiyatli' };
  };
  return {
    files,
    calls,
    nginx: createNginx({ env: { NGINX_MODE: mode }, hostExec }),
    fail: value => {
      fail = value;
    }
  };
}

test('shablon HTTP, ACME, WebSocket va qayta ishlatiladigan SSL yaratadi', () => {
  const options = { domains: ['example.com'], upstream: 'http://app:3000', websocket: true };
  const text = generateVhost(options);
  assert.match(text, /listen 80;/);
  assert.match(text, /acme-challenge/);
  assert.match(text, /proxy_set_header Upgrade/);
  assert.doesNotMatch(text, /443/);
  const secure = generateVhost({ ...options, ssl: { cert: '/etc/ssl/full.pem', key: '/etc/ssl/key.pem' } });
  assert.match(secure, /listen 443 ssl;/);
  assert.match(secure, /return 301 https:\/\/\$host\$request_uri;/);
  assert.equal((secure.match(/proxy_pass/g) || []).length, 1);
  for (const domains of [['x.com;bad'], ['-a.com'], ['x'], ['a..com']])
    assert.throws(() => generateVhost({ ...options, domains }));
  for (const upstream of ['http://app:0', 'http://app:65536', 'http://app:80;bad', 'https://app:80'])
    assert.throws(() => generateVhost({ ...options, upstream }));
  assert.throws(() => generateVhost({ ...options, webroot: '/a/../b' }));
});

test('konfiguratsiya ma’lumotlari ajratiladi', () => {
  const result = parseConfig(
    '# listen 99;\nserver { listen 443 ssl; server_name a.com b.com; location / { proxy_pass http://app:3000; } }'
  );
  assert.deepEqual(result.serverNames, ['a.com', 'b.com']);
  assert.deepEqual(result.listens, ['443']);
  assert.equal(result.ssl, true);
  assert.deepEqual(result.proxies, ['http://app:3000']);
});

test('saqlash docker orqali tekshiradi va qayta yuklaydi', async () => {
  const f = fixture();
  await f.nginx.change('site.conf', true, 'write', 'new');
  assert.equal(f.files.get('site.conf'), 'new');
  assert.ok(f.calls.some(args => args.join(' ') === 'docker exec nginx nginx -t'));
  assert.ok(f.calls.some(args => args.join(' ') === 'docker exec nginx nginx -s reload'));
  await assert.rejects(f.nginx.change('../site.conf', true, 'write', 'x'));
});

test('test yoki reload xatosida avvalgi fayl tiklanadi', async () => {
  for (const command of ['-t', 'reload']) {
    const f = fixture('host');
    const original = f.files.get('site.conf');
    f.fail(command);
    await assert.rejects(f.nginx.change('site.conf', true, 'write', 'bad'), /nginx xatosi/);
    assert.equal(f.files.get('site.conf'), original);
    assert.ok(f.calls.some(args => args[0] === 'nginx'));
  }
});

test('yaratish, yoqish va o‘chirish xatosida fayllar tiklanadi', async () => {
  for (const action of ['write', 'toggle', 'remove']) {
    const f = fixture();
    f.fail('-t');
    const name = action === 'write' ? 'new.conf' : 'site.conf';
    await assert.rejects(f.nginx.change(name, true, action, 'new', action === 'write'));
    assert.equal(f.files.has('new.conf'), false);
    assert.equal(f.files.has('site.conf'), true);
    assert.equal(f.files.has('site.conf.disabled'), false);
  }
});

test('o‘chirilgan fayllar ro‘yxatda, nom to‘qnashuvi himoyalangan', async () => {
  const f = fixture();
  await f.nginx.change('site.conf', true, 'toggle');
  assert.equal((await f.nginx.list())[0].enabled, false);
  await assert.rejects(f.nginx.change('site.conf', true, 'write', 'x', true), /mavjud/);
});
