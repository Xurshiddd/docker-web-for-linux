'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createCerts } = require('../certs');

const pem = fs.readFileSync(require('node:path').join(__dirname, 'fixtures/test-cert.pem'), 'utf8');
function setup({
  content = '',
  mode = 'host',
  hostScheduled = false,
  now = Date.parse('2040-01-01'),
  failRenew = false
} = {}) {
  const calls = [];
  const audits = [];
  const alerts = [];
  const changes = [];
  const nginx = {
    mode,
    list: async () => (content ? [{ name: 'site.conf', enabled: true }] : []),
    read: async () => content,
    change: async (...args) => changes.push(args),
    reload: async () => calls.push(['reload'])
  };
  const hostExec = async (args, options = {}) => {
    calls.push(args);
    if (args[0] === 'python3') return { stdout: JSON.stringify(['example.com']) };
    if (args[0] === 'cat') return { stdout: pem };
    if (args[0] === 'systemctl' || args[0] === 'test') {
      if (hostScheduled && args[0] === 'systemctl') return { stdout: 'enabled' };
      throw Error('disabled');
    }
    if (failRenew && args.includes('renew')) throw Error('renew failed');
    if (options.onOutput) options.onOutput('Saved at /etc/letsencrypt/live/example.com/fullchain.pem');
    return { stdout: '', stderr: '' };
  };
  const certs = createCerts({
    nginx,
    hostExec,
    now: () => now,
    auth: { audit: (...args) => audits.push(args) },
    alerts: { raise: (...args) => alerts.push(args) }
  });
  return { certs, calls, audits, alerts, changes };
}

test('PEM va vhost sertifikat yo‘li aniqlanadi', async () => {
  const { certs } = setup({ content: 'server { ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem; }' });
  const [cert] = await certs.list();
  assert.equal(cert.name, 'example.com');
  assert.ok(cert.notBefore && cert.notAfter && cert.issuer);
  assert.ok(Array.isArray(cert.domains));
  assert.deepEqual(cert.vhosts, [{ name: 'site.conf', enabled: true }]);
  await assert.rejects(certs.remove('example.com'), /ishlatilmoqda/);
});

test('issue certbot argumentlari va vhost yangilanishi', async () => {
  const content = 'server { server_name example.com; proxy_pass http://backend:8080; }';
  const { certs, calls, changes } = setup({ content });
  const job = await certs.issue({ domains: ['example.com'], email: 'admin@example.com', vhost: 'site.conf' });
  await certs.drain();
  assert.equal(certs.jobs.get(job.id).status, 'success');
  assert.deepEqual(
    calls.find(c => c[0] === 'docker'),
    [
      'docker',
      'run',
      '--rm',
      '-v',
      '/etc/letsencrypt:/etc/letsencrypt',
      '-v',
      '/var/www/certbot:/var/www/certbot',
      'certbot/certbot:v3.1.0',
      'certonly',
      '--webroot',
      '-w',
      '/var/www/certbot',
      '-d',
      'example.com',
      '--email',
      'admin@example.com',
      '--agree-tos',
      '--non-interactive'
    ]
  );
  assert.match(changes[0][3], /ssl_certificate \/etc\/letsencrypt\/live\/example.com\/fullchain.pem/);
  await assert.rejects(certs.issue({ domains: ['bad;domain'], email: 'admin@example.com' }), /Domen/);
});

test('dry-run vhostni o‘zgartirmaydi va delete aniq argumentlardan foydalanadi', async () => {
  const { certs, calls, changes } = setup();
  await certs.issue({ domains: ['example.com'], email: 'admin@example.com', dryRun: true });
  await certs.drain();
  assert.ok(calls.find(c => c.includes('--dry-run')));
  assert.equal(changes.length, 0);
  await certs.remove('example.com');
  assert.ok(calls.some(c => c.join(' ').endsWith('delete --cert-name example.com --non-interactive')));
  await assert.rejects(certs.remove('../bad'), /nomi/);
});

test('avtomatik yangilash faqat zarur bo‘lsa ishlaydi va xato ogohlantiriladi', async () => {
  const scheduled = setup({ hostScheduled: true });
  await scheduled.certs.autoCheck();
  assert.equal(
    scheduled.calls.some(c => c.includes('renew')),
    false
  );
  const fresh = setup({ now: Date.parse('2000-01-01') });
  await fresh.certs.autoCheck();
  assert.equal(
    fresh.calls.some(c => c.includes('renew')),
    false
  );
  const due = setup({ failRenew: true });
  await due.certs.autoCheck();
  assert.ok(due.calls.some(c => c.includes('renew')));
  assert.equal(due.alerts[0][3], 'cert_renew_failed');
  assert.equal(due.audits[0][2].status, 'error');
});

test('nom bo‘yicha yangilash va nginx reload', async () => {
  const { certs, calls } = setup();
  await certs.renew({ name: 'example.com' });
  assert.ok(calls.some(c => c.join(' ').endsWith('renew --cert-name example.com')));
  assert.ok(calls.some(c => c[0] === 'reload'));
});

test('API POST uchun sudo talab etiladi va holat qaytariladi', async () => {
  const { Readable } = require('node:stream');
  let sudo = false;
  const audit = [];
  const nginx = { mode: 'off', list: async () => [], read: async () => '' };
  const hostExec = async args => {
    if (args[0] === 'python3') return { stdout: '[]' };
    throw Error('disabled');
  };
  const auth = { requireSudo: () => sudo, audit: (...args) => audit.push(args) };
  const certs = createCerts({ nginx, hostExec, auth, env: { CERTBOT_EMAIL: 'admin@example.com' } });
  let response;
  const json = (res, status, data) => {
    response = { status, data };
  };
  let req = Readable.from(['{"all":true}']);
  req.method = 'POST';
  await certs.handle(req, {}, new URL('http://localhost/api/certs/renew'), json);
  assert.equal(audit.length, 0);
  sudo = true;
  req = Readable.from([]);
  req.method = 'GET';
  await certs.handle(req, {}, new URL('http://localhost/api/certs'), json);
  assert.deepEqual(response.data, {
    certificates: [],
    hostRenewal: false,
    autoRenew: true,
    email: 'admin@example.com'
  });
});
