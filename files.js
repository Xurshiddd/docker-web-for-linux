'use strict';

const path = require('path').posix;
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const host = require('./hostexec');

const MAX_TEXT = 2 * 1024 * 1024;
const protectedPaths = new Set([
  '/',
  '/etc',
  '/boot',
  '/usr',
  '/bin',
  '/sbin',
  '/lib',
  '/lib64',
  '/proc',
  '/sys',
  '/dev'
]);
const script = String.raw`
import os, sys, json, stat, pwd, grp, tempfile, shutil, tarfile
# Report errors as one short line instead of a traceback (exit code stays 1).
sys.excepthook = lambda t, v, tb: sys.stderr.write((str(v) or t.__name__) + '\n')
op, p = sys.argv[1], sys.argv[2]
def info(s):
    return {'mtimeNs': str(s.st_mtime_ns), 'size': s.st_size}
def protected(p):
    return os.path.normpath(p) in ('/', '/etc', '/boot', '/usr', '/bin', '/sbin', '/lib', '/lib64', '/proc', '/sys', '/dev') or os.path.realpath(p) in ('/', '/etc', '/boot', '/usr', '/bin', '/sbin', '/lib', '/lib64', '/proc', '/sys', '/dev')
def owner(uid, group=False):
    try: return (grp.getgrgid(uid).gr_name if group else pwd.getpwuid(uid).pw_name)
    except KeyError: return str(uid)
def entry(e):
    s = e.stat(follow_symlinks=False)
    return {'name': e.name, 'type': 'symlink' if stat.S_ISLNK(s.st_mode) else 'directory' if stat.S_ISDIR(s.st_mode) else 'file' if stat.S_ISREG(s.st_mode) else 'other', 'target': os.readlink(e.path) if stat.S_ISLNK(s.st_mode) else None, 'size': s.st_size, 'permissions': stat.filemode(s.st_mode)[1:], 'mode': format(stat.S_IMODE(s.st_mode), '04o'), 'owner': owner(s.st_uid), 'group': owner(s.st_gid, True), 'mtime': s.st_mtime, **info(s)}
def atomic(data, expected=None, length=None):
    s = os.lstat(p) if os.path.lexists(p) else None
    if s and not stat.S_ISREG(s.st_mode): raise ValueError('Oddiy fayl emas')
    if expected is not None and (not s or info(s) != expected): raise ValueError('CONFLICT: Fayl tashqaridan o‘zgargan')
    fd, tmp = tempfile.mkstemp(prefix='.dashboard-upload-', dir=os.path.dirname(p))
    try:
        with os.fdopen(fd, 'wb') as f:
            if s:
                os.fchown(f.fileno(), s.st_uid, s.st_gid)
                os.fchmod(f.fileno(), stat.S_IMODE(s.st_mode))
            else:
                # New files belong to the directory owner, not root.
                parent = os.stat(os.path.dirname(p))
                os.fchown(f.fileno(), parent.st_uid, parent.st_gid)
                os.fchmod(f.fileno(), 0o644)
            written = 0
            while True:
                chunk = data.read(1024 * 1024)
                if not chunk: break
                written += len(chunk)
                if length is not None and written > length: raise ValueError('Yuklash hajmi noto‘g‘ri')
                f.write(chunk)
            if length is not None and written != length: raise ValueError('Yuklash tugallanmagan')
            f.flush()
            os.fsync(f.fileno())
        if expected is not None and info(os.lstat(p)) != expected: raise ValueError('CONFLICT: Fayl tashqaridan o‘zgargan')
        os.replace(tmp, p)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
if op == 'list':
    entries = []
    with os.scandir(p) as it:
        for e in it:
            if len(entries) == 2000: break
            entries.append(entry(e))
        else: e = None
    print(json.dumps({'entries': entries, 'truncated': e is not None}, ensure_ascii=True))
elif op == 'read':
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as f:
        s = os.fstat(f.fileno())
        if not stat.S_ISREG(s.st_mode) or s.st_size > 2097152: raise ValueError('Oddiy matn fayli juda katta yoki mavjud emas')
        data = f.read(2097153)
        if len(data) > 2097152 or b'\x00' in data: raise ValueError('Binar yoki juda katta fayl')
        content = data.decode('utf-8')
        print(json.dumps({'content': content, **info(s)}, ensure_ascii=True))
elif op == 'save':
    import io
    body = json.load(sys.stdin)
    atomic(io.BytesIO(body['content'].encode('utf-8')), body['version'])
elif op == 'upload': atomic(sys.stdin.buffer, length=int(sys.argv[3]))
elif op == 'download':
    with open(p, 'rb') as f:
        if not stat.S_ISREG(os.fstat(f.fileno()).st_mode): raise ValueError('Oddiy fayl emas')
        shutil.copyfileobj(f, sys.stdout.buffer, 1024 * 1024)
elif op == 'archive':
    if not os.path.isdir(p): raise ValueError('Katalog emas')
    with tarfile.open(fileobj=sys.stdout.buffer, mode='w|gz') as tar: tar.add(p, arcname=os.path.basename(p.rstrip('/')) or 'root', recursive=True)
elif op == 'count':
    if not os.path.isdir(p) or os.path.islink(p): raise ValueError('Katalog emas')
    print(json.dumps({'count': sum(1 for _ in os.scandir(p))}))
elif op in ('delete', 'rename') and protected(p): raise ValueError('Himoyalangan yo‘l')
elif op == 'delete':
    if os.path.isdir(p) and not os.path.islink(p): shutil.rmtree(p)
    else: os.unlink(p)
elif op == 'mkdir':
    os.mkdir(p, 0o755)
    parent = os.stat(os.path.dirname(p))
    os.chown(p, parent.st_uid, parent.st_gid)
elif op == 'rename':
    dest = sys.argv[3]
    if protected(dest) or os.path.lexists(dest): raise ValueError('Maqsad himoyalangan yoki mavjud')
    os.rename(p, dest)
elif op == 'copy':
    dest = sys.argv[3]
    if os.path.lexists(dest): raise ValueError('Maqsad mavjud')
    if os.path.islink(p): os.symlink(os.readlink(p), dest)
    elif os.path.isdir(p): shutil.copytree(p, dest, symlinks=True)
    else: shutil.copy2(p, dest, follow_symlinks=False)
elif op == 'chmod': os.chmod(p, int(sys.argv[3], 8), follow_symlinks=False)
elif op == 'chown': os.chown(p, int(sys.argv[3]), int(sys.argv[4]), follow_symlinks=False)
else: raise ValueError('Amal noto‘g‘ri')
`;

function validPath(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    !value.includes('\0') &&
    path.isAbsolute(value) &&
    path.normalize(value) === value &&
    (value === '/' || !value.endsWith('/'))
  );
}
function checkPath(value) {
  if (!validPath(value)) throw Error('Yo‘l mutlaq va normalizatsiya qilingan bo‘lishi kerak');
  return value;
}
function createFiles({ hostExec = host.hostExec, hostStream = host.hostStream, env = process.env } = {}) {
  const limit = Number(env.FILE_UPLOAD_LIMIT || 1024 * 1024 * 1024);
  if (!Number.isSafeInteger(limit) || limit < 1) throw Error('FILE_UPLOAD_LIMIT noto‘g‘ri');
  async function run(op, p, args = [], input) {
    checkPath(p);
    const result = await hostExec(['python3', '-c', script, op, p, ...args], { input, maxBuffer: 8 * 1024 * 1024 });
    return result.stdout;
  }
  async function transfer(req, res, op, p) {
    let length;
    if (op === 'upload') {
      const header = req.headers['content-length'];
      if (typeof header !== 'string' || !/^\d+$/.test(header)) throw Error('Content-Length talab qilinadi');
      length = Number(header);
      if (!Number.isSafeInteger(length) || length > limit) throw Error('Yuklash hajmi chegaradan oshdi');
    }
    const child = hostStream(['python3', '-c', script, op, p, ...(op === 'upload' ? [String(length)] : [])]);
    let stderr = '';
    child.stderr.on('data', chunk => {
      stderr = (stderr + chunk.toString()).slice(-2048);
    });
    const done = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', code => (code === 0 ? resolve() : reject(Error(stderr || 'Host uzatishi bajarilmadi'))));
    });
    done.catch(() => {});
    try {
      if (op === 'upload') {
        let size = 0;
        const limiter = new Transform({
          transform(chunk, encoding, callback) {
            size += chunk.length;
            callback(size > limit ? Error('Yuklash hajmi chegaradan oshdi') : null, chunk);
          }
        });
        await pipeline(req, limiter, child.stdin);
        await done;
        res.end(JSON.stringify({ ok: true }));
      } else {
        child.stdin.end();
        res.setHeader('Content-Type', op === 'archive' ? 'application/gzip' : 'application/octet-stream');
        const base = (path.basename(p) || 'root') + (op === 'archive' ? '.tar.gz' : '');
        const ascii = base.replace(/[^a-zA-Z0-9._-]/g, '_');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(base)}`
        );
        await pipeline(child.stdout, res);
        await done;
      }
    } catch (error) {
      child.cancel();
      throw error;
    }
  }
  async function handle(req, res, url, json, auth) {
    if (!url.pathname.startsWith('/api/files/')) return false;
    const op = url.pathname.slice('/api/files/'.length);
    try {
      const readOps = ['list', 'read', 'count', 'download', 'archive'];
      const writeOps = ['save', 'upload', 'mkdir', 'rename', 'copy', 'chmod', 'chown', 'delete'];
      if (!(req.method === 'GET' && readOps.includes(op)) && !(req.method === 'POST' && writeOps.includes(op)))
        return json(res, 404, { error: 'Topilmadi' });
      if (writeOps.includes(op) && !auth.requireSudo(req, res, json)) return true;
      if (op === 'upload' || readOps.includes(op)) {
        const p = checkPath(url.searchParams.get('path'));
        auth.audit(req, 'files.' + op, { path: p });
        if (['upload', 'download', 'archive'].includes(op)) {
          await transfer(req, res, op, p);
          return true;
        }
        return json(res, 200, JSON.parse(await run(op, p)));
      }
      let chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_TEXT * 6 + 4096) throw Error('So‘rov juda katta');
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const p = checkPath(body.path);
      auth.audit(req, 'files.' + op, { path: p, ...(body.target ? { target: body.target } : {}) });
      let args = [];
      let input;
      if (['rename', 'copy'].includes(op)) args = [checkPath(body.target)];
      if (['delete', 'rename'].includes(op) && protectedPaths.has(p)) throw Error('Himoyalangan yo‘l');
      if (op === 'chmod') {
        if (typeof body.mode !== 'string' || !/^[0-7]{3,4}$/.test(body.mode)) throw Error('Huquqlar noto‘g‘ri');
        args = [body.mode];
      }
      if (op === 'chown') {
        if (![body.uid, body.gid].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 4294967294))
          throw Error('Egasi yoki guruhi noto‘g‘ri');
        args = [String(body.uid), String(body.gid)];
      }
      if (op === 'save') {
        if (
          typeof body.content !== 'string' ||
          body.content.includes('\0') ||
          Buffer.byteLength(body.content) > MAX_TEXT ||
          !body.version ||
          !/^\d+$/.test(body.version.mtimeNs) ||
          !Number.isSafeInteger(body.version.size) ||
          body.version.size < 0
        )
          throw Error('Matn yoki fayl versiyasi noto‘g‘ri');
        input = JSON.stringify({
          content: body.content,
          version: { mtimeNs: body.version.mtimeNs, size: body.version.size }
        });
      }
      await run(op, p, args, input);
      return json(res, 200, { ok: true });
    } catch (error) {
      if (res.headersSent || res.destroyed) {
        res.destroy(error);
        return true;
      }
      const message = error.message.replace(/^Host buyrug‘i bajarilmadi: /, '').trim();
      return json(res, message.includes('CONFLICT:') ? 409 : 400, { error: message.replace('CONFLICT: ', '') });
    }
  }
  return { handle, run };
}
module.exports = { createFiles, validPath, protectedPaths };
