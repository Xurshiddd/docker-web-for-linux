'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http');
const { tokenValid, chatValid, mask, quiet, createStateMachine, telegram } = require('../alerts');
test('token va chat tekshiruvi', () => {
  const token = '123456:' + 'A'.repeat(30);
  assert.ok(tokenValid(token));
  assert.ok(chatValid('-123'));
  assert.ok(chatValid('@example'));
  assert.equal(chatValid('@bad'), false);
  assert.equal(mask(token), '123456:AA…AAA');
});
test('tungi tinch vaqt', () => {
  const q = { enabled: true, from: '23:00', to: '07:00' };
  assert.equal(quiet(q, new Date(2020, 1, 1, 23, 30)), true);
  assert.equal(quiet(q, new Date(2020, 1, 1, 6, 30)), true);
  assert.equal(quiet(q, new Date(2020, 1, 1, 12, 0)), false);
});
test('davomiylik, takror va hal bo‘lishi', () => {
  const events = [],
    s = createStateMachine(x => events.push(x)),
    o = { durationMinutes: 5, repeatMinutes: 60 };
  s.evaluate('cpu', true, o, 0);
  s.evaluate('cpu', true, o, 300000);
  s.evaluate('cpu', true, o, 600000);
  assert.equal(events.length, 1);
  s.evaluate('cpu', true, o, 3900000);
  assert.equal(events.length, 2);
  s.evaluate('cpu', false, o, 4000000);
  assert.equal(events[2].resolved, true);
});
test('Telegram lokal server', async () => {
  let data;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      data = JSON.parse(body);
      res.end(JSON.stringify({ ok: true, result: { message_id: 1 } }));
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const old = process.env.TELEGRAM_API_BASE;
  process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal(
      (await telegram('123456:' + 'A'.repeat(30), 'sendMessage', { chat_id: '1', text: 'sinov', parse_mode: 'HTML' }))
        .message_id,
      1
    );
    assert.equal(data.parse_mode, 'HTML');
  } finally {
    if (old === undefined) delete process.env.TELEGRAM_API_BASE;
    else process.env.TELEGRAM_API_BASE = old;
    server.close();
  }
});

const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { createAlerts } = require('../alerts');
function fixture(sources = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alerts-'));
  const alerts = createAlerts(dir, sources);
  return {
    dir,
    alerts,
    history: () => {
      try {
        return fs
          .readFileSync(path.join(dir, 'alerts.jsonl'), 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map(JSON.parse);
      } catch {
        return [];
      }
    },
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true })
  };
}
test('CPU davomiyligi va tiklanishi', async () => {
  let clock = 0,
    cpu = 95;
  const f = fixture({
    now: () => clock,
    host: () => ({ cpu: { percent: cpu, count: 2 }, memory: { total: 1, used: 0 }, disks: [], load: [0] })
  });
  try {
    await f.alerts.evaluate();
    clock = 299999;
    await f.alerts.evaluate();
    assert.equal(f.history().length, 0);
    clock = 300000;
    await f.alerts.evaluate();
    await f.alerts.evaluate();
    assert.equal(f.history().length, 1);
    cpu = 1;
    clock++;
    await f.alerts.evaluate();
    assert.equal(f.history()[1].resolved, true);
  } finally {
    f.cleanup();
  }
});
test('disk warning va critical alohida kalitlar', async () => {
  let value = 85;
  const f = fixture({
    host: () => ({
      cpu: { percent: 0, count: 1 },
      memory: { total: 1, used: 0 },
      disks: [{ mount: '/', percent: value }],
      load: [0]
    })
  });
  try {
    await f.alerts.evaluate();
    value = 95;
    await f.alerts.evaluate();
    const events = f.history();
    assert.equal(events.filter(x => !x.resolved).length, 2);
    assert.notEqual(events[0].key, events.at(-1).key);
    assert.equal(events[1].resolved, true);
  } finally {
    f.cleanup();
  }
});
test('quiet hours yozuvni saqlaydi va yubormaydi', async () => {
  let calls = 0;
  const server = http.createServer((req, res) => {
    calls++;
    res.end('{}');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const old = process.env.TELEGRAM_API_BASE;
  process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${server.address().port}`;
  const f = fixture({
    host: () => ({ cpu: { percent: 0, count: 1 }, memory: { total: 1, used: 1 }, disks: [], load: [0] })
  });
  try {
    f.alerts.save({
      telegram: { enabled: true, botToken: '123456:' + 'A'.repeat(30), chatId: '1' },
      quietHours: { enabled: true, from: '00:00', to: '00:00' },
      rules: {}
    });
    await f.alerts.evaluate();
    assert.equal(f.history().length, 1);
    assert.equal(calls, 0);
  } finally {
    f.cleanup();
    if (old === undefined) delete process.env.TELEGRAM_API_BASE;
    else process.env.TELEGRAM_API_BASE = old;
    server.close();
  }
});
test('panel yangi IP bir marta', async () => {
  let clock = Date.now(),
    rows = [{ time: new Date(clock).toISOString(), action: 'login.success', ip: '1.2.3.4' }];
  const f = fixture({
    now: () => clock,
    audit: () => {
      const r = rows;
      rows = [];
      return r;
    }
  });
  try {
    await f.alerts.evaluate();
    clock += 1000;
    rows = [{ time: new Date(clock).toISOString(), action: 'login.success', ip: '1.2.3.4' }];
    await f.alerts.evaluate();
    assert.equal(f.history().filter(x => !x.resolved).length, 1);
    assert.ok(fs.existsSync(path.join(f.dir, 'known-ips.json')));
  } finally {
    f.cleanup();
  }
});
test('backup xatosi bir marta', async () => {
  let hook;
  const f = fixture({ onBackupFinished: fn => (hook = fn) });
  try {
    hook({ id: 'a', status: 'error', target: 'db', error: 'failed' });
    await f.alerts.evaluate();
    await f.alerts.evaluate();
    await f.alerts.evaluate();
    assert.deepEqual(
      f.history().map(x => x.resolved),
      [false, true]
    );
  } finally {
    f.cleanup();
  }
});
test('Telegram error description tokenni yashiradi', async () => {
  const token = '123456:' + 'A'.repeat(30);
  const server = http.createServer((req, res) =>
    res.end(JSON.stringify({ ok: false, description: 'Bad Request: ' + token }))
  );
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const old = process.env.TELEGRAM_API_BASE;
  process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${server.address().port}`;
  const f = fixture({
    host: () => ({ cpu: { percent: 0, count: 1 }, memory: { total: 1, used: 1 }, disks: [], load: [0] })
  });
  try {
    f.alerts.save({
      telegram: { enabled: true, botToken: token, chatId: '1' },
      quietHours: { enabled: false, from: '23:00', to: '07:00' },
      rules: {}
    });
    await f.alerts.evaluate();
    assert.match(f.alerts.visible().telegram.lastError, /Bad Request/);
    assert.ok(!f.alerts.visible().telegram.lastError.includes(token));
  } finally {
    f.cleanup();
    if (old === undefined) delete process.env.TELEGRAM_API_BASE;
    else process.env.TELEGRAM_API_BASE = old;
    server.close();
  }
});
test('disk va harorat xabarlari yaxlitlanadi', async () => {
  const f = fixture({
    host: () => ({
      cpu: { percent: 0, count: 1 },
      memory: { total: 1, used: 0 },
      disks: [{ mount: '/', percent: 85.131766, used: 29.1 * 1073741824, total: 54.8 * 1073741824 }],
      temperature: { max: 86 },
      load: [0]
    })
  });
  try {
    await f.alerts.evaluate();
    const h = f.history();
    assert.equal(h[0].title, 'Disk to‘lmoqda: /');
    assert.equal(h[0].detail, '85.1% band (29.1 GiB / 54.8 GiB)');
    assert.equal(h[1].title, 'Harorat yuqori: 86.0 °C');
  } finally {
    f.cleanup();
  }
});
test('monitor xatosi nomi va tafsiloti', async () => {
  const f = fixture({
    uptime: () => [
      {
        id: 'a',
        enabled: true,
        name: 'Sayt',
        url: 'https://example.com/',
        checks: [{ ok: false }, { ok: false, error: 'Timeout' }],
        certificate: { daysLeft: 12 }
      }
    ]
  });
  try {
    await f.alerts.evaluate();
    const h = f.history();
    assert.equal(h[0].title, 'Monitor ishlamayapti: Sayt');
    assert.equal(h[0].detail, 'https://example.com/ — Timeout');
    assert.equal(h[1].title, 'SSL muddati tugayapti: example.com (12 kun)');
  } finally {
    f.cleanup();
  }
});

test('Telegram HTML xabari xavfsiz va hal bo‘lishi ko‘rsatiladi', () => {
  const { formatTelegram } = require('../alerts');
  const date = new Date(2020, 0, 1, 9, 5);
  const text = formatTelegram({ severity: 'critical', title: 'Disk <root>', detail: 'A & B', resolved: false }, date);
  assert.equal(text, `🔴 <b>Disk &lt;root&gt;</b>\nA &amp; B\n<i>server: ${os.hostname()} · 09:05</i>`);
  assert.match(
    formatTelegram({ severity: 'warning', title: 'Disk', detail: '', resolved: true }, date),
    /^✅ <b>Hal bo‘ldi: Disk<\/b>/
  );
});
