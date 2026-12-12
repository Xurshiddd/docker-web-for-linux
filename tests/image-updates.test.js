'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseImage, remoteDigest, composeArgs, createImageUpdates } = require('../image-updates');

const oldDigest = 'sha256:' + 'a'.repeat(64);
const newDigest = 'sha256:' + 'b'.repeat(64);

test('image nomlari va xavfli qiymatlar tekshiriladi', () => {
  assert.deepEqual(parseImage('nginx:latest'), {
    registry: 'registry-1.docker.io',
    repository: 'library/nginx',
    tag: 'latest'
  });
  assert.deepEqual(parseImage('ghcr.io/team/app:v1'), { registry: 'ghcr.io', repository: 'team/app', tag: 'v1' });
  assert.throws(() => parseImage('nginx;touch'));
  assert.throws(() => parseImage('nginx@sha256:abc'));
});

test('Bearer token olib, manifestni HEAD bilan tekshiradi', async () => {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1)
      return {
        status: 401,
        headers: { 'www-authenticate': 'Bearer realm="https://auth.docker.io/token",service="registry.docker.io"' }
      };
    if (calls.length === 2) return { status: 200, body: JSON.stringify({ token: 'secret' }) };
    return { status: 200, headers: { 'docker-content-digest': newDigest } };
  };
  assert.equal(await remoteDigest('nginx', fetch), newDigest);
  assert.equal(calls[0].options.method, 'HEAD');
  assert.match(calls[0].options.headers.Accept, /oci.image.index/);
  assert.match(calls[1].url, /scope=repository%3Alibrary%2Fnginx%3Apull/);
  assert.equal(calls[2].options.headers.Authorization, 'Bearer secret');
  assert.equal(calls[2].options.method, 'HEAD');
});

test('Compose label argumentlari tekshiriladi', () => {
  const labels = {
    'com.docker.compose.project.working_dir': '/srv/app',
    'com.docker.compose.project.config_files': 'compose.yml,/srv/app/extra.yml',
    'com.docker.compose.service': 'web',
    'com.docker.compose.project': 'app'
  };
  assert.deepEqual(composeArgs(labels), [
    'docker',
    'compose',
    '--project-name',
    'app',
    '--project-directory',
    '/srv/app',
    '-f',
    '/srv/app/compose.yml',
    '-f',
    '/srv/app/extra.yml'
  ]);
  assert.throws(() => composeArgs({ ...labels, 'com.docker.compose.service': '--help' }));
  assert.throws(() => composeArgs({ ...labels, 'com.docker.compose.project.config_files': '/srv/a;whoami' }));
});

test('keshlash, qayta xabar bermaslik va Compose ishini tekshiradi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'image-updates-'));
  const labels = {
    'com.docker.compose.project.working_dir': '/srv/app',
    'com.docker.compose.project.config_files': 'compose.yml',
    'com.docker.compose.service': 'web',
    'com.docker.compose.project': 'app'
  };
  const container = {
    Id: 'a'.repeat(64),
    Name: '/web',
    Image: oldDigest,
    State: { Running: true },
    Config: { Image: 'nginx:latest', Labels: labels }
  };
  const docker = async args => {
    if (args[0] === 'ps') return container.Id;
    if (args[0] === 'inspect') return JSON.stringify([container]);
    if (args[0] === 'image') return JSON.stringify([{ RepoDigests: ['nginx@' + oldDigest] }]);
    throw Error('Kutilmagan buyruq');
  };
  const commands = [];
  const notifications = [];
  const updates = createImageUpdates({
    dir,
    docker,
    hostExec: async args => {
      commands.push(args);
    },
    alerts: {
      raise: (...args) => {
        notifications.push(args);
        return true;
      }
    },
    fetch: async () => ({ status: 200, headers: { 'docker-content-digest': newDigest } })
  });
  assert.equal((await updates.check()).items[0].status, 'update');
  await updates.check();
  assert.equal(notifications.length, 1);
  const job = await updates.startJob(container.Id, {}, { audit() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(job.status, 'done');
  assert.deepEqual(
    commands.map(c => c.slice(-2)),
    [
      ['pull', 'web'],
      ['-d', 'web']
    ]
  );
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'image-updates.json'))).items[0].status, 'update');
});

test('digest yo‘q image tekshirib bo‘lmaydigan deb belgilanadi', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'image-updates-'));
  const c = { Id: 'b'.repeat(64), Config: { Image: 'local:latest' }, Image: oldDigest };
  const docker = async args =>
    args[0] === 'ps' ? c.Id : args[0] === 'inspect' ? JSON.stringify([c]) : JSON.stringify([{ RepoDigests: [] }]);
  const updates = createImageUpdates({ dir, docker, hostExec: async () => {}, alerts: { raise() {} } });
  const item = (await updates.check()).items[0];
  assert.equal(item.status, 'uncheckable');
  assert.match(item.reason, /RepoDigest/);
});
