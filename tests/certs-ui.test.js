'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function context() {
  const page = { innerHTML: '', dataset: {} };
  const ctx = {
    nginxPage: page,
    esc: value =>
      String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    Date,
    Number
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('public/certs.js', 'utf8'), ctx);
  return ctx;
}

test('sertifikat jadvali muddat, bog‘lanish va matnni xavfsiz ko‘rsatadi', () => {
  const ctx = context();
  ctx.renderCerts({
    autoRenew: false,
    hostRenewal: true,
    email: 'a@example.com',
    certificates: [
      {
        name: '<test>',
        domains: ['example.com'],
        notAfter: '2000-01-01',
        daysLeft: -1,
        issuer: '<issuer>',
        vhosts: [{ name: 'a.conf', enabled: true }]
      },
      { name: 'soon', domains: [], notAfter: '2999-01-01', daysLeft: 10, issuer: '', vhosts: [] }
    ]
  });
  assert.match(ctx.nginxPage.innerHTML, /Muddati o‘tgan/);
  assert.match(ctx.nginxPage.innerHTML, /alert-pill warning/);
  assert.match(ctx.nginxPage.innerHTML, /disabled title=/);
  assert.match(ctx.nginxPage.innerHTML, /&lt;test&gt;/);
  assert.match(ctx.nginxPage.innerHTML, /&lt;issuer&gt;/);
  assert.equal(ctx.nginxPage.dataset.certEmail, 'a@example.com');
});

test('qolgan kunlar chegaralari va noma’lum muddat', () => {
  const ctx = context();
  assert.match(ctx.certDays({ daysLeft: 6 }), /critical/);
  assert.match(ctx.certDays({ daysLeft: 7 }), /warning/);
  assert.match(ctx.certDays({ daysLeft: 14 }), /resolved/);
  assert.equal(ctx.certDays({ daysLeft: null }), '—');
});
