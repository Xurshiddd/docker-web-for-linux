'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  s = require('../security');
test('ssh logs and histogram', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  const j = MESSAGE => JSON.stringify({ MESSAGE, __REALTIME_TIMESTAMP: String(now * 1000) });
  const out = s.parseSshLogs(
    [
      j('Failed password for invalid user bad from 192.0.2.1 port 3'),
      j('Accepted publickey for root from 2001:db8::1 port 4'),
      j('Invalid user bad from 192.0.2.1'),
      j('Disconnected from authenticating user foo 192.0.2.2'),
      j('maximum authentication attempts exceeded for root from 192.0.2.3 port 3')
    ].join('\n'),
    1,
    now
  );
  assert.equal(out.totals.failed, 4);
  assert.equal(out.totals.accepted, 1);
  assert.equal(out.attackers[0].count, 2);
  assert.equal(out.histogram.at(-1).count, 4);
});
test('fail2ban parsers', () => {
  assert.deepEqual(s.parseJails('Jail list: sshd, nginx'), ['sshd', 'nginx']);
  assert.deepEqual(
    s.parseFail2ban(
      'Currently failed: 1\nTotal failed: 2\nCurrently banned: 1\nTotal banned: 3\nBanned IP list: 192.0.2.1'
    ),
    { currentlyFailed: 1, totalFailed: 2, currentlyBanned: 1, totalBanned: 3, banned: ['192.0.2.1'] }
  );
});
test('ufw parser and lockout', () => {
  const f = s.parseUfw(
    'Status: active\nDefault: deny (incoming), allow (outgoing)',
    '[ 1] 22/tcp                     ALLOW IN    Anywhere\n[ 2] 80/tcp                     ALLOW IN    Anywhere'
  );
  assert.equal(f.rules.length, 2);
  assert.equal(f.defaults.incoming, 'deny');
  assert.equal(s.canDeleteRule(f.rules, 1, 22), false);
  assert.equal(s.canDeleteRule(f.rules, 2, 22), true);
  assert.equal(s.allowsSsh({ action: 'ALLOW IN', from: '192.0.2.1', to: '22/tcp' }, 22), false);
});
test('last and sshd', () => {
  assert.equal(
    s.parseLast('alice pts/0 192.0.2.1 Thu Jan  1 12:00:00 2026 - Thu Jan  1 13:00:00 2026  (01:00)').length,
    1
  );
  assert.deepEqual(s.parseSshd('port 2222\npasswordauthentication no\npermitrootlogin no'), {
    port: 2222,
    passwordauthentication: 'no',
    permitrootlogin: 'no'
  });
});
test('authorized key fingerprint and validation', () => {
  const blob = Buffer.concat([
      Buffer.from([0, 0, 0, 11]),
      Buffer.from('ssh-ed25519'),
      Buffer.from([0, 0, 0, 32]),
      Buffer.alloc(32, 7)
    ]),
    key = 'ssh-ed25519 ' + blob.toString('base64') + ' example';
  assert.equal(s.validKey(key), true);
  assert.equal(
    s.parseKeys('from="host" ' + key)[0].fingerprint,
    'SHA256:' + crypto.createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')
  );
  assert.equal(s.validKey(key + '\nother'), false);
  assert.equal(s.validKey('ssh-ed25519 YWJj'), false);
});
test('package parsers', () => {
  assert.deepEqual(s.parseApt('foo/stable-security 2 amd64 [upgradable from: 1]')[0], {
    name: 'foo',
    suite: 'stable-security',
    version: '2',
    oldVersion: '1',
    security: true
  });
  assert.equal(s.parseDnf('foo.x86_64 2 updates')[0].version, '2');
});
test('input validation', () => {
  assert.equal(s.validJail('sshd'), true);
  assert.equal(s.validJail('../x'), false);
  assert.equal(s.validAddress('2001:db8::/64'), true);
  assert.equal(s.validAddress('1.2.3.4/33'), false);
  const r = { action: 'allow', port: '22', proto: 'tcp', from: 'any', comment: 'SSH' };
  assert.equal(s.validRule(r), true);
  assert.equal(s.validRule({ ...r, port: '0' }), false);
  assert.equal(s.validRule({ ...r, comment: '; rm' }), false);
});
test('inactive ufw added rules only trust unrestricted allows', () => {
  const rules = s.parseUfwAdded(
    'Added user rules (see ufw status for running firewall):\nufw allow 22/tcp\nufw deny 80/tcp'
  );
  assert.equal(s.allowsSsh(rules[0], 22), true);
  assert.equal(s.allowsSsh(rules[1], 80), false);
});

test('last root key protection', () => {
  const keys = [{ fingerprint: 'one' }];
  assert.equal(s.canDeleteKey('root', keys, 'one', 'no'), false);
  assert.equal(s.canDeleteKey('root', keys, 'one', undefined), false);
  assert.equal(s.canDeleteKey('root', keys, 'one', 'yes'), true);
  assert.equal(s.canDeleteKey('alice', keys, 'one', 'no'), true);
  assert.equal(s.canDeleteKey('root', [...keys, { fingerprint: 'two' }], 'one', 'no'), true);
});

function overviewFixture(config, sockets = []) {
  const run = async args => {
    if (args[0] === 'sh' && args[1] === '-c' && args[2].startsWith('command -v')) throw Error('not installed');
    return { stdout: '' };
  };
  const read = async file => {
    if (file === '/etc/ssh/sshd_config') return config;
    if (file === '/etc/passwd' || file === '/etc/group') return '';
    throw Error('missing');
  };
  return s.createSecurity({ run, read, ports: async () => sockets });
}
test('overview only reports public listening TCP and non-ephemeral UDP ports', async () => {
  const socket = (proto, port, scope = 'public', process = 'daemon') => ({ proto, port, scope, process });
  const sockets = [
    socket('tcp', 22),
    socket('tcp', 80),
    socket('tcp', 443),
    socket('tcp', 2222),
    socket('udp', 32768),
    socket('udp', 50000),
    socket('tcp', 3000, 'local'),
    socket('udp', 53),
    socket('udp6', 32767),
    socket('tcp6', 50000),
    ...Array.from({ length: 10 }, (_, i) => socket('tcp', 8000 + i))
  ];
  const result = await overviewFixture('port 2222', sockets).overview(true),
    finding = result.findings.find(x => x.id === 'ports');
  assert.equal(finding.severity, 'medium');
  assert.equal(finding.tab, 'ports');
  assert.equal(
    finding.detail,
    '53 (daemon), 32767 (daemon), 50000 (daemon), 8000 (daemon), 8001 (daemon), 8002 (daemon), 8003 (daemon), 8004 (daemon), 8005 (daemon), 8006 (daemon) +3 ta'
  );
  const empty = await overviewFixture('port 2222', sockets.slice(0, 7)).overview(true);
  assert.equal(empty.findings.find(x => x.id === 'ports').severity, 'ok');
});
test('overview classifies root SSH and password authentication', async () => {
  for (const [setting, severity, detail] of [
    ['yes', 'high', 'yes'],
    ['prohibit-password', 'low', 'Root faqat SSH kalit bilan kira oladi'],
    ['without-password', 'low', 'Root faqat SSH kalit bilan kira oladi'],
    ['forced-commands-only', 'low', 'Root faqat SSH kalit bilan kira oladi'],
    ['no', 'ok', 'no']
  ]) {
    const result = await overviewFixture(`permitrootlogin ${setting}\npasswordauthentication yes`).overview(true);
    const root = result.findings.find(x => x.id === 'root');
    assert.equal(root.severity, severity);
    assert.equal(root.detail, detail);
    assert.equal(result.findings.find(x => x.id === 'password').severity, 'medium');
  }
});
test('overview cache shares probes and is invalidated by a security mutation', async () => {
  let probes = 0;
  const run = async args => {
    if (args[0] === 'sh' && args[2]?.startsWith('command -v')) {
      if (args[4] === 'ufw') return { stdout: '' };
      throw Error('not installed');
    }
    return { stdout: '' };
  };
  const read = async file => {
    if (file === '/etc/ssh/sshd_config' || file === '/etc/passwd' || file === '/etc/group') return '';
    throw Error('missing');
  };
  const security = s.createSecurity({
    run,
    read,
    ports: async () => {
      probes++;
      return [];
    }
  });
  await Promise.all([security.overview(true), security.overview(true)]);
  await security.overview(true);
  assert.equal(probes, 1);
  const req = require('node:stream').Readable.from([
    JSON.stringify({ action: 'allow', port: '8080', proto: 'tcp', from: 'any', comment: '' })
  ]);
  req.method = 'POST';
  let status;
  await security.handle(
    req,
    {},
    new URL('http://localhost/api/security/firewall/rules'),
    (_res, code) => {
      status = code;
    },
    { requireSudo: () => true, audit: () => {} }
  );
  assert.equal(status, 200);
  await security.overview(true);
  assert.equal(probes, 2);
});
