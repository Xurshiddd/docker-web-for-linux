'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  zlib = require('node:zlib'),
  { execFileSync } = require('node:child_process');
const { header, padding, validatePath, validateArchive } = require('../backup-archive');
test('ustar headers, checksums and padding round trip through tar', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-tar-'));
  try {
    const data = Buffer.from('hello'),
      h = header('volume--data--20240101-000000.tar.gz', data.length, 1704067200),
      tar = path.join(dir, 'bundle.tar');
    fs.writeFileSync(tar, Buffer.concat([h, data, Buffer.alloc(padding(data.length)), Buffer.alloc(1024)]));
    const out = execFileSync('tar', ['-tvf', tar], { encoding: 'utf8' });
    assert.match(out, /-rw-------/);
    assert.match(out, /volume--data--20240101-000000\.tar\.gz/);
    assert.equal(execFileSync('tar', ['-xOf', tar], { encoding: 'utf8' }), 'hello');
    assert.equal(padding(512), 0);
    assert.equal(padding(513), 511);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('archive validation rejects traversal, links, corruption and truncation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-check-')),
    file = path.join(dir, 'a.gz');
  const write = b => fs.writeFileSync(file, zlib.gzipSync(b));
  const tar = h => Buffer.concat([h, Buffer.alloc(1024)]);
  try {
    assert.equal(validatePath('./dir/file'), true);
    for (const name of ['/etc/passwd', '../x', 'a/../x']) assert.equal(validatePath(name), false);
    write(tar(header('./ok', 0, 0)));
    await validateArchive(file);
    write(tar(header('../bad', 0, 0)));
    await assert.rejects(validateArchive(file));
    const link = header('link', 0, 0);
    link[156] = 50;
    link.fill(32, 148, 156);
    link.write(
      link
        .reduce((a, b) => a + b, 0)
        .toString(8)
        .padStart(6, '0') + '\0 ',
      148
    );
    write(tar(link));
    await assert.rejects(validateArchive(file));
    const corrupt = header('bad', 0, 0);
    corrupt[0] = 88;
    write(tar(corrupt));
    await assert.rejects(validateArchive(file));
    write(header('short', 0, 0));
    await assert.rejects(validateArchive(file));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
