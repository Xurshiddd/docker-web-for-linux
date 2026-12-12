'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { inspectResources, updateArgs } = require('../container-resources');
const id = 'abcdef123456';
const current = { memory: 10485760, memorySwap: 20971520 };

test('inspect Docker va Compose resurslarini o‘qiydi', () => {
  assert.deepEqual(
    inspectResources({
      HostConfig: {
        NanoCpus: 1500000000,
        Memory: 10485760,
        MemorySwap: -1,
        RestartPolicy: { Name: 'on-failure', MaximumRetryCount: 3 }
      },
      Config: { Labels: { 'com.docker.compose.project': 'demo' } }
    }),
    { cpus: 1.5, memory: 10485760, memorySwap: -1, restart: 'on-failure', retries: 3, compose: true }
  );
  assert.equal(inspectResources({ HostConfig: { CpuQuota: 50000, CpuPeriod: 100000 } }).cpus, 0.5);
});

test('docker update uchun faqat o‘zgartirilgan argumentlar tayyorlanadi', () => {
  assert.deepEqual(
    updateArgs(id, { cpus: 1.5, memory: 10485760, memorySwap: -1, restart: 'on-failure', retries: 4 }, current),
    ['update', '--cpus', '1.5', '--memory', '10485760', '--memory-swap', '-1', '--restart', 'on-failure:4', id]
  );
  assert.deepEqual(updateArgs(id, { restart: 'always' }, current), ['update', '--restart', 'always', id]);
});

test('noto‘g‘ri va xavfli qiymatlar rad etiladi', () => {
  for (const body of [
    { cpus: -1 },
    { cpus: '1;id' },
    { memory: 100 },
    { memorySwap: 1 },
    { restart: 'always;id' },
    { restart: 'always', retries: 2 },
    { retries: 3 },
    { unknown: 1 },
    {}
  ]) {
    assert.throws(() => updateArgs(id, body, current));
  }
  assert.throws(() => updateArgs('--help', { cpus: 1 }, current));
  assert.throws(() => updateArgs(id, { memory: 0 }, current));
});
