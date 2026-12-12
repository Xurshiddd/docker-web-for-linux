const test = require('node:test');
const assert = require('node:assert/strict');
const { angle, scaleNumbers, arcPath } = require('../public/gauge');

test('qiymat burchagi chegaralanadi va NaN nolga teng', () => {
  assert.equal(angle(0, 100), -120);
  assert.equal(angle(50, 100), 0);
  assert.equal(angle(100, 100), 120);
  assert.equal(angle(120, 100), 120);
  assert.equal(angle(-10, 100), -120);
  assert.equal(angle(NaN, 100), -120);
  assert.equal(angle(1, 0), 120);
});

test('shkala maksimumni ham qamrab oladi', () => {
  assert.deepEqual(scaleNumbers(100), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(scaleNumbers(5), [0, 1, 2, 3, 4, 5]);
});

test('zona yoyi koordinatalari va katta yoy belgisi', () => {
  assert.equal(arcPath(0, 100, 100), 'M 32.450 139.000 A 78 78 0 1 1 167.550 139.000');
  assert.equal(arcPath(0, 50, 100), 'M 32.450 139.000 A 78 78 0 0 1 100.000 22.000');
  assert.equal(arcPath(-5, 110, 100), arcPath(0, 100, 100));
});
