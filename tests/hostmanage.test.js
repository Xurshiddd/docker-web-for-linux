'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const h = require('../hostmanage'),
  auth = require('../auth');
test('unit names and protected units', () => {
  assert.equal(h.validUnit('a@x.service'), true);
  for (const s of ['../x.service', 'a.service\n', 'a.target', '']) assert.equal(h.validUnit(s), false, s);
  for (const s of ['docker.service', 'systemd-journald.service', 'caddy.service'])
    assert.equal(h.protectedUnit(s), true);
  assert.equal(h.protectedUnit('nginx.service'), false);
});
test('systemctl list parsers', () => {
  assert.deepEqual(
    h.parseUnits(
      '● broken.service loaded failed failed Broken service\n nginx.service loaded active running Web server\n'
    ),
    [
      { unit: 'broken.service', load: 'loaded', active: 'failed', sub: 'failed', description: 'Broken service' },
      { unit: 'nginx.service', load: 'loaded', active: 'active', sub: 'running', description: 'Web server' }
    ]
  );
  assert.deepEqual(h.parseUnitFiles('nginx.service enabled enabled\nbroken.service disabled\n'), {
    'nginx.service': 'enabled',
    'broken.service': 'disabled'
  });
  assert.deepEqual(
    h.parseTimers(
      'Mon 2026-12-07 10:00:00 UTC  1h left  Sun 2026-12-06 10:00:00 UTC  1 day ago  test.timer  test.service\n'
    ),
    [
      {
        next: 'Mon 2026-12-07 10:00:00 UTC',
        left: '',
        last: 'Sun 2026-12-06 10:00:00 UTC',
        passed: '',
        unit: 'test.timer',
        activates: 'test.service'
      }
    ]
  );
  assert.deepEqual(
    h
      .parseTimers(
        'Fri 2026-12-11 00:09:00 +05 3min 22s Thu 2026-12-10 23:39:00 +05    26min ago phpsessionclean.timer        phpsessionclean.service\n- - - - fake.timer fake.service\n'
      )
      .map(t => [t.next, t.last, t.unit, t.activates]),
    [
      [
        'Fri 2026-12-11 00:09:00 +05',
        'Thu 2026-12-10 23:39:00 +05',
        'phpsessionclean.timer',
        'phpsessionclean.service'
      ],
      ['-', '-', 'fake.timer', 'fake.service']
    ]
  );
  assert.deepEqual(h.timersFromJson('[{"next":1796929740000000,"last":0,"unit":"a.timer","activates":"a.service"}]'), [
    { next: '2026-12-10T19:09:00.000Z', last: null, unit: 'a.timer', activates: 'a.service' }
  ]);
  assert.deepEqual(h.parseShow('Id=a.service\nDescription=Hello=world\n'), {
    Id: 'a.service',
    Description: 'Hello=world'
  });
});
test('journal JSON and binary messages', () => {
  const entries = h.parseJournal(
    JSON.stringify({
      __REALTIME_TIMESTAMP: '1000000',
      _SYSTEMD_UNIT: 'a.service',
      PRIORITY: '3',
      MESSAGE: [104, 195, 169],
      _PID: '42',
      __CURSOR: 's=1'
    }) + '\ninvalid'
  );
  assert.deepEqual(entries, [{ time: 1000, unit: 'a.service', priority: 3, message: 'hé', pid: '42', cursor: 's=1' }]);
});
test('sudo expires at deadline', () => {
  assert.equal(auth.sudoActive({ sudoUntil: 100 }, 99), true);
  assert.equal(auth.sudoActive({ sudoUntil: 100 }, 100), false);
  assert.equal(auth.sudoActive(null, 0), false);
});
