'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
const lines = require('./helpers/extract').extract(source, [
  'backupDays',
  'backupFrequency',
  'schedulePayload',
  'compatibleDatabases',
  'fmtDate'
]);
const ui = vm.runInNewContext(lines + '\n({backupFrequency,schedulePayload,compatibleDatabases,fmtDate})');
test('schedule updates send only accepted fields and hourly interval', () => {
  const s = {
    id: 'id',
    name: 'Daily',
    type: 'database',
    target: 'db',
    frequency: 'daily',
    everyHours: 3,
    time: '03:00',
    weekday: 1,
    monthday: 1,
    keepLast: 5,
    enabled: true,
    lastStatus: 'done'
  };
  const daily = ui.schedulePayload(s);
  assert.deepEqual(Object.keys(daily).sort(), [
    'enabled',
    'frequency',
    'keepLast',
    'monthday',
    'name',
    'target',
    'time',
    'type',
    'weekday'
  ]);
  assert.equal(daily.target, 'db');
  const hourly = ui.schedulePayload({ ...s, frequency: 'hourly' });
  assert.equal(hourly.everyHours, 3);
});
test('schedule descriptions identify frequency and local time', () => {
  assert.equal(ui.backupFrequency({ frequency: 'daily', time: '03:00' }), 'Har kuni 03:00');
  assert.equal(ui.backupFrequency({ frequency: 'weekly', weekday: 1, time: '04:00' }), 'Har dushanba 04:00');
  assert.equal(ui.backupFrequency({ frequency: 'hourly', everyHours: 4, time: '01:30' }), 'Har 4 soatda (:30)');
  assert.equal(ui.backupFrequency({ frequency: 'monthly', monthday: 28, time: '03:00' }), 'Har oyning 28-kuni 03:00');
});

test('database restore targets match known engines and retain all unknown targets', () => {
  const databases = [
    { name: 'pg', engine: 'postgres' },
    { name: 'my', engine: 'mysql' }
  ];
  assert.deepEqual(
    Array.from(ui.compatibleDatabases({ engine: 'postgres' }, databases), x => x.name),
    ['pg']
  );
  assert.equal(ui.compatibleDatabases({ engine: 'mongo' }, databases).length, 0);
  assert.equal(ui.compatibleDatabases({ engine: null }, databases).length, 2);
});
test('backup date uses local 24 hour time', () => {
  const d = new Date(2026, 11, 11, 3, 0);
  assert.equal(ui.fmtDate(d.toISOString()), '11.12.2026 03:00');
  assert.equal(ui.fmtDate(null), '—');
});
test('row checkbox change shows bulk actions and synchronizes select all', () => {
  const { extract, statement } = require('./helpers/extract');
  const handler = statement(source, "$('tbody').onchange =");
  const bulk = extract(source, ['renderBulk']);
  const sync = extract(source, ['syncBackupSelectAll']);
  const bar = { hidden: true, innerHTML: '' },
    all = { checked: false, indeterminate: false },
    box = { dataset: { backupSelect: 'file' }, checked: false };
  const nodes = { tbody: { querySelectorAll: () => [box] }, 'backup-select-all': all, 'bulk-bar': bar };
  const context = {
    document: { querySelector: () => ({ before() {} }) },
    $: id => nodes[id],
    selectedBackups: new Set(),
    tab: 'backups',
    backupInfo: { disk: {}, jobs: [] },
    readableBytes: () => '0 B',
    data: { backups: [] }
  };
  vm.runInNewContext(sync + '\n' + bulk + '\n' + handler, context);
  for (const method of ['checked', 'unchecked then checked']) {
    box.checked = true;
    nodes.tbody.onchange({ target: box });
    assert.equal(bar.hidden, false, method);
    assert.match(bar.innerHTML, /Tanlanganlarni bitta arxivda yuklab olish/);
    assert.equal(all.checked, true);
    box.checked = false;
    nodes.tbody.onchange({ target: box });
    assert.equal(all.checked, false);
  }
});
