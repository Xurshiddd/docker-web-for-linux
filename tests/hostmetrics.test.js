'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const m = require('../hostmetrics'),
  exec = require('../hostexec');
test('CPU deltas and memory fields', () => {
  const a = m.parseStat('cpu  10 0 10 80 0 0 0 0\ncpu0 10 0 10 80 0 0 0 0'),
    b = m.parseStat('cpu  20 0 20 160 0 0 0 0\ncpu0 20 0 20 160 0 0 0 0');
  assert.equal(Math.round(m.cpuDelta(a, b).cpu), 20);
  assert.deepEqual(
    m.parseMeminfo('MemTotal: 100 kB\nMemAvailable: 40 kB\nCached: 10 kB\nSwapTotal: 50 kB\nSwapFree: 20 kB'),
    { total: 102400, available: 40960, used: 61440, cached: 10240, swapTotal: 51200, swapUsed: 30720 }
  );
});
test('network and whole disk counters', () => {
  const n = m.parseNetDev(
    'lo: 1 0 0 0 0 0 0 0 2 0 0 0 0 0 0 0\n eth0: 100 0 0 0 0 0 0 0 200 0 0 0 0 0 0 0\n veth1: 9 0 0 0 0 0 0 0 9 0 0 0 0 0 0 0'
  );
  assert.deepEqual(n, { eth0: { rx: 100, tx: 200 } });
  const d = m.parseDiskstats(
    '8 0 sda 1 0 12 0 1 0 22 0 0 0 0\n8 1 sda1 1 0 12 0 1 0 22 0 0 0 0\n259 0 nvme0n1 1 0 2 0 1 0 4 0 0 0 0'
  );
  assert.deepEqual(Object.keys(d), ['sda', 'nvme0n1']);
  assert.equal(d.sda.read, 6144);
  assert.deepEqual(m.rates({ eth0: { rx: 200, tx: 300 } }, n, 10), { eth0: { rx: 10, tx: 10 } });
});
test('mounts decode escaped paths and skip duplicates and virtual filesystems', () => {
  assert.deepEqual(
    m.parseMounts(
      '/dev/sda1 / ext4 rw 0 0\n/dev/sda1 /other ext4 rw 0 0\n/dev/sdb /data\\040disk xfs rw 0 0\ntmpfs /run tmpfs rw 0 0'
    ),
    [
      { device: '/dev/sda1', mount: '/', fs: 'ext4' },
      { device: '/dev/sdb', mount: '/data disk', fs: 'xfs' }
    ]
  );
});
test('ss and proc ports classify loopback', () => {
  const ss = m.parseSs(
    'tcp LISTEN 0 128 127.0.0.1:22 0.0.0.0:* users:(("sshd",pid=42,fd=3))\nudp UNCONN 0 0 [::]:53 [::]:*'
  );
  assert.equal(ss[0].scope, 'local');
  assert.equal(ss[0].pid, 42);
  assert.equal(ss[1].scope, 'public');
  const p = m.parseProcPorts(
    '  sl local_address rem_address st\n  0: 0100007F:0016 00000000:0000 0A 0 0\n  1: 00000000:0050 00000000:0000 01 0 0',
    'tcp'
  );
  assert.equal(p.length, 1);
  assert.equal(p[0].address, '127.0.0.1');
  assert.equal(p[0].scope, 'local');
});
test('cgroups and ten minute averages', () => {
  assert.equal(m.parseCgroup('0::/system.slice/docker-abcdef0123456789.scope'), 'abcdef012345');
  assert.equal(m.parseCgroup('2:cpu:/docker/123456789abcdef0'), '123456789abc');
  assert.equal(m.parseCgroup('0::/user.slice'), null);
  assert.deepEqual(
    m
      .downsample([
        { time: 600001, cpu: 10, rx: 20 },
        { time: 610000, cpu: 30, rx: 40 },
        { time: 1200000, cpu: 50 }
      ])
      .map(p => [p.time, p.cpu, p.rx]),
    [
      [600000, 20, 30],
      [1200000, 50, null]
    ]
  );
});
test('host exec argv and injected runner errors', async () => {
  assert.deepEqual(exec.hostSpawnArgs(['ss', '-H']).slice(-4), ['chroot', '/host', 'ss', '-H']);
  exec.setRunner(async () => ({ stdout: 'ok', stderr: '', code: 0 }));
  assert.equal((await exec.hostExec(['ss'])).stdout, 'ok');
  exec.setRunner(async () => ({ stdout: '', stderr: 'x'.repeat(3000), code: 1 }));
  await assert.rejects(exec.hostExec(['ss']), e => e.message.includes('bajarilmadi') && e.message.length < 2200);
  exec.setRunner();
});
