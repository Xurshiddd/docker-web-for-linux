'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-list-'));
process.env.DATA_DIR = dir;
process.env.BACKUP_DIR = path.join(dir, 'backups');
const backups = require('../backups');
test('database list includes metadata engine, mongo fallback and unknown SQL', async () => {
  try {
    const names = [
      'database--pg--20261211-030000.sql.gz',
      'database--mongo--20261211-030000.archive.gz',
      'database--old--20261211-030000.sql.gz',
      'volume--data--20261211-030000.tar.gz'
    ];
    for (const name of names) fs.writeFileSync(path.join(process.env.BACKUP_DIR, name), '');
    fs.writeFileSync(
      path.join(process.env.BACKUP_DIR, '.meta.json'),
      JSON.stringify({ engines: { [names[0]]: 'postgres' } })
    );
    const files = (await backups.list()).files;
    const find = name => files.find(f => f.name === name);
    assert.equal(find(names[0]).engine, 'postgres');
    assert.equal(find(names[1]).engine, 'mongo');
    assert.equal(find(names[2]).engine, null);
    assert.equal(Object.hasOwn(find(names[3]), 'engine'), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
