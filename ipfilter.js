'use strict';
const net = require('net');
const DEFAULT_PROXIES = '127.0.0.1,::1,172.16.0.0/12';
function parseAddress(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().toLowerCase();
  if (s.startsWith('::ffff:') && net.isIP(s.slice(7)) === 4) s = s.slice(7);
  const family = net.isIP(s);
  if (!family) return null;
  if (family === 4) return { family, value: s.split('.').reduce((n, x) => (n << 8n) + BigInt(x), 0n), text: s };
  let parts = s.split('::');
  const expand = side =>
    side
      ? side
          .split(':')
          .flatMap(x =>
            x.includes('.')
              ? [
                  ((Number(x.split('.')[0]) << 8) | Number(x.split('.')[1])).toString(16),
                  ((Number(x.split('.')[2]) << 8) | Number(x.split('.')[3])).toString(16)
                ]
              : [x]
          )
      : [];
  const left = expand(parts[0]),
    right = expand(parts[1]);
  const words = parts.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  const value = words.reduce((n, x) => (n << 16n) + BigInt('0x' + x), 0n);
  if (value >> 32n === 0xffffn) {
    const v = value & 0xffffffffn;
    return { family: 4, value: v, text: [24n, 16n, 8n, 0n].map(shift => Number((v >> shift) & 255n)).join('.') };
  }
  return { family, value, text: s };
}
function parseList(value) {
  if (!value || !value.trim()) return [];
  return value.split(',').map(entry => {
    const parts = entry.trim().split('/'),
      address = parseAddress(parts[0]);
    if (!address || parts.length > 2 || (parts.length === 2 && !/^\d+$/.test(parts[1])))
      throw new Error(`IP/CIDR noto‘g‘ri: ${entry}`);
    let bits = address.family === 4 ? 32 : 128,
      prefix = parts.length === 2 ? Number(parts[1]) : bits;
    if (address.family === 4 && parts[0].toLowerCase().startsWith('::ffff:') && prefix >= 96) prefix -= 96;
    if (prefix < 0 || prefix > bits) throw new Error(`IP/CIDR noto‘g‘ri: ${entry}`);
    return { family: address.family, value: address.value, bits, prefix };
  });
}
function matches(ip, list) {
  const a = parseAddress(ip);
  if (!a) return false;
  return list.some(
    n => n.family === a.family && a.value >> BigInt(n.bits - n.prefix) === n.value >> BigInt(n.bits - n.prefix)
  );
}
function createFilter(options = {}) {
  const allowed = parseList(options.allowed ?? process.env.ALLOWED_IPS ?? '');
  const trusted = parseList(options.trusted ?? process.env.TRUSTED_PROXIES ?? DEFAULT_PROXIES);
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === '1';
  function clientIp(req) {
    let current = parseAddress(req.socket?.remoteAddress || '');
    if (!current) return '';
    if (trustProxy && matches(current.text, trusted)) {
      const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',');
      for (let i = forwarded.length - 1; i >= 0; i--) {
        if (!matches(current.text, trusted)) break;
        const next = parseAddress(forwarded[i]);
        if (!next) break;
        current = next;
      }
    }
    return current.text;
  }
  return { clientIp, allowed: req => !allowed.length || matches(clientIp(req), allowed) };
}
const defaultFilter = createFilter();
module.exports = {
  parseAddress,
  parseList,
  matches,
  createFilter,
  clientIp: defaultFilter.clientIp,
  allowed: defaultFilter.allowed
};
