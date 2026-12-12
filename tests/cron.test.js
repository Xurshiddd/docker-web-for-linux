'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { parseSchedule, nextRuns, describeSchedule, parseLine, createCron } = require('../cron');

test('jadval tekshiruvi, makroslar va keyingi vaqtlar', () => {
  assert.throws(() => parseSchedule('60 * * * *'));
  assert.throws(() => parseSchedule('*/0 * * * *'));
  assert.throws(() => parseSchedule('* * * *'));
  assert.equal(describeSchedule('*/5 * * * *'), 'Har 5 daqiqada');
  assert.equal(describeSchedule('30 9 * * 1-5'), 'Dushanba-juma 09:30 da');
  assert.deepEqual(nextRuns('@reboot'), []);
  const start = new Date(2025, 0, 1, 0, 0);
  const runs = nextRuns('@daily', start, 2).map(s => new Date(s));
  assert.equal(runs[0].getDate(), 2);
  assert.equal(runs[1].getDate(), 3);
  assert.equal(parseSchedule('0 0 1 jan mon').sets[3].has(1), true);
});
test('tizim va o‘chirilgan satrlarni ajratadi', () => {
  const system = parseLine('0 3 * * * root /bin/true', '/etc/crontab', null, 1);
  assert.equal(system.user, 'root');
  assert.equal(system.command, '/bin/true');
  // Commented lines in read-only system files are documentation, not jobs.
  assert.equal(parseLine('# 0 3 * * * root /bin/true', '/etc/crontab', null, 1), null);
  const job = parseLine('# 0 3 * * * /bin/true', 'user', 'root', 1);
  assert.equal(job.enabled, false);
  assert.equal(job.command, '/bin/true');
  assert.equal(parseLine('MAILTO=root', 'user', 'root', 0), null);
});
test('o‘zgarish nusxalanadi va boshqa satrlar saqlanadi', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cron-test-'));
  let written;
  const old = 'MAILTO=root\n# izoh\n0 3 * * * /bin/true\n';
  const hostExec = async (args, opts) => {
    if (args[0] === 'python3') return { stdout: JSON.stringify({ users: ['root'], files: [], scripts: [] }) };
    if (args[0] === 'systemctl') return { stdout: 'active\n' };
    if (args[3] === '-l') return { stdout: old };
    written = opts.input;
    return { stdout: '' };
  };
  const cron = createCron({ dir, hostExec });
  await cron.change({
    action: 'edit',
    user: 'root',
    index: 2,
    line: '0 3 * * * /bin/true',
    schedule: '*/5 * * * *',
    command: '/bin/date'
  });
  assert.equal(written, 'MAILTO=root\n# izoh\n*/5 * * * * /bin/date\n');
  const backups = await fs.readdir(path.join(dir, 'cron-backups'));
  assert.equal(JSON.parse(await fs.readFile(path.join(dir, 'cron-backups', backups[0]))).crontab, old);
  await assert.rejects(cron.change({ action: 'delete', user: 'root', index: 2, line: 'stale' }), /yangilang/);
});
