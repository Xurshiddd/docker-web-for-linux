'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'),
  os = require('os'),
  path = require('path');
const { createAlerts, stoppedDetail } = require('../alerts');
const { MAX_SIZE } = require('../log-storage');
test('restart resolves persisted unresolved alert entries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alerts-restart-'));
  try {
    const file = path.join(dir, 'alerts.jsonl');
    fs.writeFileSync(
      file,
      [
        { key: 'a', resolved: false },
        { key: 'b', resolved: true }
      ]
        .map(JSON.stringify)
        .join('\n') + '\n'
    );
    createAlerts(dir, { now: () => Date.parse('2025-01-01T00:00:00Z') });
    const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows[0], {
      key: 'a',
      resolved: true,
      resolvedAt: '2025-01-01T00:00:00.000Z',
      resolvedReason: 'restart'
    });
    assert.deepEqual(rows[1], { key: 'b', resolved: true });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('stopped detail handles exit, finish time and OOM', () => {
  assert.equal(
    stoppedDetail({ ExitCode: 137, FinishedAt: '2025-01-01T00:00:00Z', OOMKilled: true }),
    'Chiqish kodi: 137; Tugash vaqti: 2025-01-01T00:00:00Z; xotira yetmadi (OOM)'
  );
  assert.equal(stoppedDetail({ ExitCode: 0, FinishedAt: '0001-01-01T00:00:00Z' }), 'Chiqish kodi: 0');
});
test('audit rotates and reads current and previous file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-rotate-'));
  try {
    fs.writeFileSync(path.join(dir, 'audit.log'), JSON.stringify({ action: 'old' }) + '\n' + ' '.repeat(MAX_SIZE));
    for (let i = 1; i <= 5; i++) fs.writeFileSync(path.join(dir, 'audit.log.' + i), String(i));
    const previous = process.env.DATA_DIR;
    process.env.DATA_DIR = dir;
    const auth = require('../auth');
    auth.audit(null, 'new');
    assert.deepEqual(
      (await auth.readAudit(2)).map(x => x.action),
      ['new', 'old']
    );
    if (previous === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previous;
    assert.equal(fs.readFileSync(path.join(dir, 'audit.log.5'), 'utf8'), '4');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
