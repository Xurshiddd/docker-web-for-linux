'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const tls = require('node:tls');
const crypto = require('node:crypto');
const channels = require('../alert-channels');

function listen(server, t) {
  return new Promise(resolve => {
    server.once('error', error => {
      if (error.code === 'EPERM' || error.code === 'EACCES') {
        t.skip('Lokal port ochish taqiqlangan');
        resolve(false);
      } else throw error;
    });
    server.listen(0, '127.0.0.1', () => resolve(true));
  });
}
test('SMTP STARTTLS, LOGIN va MIME suhbati', async t => {
  const commands = [];
  let data = '';
  const server = net.createServer(socket => {
    socket.write('220 fake SMTP\r\n');
    let buffer = '';
    let inData = false;
    let login = 0;
    socket.on('data', chunk => {
      buffer += chunk.toString();
      while (buffer.includes('\r\n')) {
        const index = buffer.indexOf('\r\n');
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (inData) {
          if (line === '.') {
            inData = false;
            socket.write('250 accepted\r\n');
          } else data += line + '\n';
          continue;
        }
        commands.push(line);
        if (line.startsWith('EHLO')) socket.write('250-fake\r\n250 STARTTLS\r\n');
        else if (line === 'STARTTLS') socket.write('220 ready\r\n');
        else if (line === 'AUTH LOGIN') {
          login = 2;
          socket.write('334 user\r\n');
        } else if (login) {
          login--;
          socket.write(login ? '334 pass\r\n' : '235 ok\r\n');
        } else if (line === 'DATA') {
          inData = true;
          socket.write('354 go\r\n');
        } else socket.write('250 ok\r\n');
      }
    });
  });
  if (!(await listen(server, t))) return;
  t.after(() => server.close());
  const original = tls.connect;
  tls.connect = options => {
    process.nextTick(() => options.socket.emit('secureConnect'));
    return options.socket;
  };
  try {
    await channels.sendEmail(
      {
        ...channels.emailDefaults,
        host: '127.0.0.1',
        port: server.address().port,
        username: 'user',
        password: 'pass',
        auth: 'login',
        from: 'a@example.com',
        recipients: ['b@example.com', 'c@example.com']
      },
      { title: 'Ogohlantirish', detail: '.matn' }
    );
  } finally {
    tls.connect = original;
  }
  assert.equal(commands.filter(x => x.startsWith('EHLO')).length, 2);
  assert.equal(commands.filter(x => x.startsWith('RCPT TO')).length, 2);
  assert.match(data, /Subject: =\?UTF-8\?B\?/);
  assert.match(data, /Message-ID:/);
  assert.match(data, /multipart\/alternative/);
});
test('Webhook imzosi va uch urinish', async t => {
  const received = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
    });
    req.on('end', () => {
      received.push({ body, signature: req.headers['x-signature'] });
      res.writeHead(received.length < 3 ? 500 : 200);
      res.end();
    });
  });
  if (!(await listen(server, t))) return;
  t.after(() => server.close());
  await channels.sendWebhook(
    { ...channels.webhookDefaults, url: `http://127.0.0.1:${server.address().port}/`, secret: 'key', format: 'slack' },
    { title: 'Sinov', detail: 'matn' },
    { backoff: 1 }
  );
  assert.equal(received.length, 3);
  assert.deepEqual(JSON.parse(received[0].body), { text: 'Sinov\nmatn' });
  assert.equal(
    received[0].signature,
    'sha256=' + crypto.createHmac('sha256', 'key').update(received[0].body).digest('hex')
  );
});
test('Webhook HTTPS talabi va email sarlavhalari', () => {
  assert.throws(() => channels.validateWebhook({ ...channels.webhookDefaults, url: 'http://example.com/' }));
  assert.throws(() => channels.validateEmail({ ...channels.emailDefaults, from: 'x@example.com\r\nBcc: x' }));
});
test('Eski sozlamalar va maxfiy qiymatlar saqlanadi', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { createAlerts } = require('../alerts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alert-channels-'));
  try {
    fs.writeFileSync(
      path.join(dir, 'alerts.json'),
      JSON.stringify({
        telegram: { enabled: false, botToken: '', chatId: '' },
        rules: {},
        quietHours: { enabled: false, from: '23:00', to: '07:00' }
      })
    );
    const alerts = createAlerts(dir);
    const settings = alerts.visible();
    assert.equal(settings.email.enabled, false);
    assert.equal(settings.webhook.enabled, false);
    settings.email.password = 'smtp-secret';
    settings.webhook.secret = 'hook-secret';
    alerts.save(settings);
    const visible = alerts.visible();
    assert.equal(visible.email.password, '');
    assert.equal(visible.webhook.secret, '');
    alerts.save(visible);
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'alerts.json')));
    assert.equal(stored.email.password, 'smtp-secret');
    assert.equal(stored.webhook.secret, 'hook-secret');
    visible.rules.cpu = { enabled: true, channels: ['email'] };
    alerts.save(visible);
    assert.deepEqual(alerts.visible().rules.cpu.channels, ['email']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
