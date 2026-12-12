'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { nextRun, keepLastSelection, retentionSelection, validateSchedule } = require('../backup-schedule');
const base = {
  name: 'Kunlik',
  type: 'volume',
  target: 'data',
  frequency: 'daily',
  time: '10:15',
  weekday: 1,
  monthday: 28,
  keepLast: 2,
  enabled: true
};
test('nextRun uses local calendar boundaries and strictly follows the supplied time', () => {
  assert.deepEqual(nextRun(base, new Date(2024, 0, 31, 10, 15)), new Date(2024, 1, 1, 10, 15));
  assert.deepEqual(nextRun({ ...base, frequency: 'monthly' }, new Date(2024, 0, 29)), new Date(2024, 1, 28, 10, 15));
  assert.deepEqual(nextRun({ ...base, frequency: 'weekly' }, new Date(2024, 0, 1, 11)), new Date(2024, 0, 8, 10, 15));
  assert.deepEqual(
    nextRun({ ...base, frequency: 'hourly', everyHours: 3, time: '01:30' }, new Date(2024, 0, 1, 4, 30)),
    new Date(2024, 0, 1, 7, 30)
  );
});
const file = (name, created, downloaded = false, target = 'data', size = 10) => ({
  name,
  created: new Date(created).toISOString(),
  downloaded: downloaded ? new Date(created).toISOString() : null,
  type: 'volume',
  target,
  size
});
test('keepLast selects only oldest matching targets', () => {
  const files = [file('c', 3), file('a', 1), file('b', 2), file('other', 0, false, 'other')];
  assert.deepEqual(
    keepLastSelection(files, 'volume', 'data', 2).map(x => x.name),
    ['a']
  );
});
test('retention prioritizes downloaded files and protects downloads and the last recent backup', () => {
  const now = Date.UTC(2024, 0, 10),
    files = [
      file('old-server', now - 5 * 864e5),
      file('old-downloaded', now - 4 * 864e5, true),
      file('busy', now - 3 * 864e5, true),
      file('recent', now - 3600000, false, 'recent')
    ];
  files[2].downloading = true;
  const settings = { deleteDownloadedAfterDays: 0, maxTotalGB: 1 / 1073741824, allowDeleteNotDownloaded: true };
  assert.deepEqual(
    retentionSelection(files, settings, now).map(x => x.name),
    ['old-downloaded', 'old-server']
  );
  assert.deepEqual(
    retentionSelection(files, { ...settings, maxTotalGB: 0, deleteDownloadedAfterDays: 2 }, now).map(x => x.name),
    ['old-downloaded']
  );
});
test('validates strict schedule fields', () => {
  assert.equal(validateSchedule(base).target, 'data');
  assert.throws(() => validateSchedule({ ...base, target: '../bad' }));
  assert.throws(() => validateSchedule({ ...base, everyHours: 2 }));
  assert.throws(() => validateSchedule({ ...base, keepLast: 0 }));
});
test('nextRun crosses midnight and month end for hourly and daily schedules', () => {
  assert.deepEqual(nextRun({ ...base, time: '00:05' }, new Date(2024, 0, 31, 23, 59)), new Date(2024, 1, 1, 0, 5));
  assert.deepEqual(
    nextRun({ ...base, frequency: 'hourly', everyHours: 2, time: '00:15' }, new Date(2024, 0, 31, 23, 59)),
    new Date(2024, 1, 1, 0, 15)
  );
});

test('validates optional offsite target IDs', () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  assert.deepEqual(validateSchedule({ ...base, offsite: { targets: [id] } }).offsite.targets, [id]);
  assert.throws(() => validateSchedule({ ...base, offsite: { targets: ['../bad'] } }));
  assert.throws(() => validateSchedule({ ...base, offsite: { targets: [id, id] } }));
});
