'use strict';
const fs = require('fs'),
  zlib = require('zlib');
function octal(value, width) {
  if (!Number.isSafeInteger(value) || value < 0 || value.toString(8).length > width - 1)
    throw Error('Arxiv hajmi noto‘g‘ri');
  return value.toString(8).padStart(width - 1, '0') + '\0';
}
function header(name, size, mtime) {
  if (typeof name !== 'string' || Buffer.byteLength(name) > 100 || !name || name.includes('\0'))
    throw Error('Arxiv nomi noto‘g‘ri');
  const b = Buffer.alloc(512);
  b.write(name, 0, 100);
  b.write(octal(0o600, 8), 100);
  b.write(octal(0, 8), 108);
  b.write(octal(0, 8), 116);
  b.write(octal(size, 12), 124);
  b.write(octal(Math.floor(mtime), 12), 136);
  b.fill(32, 148, 156);
  b[156] = 48;
  b.write('ustar\0', 257);
  b.write('00', 263);
  const sum = b.reduce((a, x) => a + x, 0);
  b.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return b;
}
const padding = size => (512 - (size % 512)) % 512;
function validatePath(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    !name.startsWith('/') &&
    !name.split('/').includes('..') &&
    !name.includes('\0')
  );
}
function number(b) {
  const s = b.toString('ascii').replace(/\0.*$/s, '').trim();
  if (!/^[0-7]+$/.test(s)) throw Error('Arxiv sarlavhasi noto‘g‘ri');
  const n = parseInt(s, 8);
  if (!Number.isSafeInteger(n)) throw Error('Arxiv hajmi noto‘g‘ri');
  return n;
}
async function validateArchive(file) {
  const stat = await fs.promises.stat(file);
  if (stat.size > 100 * 1024 * 1024) throw Error('Arxiv 100 MB dan katta');
  let buf = Buffer.alloc(0),
    skip = 0,
    count = 0,
    total = 0,
    zeros = 0;
  const input = fs.createReadStream(file),
    gunzip = zlib.createGunzip();
  input.on('error', e => gunzip.destroy(e));
  input.pipe(gunzip);
  try {
    for await (const chunk of gunzip) {
      buf = Buffer.concat([buf, chunk]);
      while (true) {
        if (skip) {
          const n = Math.min(skip, buf.length);
          skip -= n;
          buf = buf.subarray(n);
          if (skip || !buf.length) break;
        }
        if (buf.length < 512) break;
        const h = buf.subarray(0, 512);
        buf = buf.subarray(512);
        if (h.every(x => x === 0)) {
          zeros++;
          continue;
        }
        if (zeros) throw Error('Arxiv oxiri noto‘g‘ri');
        const expected = number(h.subarray(148, 156));
        let sum = 0;
        for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
        if (sum !== expected) throw Error('Arxiv sarlavhasi noto‘g‘ri');
        const field = (a, b) => h.subarray(a, b).toString('utf8').replace(/\0.*$/s, '');
        const name = field(0, 100),
          prefix = field(345, 500),
          full = prefix ? prefix + '/' + name : name,
          type = h[156];
        if (!validatePath(full) || ![0, 48, 53].includes(type)) throw Error('Arxivda xavfli yo‘l yoki havola mavjud');
        const size = number(h.subarray(124, 136));
        if (type === 53 && size !== 0) throw Error('Arxiv sarlavhasi noto‘g‘ri');
        if (++count > 10000 || (total += size) > 1024 ** 3) throw Error('Arxiv hajmi yoki fayllar soni juda katta');
        skip = size + padding(size);
      }
    }
    if (skip || buf.length || zeros < 2) throw Error('Arxiv to‘liq emas');
  } finally {
    input.destroy();
    gunzip.destroy();
  }
}
module.exports = { header, padding, validatePath, validateArchive };
