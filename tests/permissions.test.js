'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { allowed } = require('../permissions');

test('role permissions default to admin and distinguish control from reading', () => {
  assert.equal(allowed('admin', 'POST', '/api/unknown'), true);
  assert.equal(allowed('operator', 'POST', '/api/containers/example/start'), true);
  assert.equal(allowed('operator', 'POST', '/api/projects/example/restart'), true);
  assert.equal(allowed('operator', 'POST', '/api/backups'), true);
  assert.equal(allowed('operator', 'POST', '/api/host/services/test/stop'), false);
  assert.equal(allowed('operator', 'POST', '/api/files/save'), false);
  assert.equal(allowed('viewer', 'GET', '/api/monitoring'), true);
  assert.equal(allowed('viewer', 'GET', '/api/containers/example/logs'), false);
  assert.equal(allowed('viewer', 'POST', '/api/containers/example/start'), false);
  assert.equal(allowed('viewer', 'GET', '/api/files/read'), false);
  assert.equal(allowed('unknown', 'GET', '/api/monitoring'), false);
});
