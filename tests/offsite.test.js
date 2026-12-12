'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateDestination, visibleDestination } = require('../offsite');

const s3 = {
  name: 'Arxiv',
  type: 's3',
  keepLast: 5,
  endpoint: 'https://s3.example.com',
  region: 'auto',
  bucket: 'backup',
  accessKey: 'access',
  secret: 'secret',
  prefix: 'server'
};

test('credentials are hidden and blank edits retain them', () => {
  const saved = validateDestination(s3);
  const edited = validateDestination({ ...s3, accessKey: '', secret: '' }, saved);
  assert.equal(edited.secret, 'secret');
  assert.equal(edited.accessKey, 'access');
  const visible = visibleDestination(edited);
  assert.equal(visible.secretSet, true);
  assert.equal(visible.accessKeySet, true);
  assert.equal(JSON.stringify(visible).includes('secret"'), false);
});

test('rejects invalid settings and config injection', () => {
  assert.throws(() => validateDestination({ ...s3, bucket: '../backup' }));
  assert.throws(() => validateDestination({ ...s3, endpoint: 'https://u:p@example.com' }));
  assert.throws(() => validateDestination({ ...s3, prefix: 'x\nsecret = stolen' }));
  assert.throws(() => validateDestination({ ...s3, keepLast: 0 }));
});

test('SFTP needs authentication and validates its port', () => {
  const sftp = {
    name: 'SFTP',
    type: 'sftp',
    keepLast: 3,
    host: 'example.com',
    port: 22,
    user: 'backup',
    password: 'pass',
    privateKey: '',
    path: '/backup'
  };
  assert.equal(validateDestination(sftp).password, 'pass');
  assert.throws(() => validateDestination({ ...sftp, port: 65536 }));
  assert.throws(() => validateDestination({ ...sftp, password: '' }));
});

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { obscure, rcloneArgs, createOffsite } = require('../offsite');
const filename = 'volume--data--20260101-120000.tar.gz';

test('obscure uses rclone AES CTR format with random IV', () => {
  const iv = Buffer.alloc(16, 1);
  const value = obscure('secret', iv);
  assert.equal(value, 'AQEBAQEBAQEBAQEBAQEBAfMPY1LRiA');
  const bytes = Buffer.from(value, 'base64url');
  const decipher = crypto.createDecipheriv(
    'aes-256-ctr',
    Buffer.from('9c935b48730a554d6bfd7c63c886a92bd390198eb8128afbf4de162b8b95f638', 'hex'),
    bytes.subarray(0, 16)
  );
  assert.equal(Buffer.concat([decipher.update(bytes.subarray(16)), decipher.final()]).toString(), 'secret');
  assert.notEqual(obscure('secret'), obscure('secret'));
  // Vector checked with `rclone reveal` (rclone 1.69.1).
  assert.equal(obscure('salom-parol-123', Buffer.alloc(16, 7)), 'BwcHBwcHBwcHBwcHBwcHB2C42fQiYk3YZhtoYsOSDg');
});

test('docker arguments use env names and read-only backup mount', () => {
  const result = rcloneArgs(s3, 'upload', { dir: '/tmp/backups', name: filename });
  assert.ok(result.args.includes('type=bind,src=/tmp/backups,dst=/data,readonly'));
  assert.ok(result.args.includes('RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY'));
  assert.equal(result.env.RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY, 'secret');
  assert.ok(!result.args.includes('secret'));
  assert.throws(() => rcloneArgs(s3, 'upload', { dir: '/tmp', name: '../file' }));
  const sftp = {
    name: 'SFTP',
    type: 'sftp',
    keepLast: 3,
    host: 'example.com',
    port: 22,
    user: 'backup',
    password: 'password',
    privateKey: 'key\ncontent',
    path: '/backup'
  };
  const config = rcloneArgs(sftp, 'list');
  assert.equal(config.env.RCLONE_CONFIG_OFFSITE_KEY_PEM, 'key\ncontent');
  assert.notEqual(config.env.RCLONE_CONFIG_OFFSITE_PASS, 'password');
  assert.ok(!config.args.includes('password'));
});

function fixture(t, runner, jobs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'offsite-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'offsite');
  const backupDir = path.join(dir, 'backups');
  fs.mkdirSync(root);
  fs.mkdirSync(backupDir);
  const id = '12345678-1234-1234-1234-123456789abc';
  fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify([{ id, ...s3 }]));
  fs.writeFileSync(path.join(root, 'queue.json'), JSON.stringify(jobs));
  fs.writeFileSync(path.join(backupDir, filename), 'backup');
  const events = [];
  const service = createOffsite({
    dir,
    backupDir,
    execFileFn: runner,
    auth: {
      audit() {},
      requireSudo(req, res, json) {
        if (req.sudo) return true;
        json(res, 403, { error: 'Sudo kerak' });
        return false;
      }
    },
    alerts: {
      raise(...args) {
        events.push(args);
      }
    }
  });
  return { service, id, dir, events };
}

test('queue serializes transfers and records upload history', async t => {
  let active = 0;
  let max = 0;
  const { service, id } = fixture(t, (cmd, args, options, callback) => {
    assert.equal(cmd, 'docker');
    max = Math.max(max, ++active);
    setImmediate(() => {
      active--;
      callback(null, '');
    });
  });
  service.enqueue('upload', id, filename);
  service.enqueue('upload', id, filename);
  await service.drain();
  assert.equal(max, 1);
  assert.deepEqual(
    service.status().queue.map(j => j.status),
    ['done', 'done']
  );
  assert.equal(service.status().history.length, 2);
  assert.equal(service.status().history[0].size, 6);
});

test('restart marks running jobs failed and resumes waiting jobs', async t => {
  const id = '12345678-1234-1234-1234-123456789abc';
  const jobs = [
    {
      id: 'old',
      operation: 'upload',
      target: id,
      file: filename,
      status: 'running',
      started: new Date().toISOString()
    },
    { id: 'next', operation: 'upload', target: id, file: filename, status: 'waiting' }
  ];
  const { service, events } = fixture(
    t,
    (cmd, args, options, callback) => setImmediate(() => callback(null, '')),
    jobs
  );
  await service.drain();
  assert.deepEqual(
    service.status().queue.map(j => j.status),
    ['error', 'done']
  );
  assert.equal(events[0][3], 'offsite_failed');
  assert.equal(service.status().history.length, 2);
});

test('prune removes only old panel backup names', async t => {
  const removed = [];
  const files = [filename, 'volume--data--20250101-120000.tar.gz', '../other', 'notes.txt'];
  const { service, id } = fixture(t, (cmd, args, options, callback) => {
    if (args.includes('lsjson'))
      return callback(
        null,
        JSON.stringify(files.map((Name, i) => ({ Name, Size: 1, ModTime: `202${9 - i}-01-01T00:00:00Z` })))
      );
    removed.push(args.at(-1));
    callback(null, '');
  });
  const deleted = await service.prune(service.getTarget(id), 1);
  assert.deepEqual(deleted, [files[1]]);
  assert.equal(removed.length, 1);
  assert.ok(removed[0].endsWith(files[1]));
});

test('target API requires sudo, masks secrets and writes private storage', async t => {
  const { service, id, dir } = fixture(t, () => {});
  const { Readable } = require('stream');
  async function request(method, pathname, data, sudo = false) {
    const req = Readable.from(data === undefined ? [] : [JSON.stringify(data)]);
    req.method = method;
    req.sudo = sudo;
    let response;
    await service.handle(req, {}, new URL('http://localhost' + pathname), (res, status, value) => {
      response = { status, value };
    });
    return response;
  }
  const listed = await request('GET', '/api/offsite/targets');
  assert.equal(listed.value.targets[0].secretSet, true);
  assert.equal(listed.value.targets[0].secret, undefined);
  const denied = await request('PUT', '/api/offsite/targets/' + id, s3);
  assert.equal(denied.status, 403);
  const created = await request('POST', '/api/offsite/targets', s3, true);
  assert.equal(created.status, 200);
  assert.equal(created.value.target.secret, undefined);
  assert.equal(fs.statSync(path.join(dir, 'offsite', 'targets.json')).mode & 0o777, 0o600);
});
