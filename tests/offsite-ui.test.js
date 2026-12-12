'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/offsite.js', 'utf8');
function fixture() {
  const requests = [];
  const nodes = {
    'backup-content': {
      innerHTML: '',
      addEventListener(type, handler) {
        this.handler = handler;
      }
    }
  };
  const context = {
    $: id => nodes[id],
    esc: value =>
      String(value ?? '').replace(
        /[&<>"']/g,
        char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
      ),
    api: async (url, options) => {
      requests.push({ url, options });
      if (url === '/api/offsite/targets')
        return { targets: [{ id: 'one', name: '<manzil>', type: 's3', keepLast: 5 }] };
      if (url === '/api/offsite/status')
        return { queue: [{ target: 'one', operation: 'test', status: 'error', error: '<xato>' }], history: [] };
      return {};
    },
    icon: () => '',
    fmtDate: () => 'sana',
    readableBytes: n => `${n} B`,
    tab: 'backups',
    backupTab: 'offsite',
    notify() {},
    setInterval() {},
    clearInterval() {}
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, nodes, requests };
}

test('schedule choices escape names and preserve missing selected targets', () => {
  const { context } = fixture();
  const html = context.offsiteScheduleFields([{ id: 'one', name: '<script>', type: 's3' }], ['one', 'missing']);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /value="one" checked/);
  assert.match(html, /value="missing" checked/);
});

test('status displays escaped errors and starts connection test through API', async () => {
  const { context, nodes, requests } = fixture();
  await context.loadOffsite();
  context.renderOffsite();
  assert.match(nodes['backup-content'].innerHTML, /&lt;manzil&gt;/);
  assert.match(nodes['backup-content'].innerHTML, /&lt;xato&gt;/);
  const button = { dataset: { offsiteTest: 'one' }, hasAttribute: () => false };
  await nodes['backup-content'].handler({ target: { closest: () => button } });
  assert.equal(requests.find(request => request.url === '/api/offsite/targets/one/test').options.method, 'POST');
});

test('schedule toggle payload retains external targets', () => {
  const app = fs.readFileSync('public/app.js', 'utf8');
  const line = require('./helpers/extract').extract(app, ['schedulePayload']);
  const payload = vm.runInNewContext(
    `${line}\nschedulePayload({name:'a',frequency:'daily',offsite:{targets:['one']}})`
  );
  assert.equal(payload.offsite.targets[0], 'one');
});
