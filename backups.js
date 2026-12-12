'use strict';
const fs = require('fs'),
  f = fs.promises,
  path = require('path'),
  crypto = require('crypto'),
  { spawn } = require('child_process'),
  { pipeline } = require('stream/promises'),
  zlib = require('zlib');
const archive = require('./backup-archive');
const auth = require('./auth'),
  dir = path.resolve(process.env.BACKUP_DIR || path.join(auth.dataDir, 'backups')),
  jobs = new Map(),
  pendingJobs = new Set();
function trackJob(p) {
  pendingJobs.add(p);
  p.finally(() => pendingJobs.delete(p)).catch(() => {});
}
const downloads = new Map();
const finishedListeners = new Set();
function onJobFinished(fn) {
  finishedListeners.add(fn);
  return () => finishedListeners.delete(fn);
}
const valid = /^(volume|database|project)--([a-zA-Z0-9_.-]+)--(\d{8}-\d{6})\.(tar\.gz|sql\.gz|archive\.gz|tar)$/;
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
for (const n of fs.readdirSync(dir))
  if (n.endsWith('.partial') || n === '.tmp') fs.rmSync(path.join(dir, n), { recursive: true, force: true });
function engine(image) {
  const s = String(image || '')
    .toLowerCase()
    .split('@')[0]
    .split('/')
    .pop()
    .split(':')[0];
  if (/^(postgres|postgresql|postgis|timescaledb(-ha)?)$/.test(s)) return 'postgres';
  if (/^(mysql|mysql-server|mariadb|percona|percona-server)$/.test(s)) return 'mysql';
  if (/^(mongo|mongodb|mongodb-community-server)$/.test(s)) return 'mongo';
  return null;
}
function safe(s) {
  return (
    String(s)
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 120) || 'item'
  );
}
function inside(base, p) {
  const r = path.relative(base, p);
  return r && !r.startsWith('..' + path.sep) && r !== '..' && !path.isAbsolute(r);
}
function output(args, file, gzip = false, command = 'docker') {
  return new Promise((resolve, reject) => {
    const c = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] }),
      out = fs.createWriteStream(file, { mode: 0o600, flags: 'wx' });
    let err = '';
    c.stderr.on('data', x => {
      if (err.length < 4096) err += x.toString().slice(0, 4096 - err.length);
    });
    const exit = new Promise((ok, no) => {
      c.on('error', no);
      c.on('close', code => (code === 0 ? ok() : no(Error(err || `Jarayon xatosi (${code})`))));
    });
    const stream = gzip ? pipeline(c.stdout, zlib.createGzip(), out) : pipeline(c.stdout, out);
    Promise.all([exit, stream]).then(resolve, e => {
      c.kill();
      reject(e);
    });
  });
}
const common = [
  'run',
  '--rm',
  '--network',
  'none',
  '--cap-drop',
  'ALL',
  '--cap-add',
  'DAC_READ_SEARCH',
  '--security-opt',
  'no-new-privileges'
];
function volume(name, file) {
  return output(
    [
      ...common,
      '--mount',
      `type=volume,src=${name},dst=/data,readonly`,
      'alpine:3.21',
      'tar',
      '-czf',
      '-',
      '-C',
      '/data',
      '.'
    ],
    file
  );
}
function dump(id, e, file) {
  let script =
    e === 'postgres'
      ? 'PGPASSWORD="${POSTGRES_PASSWORD:-}" pg_dumpall -U "${POSTGRES_USER:-postgres}" --clean --if-exists'
      : e === 'mysql'
        ? 'if command -v mariadb-dump >/dev/null 2>&1; then d=mariadb-dump; else d=mysqldump; fi; MYSQL_PWD="${MARIADB_ROOT_PASSWORD:-${MYSQL_ROOT_PASSWORD:-}}" "$d" -uroot --all-databases --single-transaction --routines --events'
        : 'if [ -n "${MONGO_INITDB_ROOT_USERNAME:-}" ] && [ -n "${MONGO_INITDB_ROOT_PASSWORD:-}" ]; then exec mongodump --archive --gzip -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin; else exec mongodump --archive --gzip; fi';
  return output(['exec', id, 'sh', '-c', script], file, e !== 'mongo');
}
function ext(e) {
  return e === 'mongo' ? 'archive.gz' : 'sql.gz';
}
async function inspect(docker, ids) {
  return ids.length ? JSON.parse(await docker(['inspect', ...ids])) : [];
}
async function targets(docker, lines) {
  const [v, c] = await Promise.all([
    docker(['volume', 'ls', '--format', '{{json .}}']),
    docker(['ps', '-a', '--format', '{{json .}}'])
  ]);
  const rows = lines(c),
    running = rows.filter(x => x.State === 'running' && engine(x.Image));
  return {
    volumes: lines(v).map(x => x.Name),
    databases: running.map(x => ({ id: x.ID, name: x.Names, engine: engine(x.Image) })),
    projects: [
      ...new Set(
        rows
          .map(
            x =>
              (x.Labels || '')
                .split(',')
                .find(y => y.startsWith('com.docker.compose.project='))
                ?.split('=')[1]
          )
          .filter(Boolean)
      )
    ]
  };
}
async function project(name, job, docker, lines, dest) {
  const tmp = path.join(dir, '.tmp', job.id);
  await f.mkdir(tmp, { recursive: true, mode: 0o700 });
  const manifest = { project: name, time: new Date().toISOString(), containers: [], items: [] };
  const record = async (item, fn) => {
    try {
      await fn();
      manifest.items.push({ ...item, status: 'ok' });
    } catch (e) {
      manifest.items.push({ ...item, status: 'error', reason: e.message });
      await f.rm(path.join(tmp, item.path || ''), { force: true }).catch(() => {});
    }
  };
  try {
    const rows = lines(
      await docker(['ps', '-a', '--filter', `label=com.docker.compose.project=${name}`, '--format', '{{json .}}'])
    );
    if (!rows.length) throw Error('Loyiha topilmadi');
    const cs = await inspect(
      docker,
      rows.map(x => x.ID)
    );
    manifest.containers = cs.map(c => ({ name: c.Name.replace(/^\//, ''), image: c.Config.Image }));
    const labels = cs[0].Config.Labels || {},
      base = labels['com.docker.compose.project.working_dir'];
    if (base && path.isAbsolute(base)) {
      const files = (labels['com.docker.compose.project.config_files'] || '')
        .split(',')
        .filter(Boolean)
        .map(x => path.resolve(base, x))
        .filter(x => inside(base, x))
        .map(x => path.relative(base, x));
      files.push('.env');
      await record({ path: 'compose.tar.gz' }, () =>
        output(
          [
            ...common,
            '--mount',
            `type=bind,src=${base},dst=/src,readonly`,
            'alpine:3.21',
            'sh',
            '-c',
            'cd /src && for f in "$@"; do [ -f "$f" ] && echo "$f"; done | tar -czf - -T -',
            'sh',
            ...files
          ],
          path.join(tmp, 'compose.tar.gz')
        )
      );
    } else manifest.items.push({ path: 'compose.tar.gz', status: 'skipped', reason: 'Ishchi katalog mavjud emas' });
    for (const d of ['databases', 'volumes', 'binds']) await f.mkdir(path.join(tmp, d), { mode: 0o700 });
    const dumped = new Set();
    for (const c of cs) {
      const e = engine(c.Config.Image);
      if (!e || !c.State.Running) continue;
      const p = `databases/${safe(c.Name.replace(/^\//, ''))}.${ext(e)}`;
      await record({ path: p }, async () => {
        await dump(c.Id, e, path.join(tmp, p));
        dumped.add(c.Id);
      });
    }
    const volumes = new Map(),
      binds = new Set();
    for (const c of cs)
      for (const m of c.Mounts || []) {
        if (m.Type === 'volume' && m.Name) {
          if (!volumes.has(m.Name)) volumes.set(m.Name, []);
          volumes.get(m.Name).push(c.Id);
        }
        if (m.Type === 'bind') binds.add(m.Source);
      }
    for (const [v, owners] of volumes) {
      const p = `volumes/${safe(v)}.tar.gz`;
      if (owners.every(id => dumped.has(id))) {
        manifest.items.push({ path: p, status: 'skipped', reason: 'Ma’lumotlar bazasi dump qilindi' });
        continue;
      }
      await record({ path: p }, () => volume(v, path.join(tmp, p)));
    }
    for (const b of binds) {
      const p = `binds/${safe(b)}-${crypto.createHash('sha256').update(b).digest('hex').slice(0, 8)}.tar.gz`;
      if (!base || !(path.resolve(base) === path.resolve(b) || inside(base, b))) {
        manifest.items.push({ path: p, source: b, status: 'skipped', reason: 'Ishchi katalog tashqarisida' });
        continue;
      }
      await record({ path: p, source: b }, () =>
        output(
          [
            ...common,
            '--mount',
            `type=bind,src=${b},dst=/src,readonly`,
            'alpine:3.21',
            'tar',
            '-czf',
            '-',
            '-C',
            '/',
            'src'
          ],
          path.join(tmp, p)
        )
      );
    }
    await f.writeFile(path.join(tmp, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
    await output(['-cf', '-', '-C', tmp, '.'], dest, false, 'tar');
  } finally {
    await f.rm(tmp, { recursive: true, force: true });
  }
}
async function start(type, target, docker, lines) {
  if (
    !['volume', 'database', 'project'].includes(type) ||
    typeof target !== 'string' ||
    !/^[a-zA-Z0-9_.-]{1,128}$/.test(target) ||
    (type === 'project' && !/^[a-z0-9][a-z0-9_-]*$/.test(target))
  )
    throw Error('Backup turi yoki nomi noto‘g‘ri');
  if ([...jobs.values()].some(j => j.status === 'running' && j.type === type && j.target === target))
    throw Error('Bu backup allaqachon bajarilmoqda');
  if ([...jobs.values()].filter(j => j.status === 'running').length >= 2)
    throw Error('Bir vaqtda ko‘pi bilan 2 ta backup bajariladi');
  const ts = await targets(docker, lines),
    db = ts.databases.find(x => x.id === target || x.name === target);
  if (
    (type === 'volume' && !ts.volumes.includes(target)) ||
    (type === 'database' && !db) ||
    (type === 'project' && !ts.projects.includes(target))
  )
    throw Error('Manba topilmadi');
  if (type === 'database') target = db.id;
  if ([...jobs.values()].filter(j => j.status === 'running').length >= 2)
    throw Error('Bir vaqtda ko‘pi bilan 2 ta backup bajariladi');
  if ([...jobs.values()].some(j => j.status === 'running' && j.type === type && j.target === target))
    throw Error('Bu backup allaqachon bajarilmoqda');
  const job = {
    id: crypto.randomUUID(),
    type,
    target,
    status: 'running',
    error: null,
    file: null,
    started: new Date().toISOString(),
    finished: null
  };
  jobs.set(job.id, job);
  while (jobs.size > 30) {
    const old = [...jobs].find(([, j]) => j.status !== 'running');
    if (!old) break;
    jobs.delete(old[0]);
  }
  const stamp = job.started.slice(0, 19).replace(/[-:]/g, '').replace('T', '-'),
    name = `${type}--${type === 'database' ? safe(db.name) : target}--${stamp}.${type === 'volume' ? 'tar.gz' : type === 'project' ? 'tar' : ext(db.engine)}`,
    partial = path.join(dir, name + '.partial');
  trackJob(
    (async () => {
      try {
        if (type === 'volume') await volume(target, partial);
        else if (type === 'database') await dump(db.id, db.engine, partial);
        else await project(target, job, docker, lines, partial);
        await f.link(partial, path.join(dir, name));
        await f.unlink(partial);
        if (type === 'database')
          await updateMeta((d, m) => {
            m.engines ||= {};
            m.engines[name] = db.engine;
          });
        job.file = name;
        job.status = 'done';
      } catch (e) {
        await f.rm(partial, { force: true });
        job.error = e.message;
        job.status = 'error';
      } finally {
        job.finished = new Date().toISOString();
        for (const fn of finishedListeners)
          try {
            fn({ ...job });
          } catch {}
      }
    })()
  );
  return job;
}
let metaQueue = Promise.resolve();
async function meta() {
  try {
    return JSON.parse(await f.readFile(path.join(dir, '.meta.json'), 'utf8'));
  } catch {
    return { downloaded: {} };
  }
}
function updateMeta(fn) {
  const work = metaQueue.then(async () => {
    const m = await meta();
    m.downloaded ||= {};
    fn(m.downloaded, m);
    const tmp = path.join(dir, '.meta.json.partial');
    await f.writeFile(tmp, JSON.stringify(m), { mode: 0o600 });
    await f.rename(tmp, path.join(dir, '.meta.json'));
  });
  metaQueue = work.catch(() => {});
  return work;
}
async function list() {
  const m = await meta(),
    files = [];
  for (const name of await f.readdir(dir)) {
    const match = valid.exec(name);
    if (!match) continue;
    const stat = await f.stat(path.join(dir, name));
    if (stat.isFile())
      files.push({
        name,
        type: match[1],
        target: match[2],
        size: stat.size,
        created: stat.mtime.toISOString(),
        ...(match[1] === 'database'
          ? { engine: m.engines?.[name] || (match[4] === 'archive.gz' ? 'mongo' : null) }
          : {}),
        downloaded: m.downloaded?.[name] || null
      });
  }
  const s = await f.statfs(dir);
  return {
    files: files.sort((a, b) => b.created.localeCompare(a.created)),
    jobs: [...jobs.values()].reverse(),
    disk: { free: s.bavail * s.bsize, total: s.blocks * s.bsize }
  };
}
async function route(req, res, url, json, docker, lines) {
  if (url.pathname === '/api/backups/bundle' && req.method === 'GET') {
    await bundle(req, res, url);
    return true;
  }
  if (url.pathname === '/api/backups/restore' && req.method === 'POST') {
    if (!auth.requireSudo(req, res, json)) return true;
    let raw = '';
    for await (const c of req) {
      raw += c;
      if (raw.length > 4096) throw Error('So‘rov juda katta');
    }
    const b = JSON.parse(raw || '{}');
    const job = await restore(b, docker, lines);
    auth.audit(req, 'backup.restore', { file: b.file, target: b.target, job: job.id });
    json(res, 200, { job });
    return true;
  }
  if (url.pathname === '/api/backups' && req.method === 'GET') {
    json(res, 200, await list());
    return true;
  }
  if (url.pathname === '/api/backups/targets' && req.method === 'GET') {
    json(res, 200, await targets(docker, lines));
    return true;
  }
  if (url.pathname === '/api/backups' && req.method === 'POST') {
    let body = '';
    for await (const c of req) {
      body += c;
      if (body.length > 4096) throw Error('So‘rov juda katta');
    }
    const b = JSON.parse(body),
      job = await start(b.type, b.target, docker, lines);
    auth.audit(req, 'backup.create', { type: job.type, target: job.target });
    json(res, 200, { job });
    return true;
  }
  const m = url.pathname.match(/^\/api\/backups\/file\/([^/]+)$/);
  if (!m) return false;
  const name = decodeURIComponent(m[1]);
  const match = valid.exec(name);
  if (
    !match ||
    !(
      (match[1] === 'volume' && match[4] === 'tar.gz') ||
      (match[1] === 'database' && ['sql.gz', 'archive.gz'].includes(match[4])) ||
      (match[1] === 'project' && match[4] === 'tar')
    )
  )
    return (json(res, 400, { error: 'Fayl nomi noto‘g‘ri' }), true);
  const file = path.join(dir, name);
  if (req.method === 'DELETE') {
    await f.unlink(file);
    await updateMeta((d, m) => {
      delete d[name];
      if (m.engines) delete m.engines[name];
    });
    auth.audit(req, 'backup.delete', { file: name });
    json(res, 200, { ok: true });
    return true;
  }
  if (req.method === 'GET') {
    downloads.set(name, (downloads.get(name) || 0) + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      const n = (downloads.get(name) || 1) - 1;
      if (n) downloads.set(name, n);
      else downloads.delete(name);
    };
    res.once('close', release);
    const stat = await f.stat(file).catch(e => {
      release();
      throw e;
    });
    if (!stat.isFile()) throw Error('Fayl topilmadi');
    auth.audit(req, 'backup.download', { file: name });
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${name}"`
    });
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    res.on('finish', () => {
      if (res.writableFinished) updateMeta(d => (d[name] = new Date().toISOString())).catch(() => {});
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
    return true;
  }
  return false;
}
async function autoDelete(name) {
  if (downloads.has(name)) return false;
  const files = (await list()).files,
    file = files.find(x => x.name === name);
  if (!file || downloads.has(name)) return false;
  const recent = files.filter(
    x => x.type === file.type && x.target === file.target && Date.parse(x.created) > Date.now() - 86400000
  );
  if (recent.length === 1 && recent[0].name === name) return false;
  fs.unlinkSync(path.join(dir, name));
  await updateMeta(d => delete d[name]);
  return true;
}
async function sniffEngine(file) {
  let head = '';
  const input = fs.createReadStream(file, { end: 1048575 }),
    gz = zlib.createGunzip();
  input.on('error', e => gz.destroy(e));
  input.pipe(gz);
  try {
    for await (const c of gz) {
      head += c.toString('utf8');
      if (head.length >= 16384) break;
    }
  } catch {
  } finally {
    input.destroy();
    gz.destroy();
  }
  if (/PostgreSQL database/i.test(head)) return 'postgres';
  if (/(MySQL|MariaDB) dump/i.test(head)) return 'mysql';
  return null;
}
function validFile(name) {
  const m = typeof name === 'string' && valid.exec(name);
  return m &&
    ((m[1] === 'volume' && m[4] === 'tar.gz') ||
      (m[1] === 'database' && ['sql.gz', 'archive.gz'].includes(m[4])) ||
      (m[1] === 'project' && m[4] === 'tar'))
    ? m
    : null;
}
async function bundle(req, res, url) {
  if (url.searchParams.getAll('files').length !== 1 || [...url.searchParams.keys()].some(x => x !== 'files'))
    throw Error('Fayl tanlovi noto‘g‘ri');
  const names = url.searchParams.get('files').split(',');
  if (
    !names.length ||
    names.length > 50 ||
    new Set(names).size !== names.length ||
    names.some(n => !validFile(n) || Buffer.byteLength(n) > 100)
  )
    throw Error('Fayl tanlovi noto‘g‘ri');
  const opened = [];
  try {
    for (const name of names) {
      const fd = await f.open(path.join(dir, name), 'r');
      opened.push({ name, fd });
      const stat = await fd.stat();
      if (!stat.isFile()) throw Error('Fayl topilmadi');
      opened.at(-1).stat = stat;
    }
    for (const x of opened) x.header = archive.header(x.name, x.stat.size, x.stat.mtimeMs / 1000);
    const size = opened.reduce((n, x) => n + 512 + x.stat.size + archive.padding(x.stat.size), 1024);
    if (!Number.isSafeInteger(size)) throw Error('Arxiv hajmi noto‘g‘ri');
    for (const n of names) downloads.set(n, (downloads.get(n) || 0) + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      for (const n of names) {
        const count = downloads.get(n) - 1;
        if (count) downloads.set(n, count);
        else downloads.delete(n);
      }
    };
    res.once('close', release);
    auth.audit(req, 'backup.download_bundle', { files: names });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
    res.writeHead(200, {
      'Content-Type': 'application/x-tar',
      'Content-Length': size,
      'Content-Disposition': `attachment; filename="backups-${stamp}.tar"`
    });
    res.once('finish', () => {
      if (res.writableFinished)
        updateMeta(d => {
          const now = new Date().toISOString();
          for (const n of names) d[n] = now;
        }).catch(() => {});
    });
    async function* contents() {
      for (const x of opened) {
        yield x.header;
        if (x.stat.size) {
          let read = 0;
          const stream = x.fd.createReadStream({ autoClose: false, start: 0, end: x.stat.size - 1 });
          for await (const chunk of stream) {
            read += chunk.length;
            yield chunk;
          }
          if (read !== x.stat.size) throw Error('Backup fayli o‘zgargan');
        }
        yield Buffer.alloc(archive.padding(x.stat.size));
      }
      yield Buffer.alloc(1024);
    }
    await pipeline(require('stream').Readable.from(contents()), res);
  } finally {
    for (const x of opened) await x.fd.close().catch(() => {});
  }
}
function restoreProcess(args, file, compressed, job, spawnFn = spawn) {
  return new Promise((resolve, reject) => {
    const child = spawnFn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const log = x => {
      job.log = (job.log + x.toString()).slice(-16384);
    };
    child.stdout.on('data', log);
    child.stderr.on('data', log);
    const exit = new Promise((ok, no) => {
      child.on('error', no);
      child.on('close', code => (code === 0 ? ok() : no(Error('Tiklash jarayoni xatosi (' + code + ')'))));
    });
    const stream = compressed
      ? pipeline(fs.createReadStream(file), zlib.createGunzip(), child.stdin)
      : pipeline(fs.createReadStream(file), child.stdin);
    Promise.all([exit, stream]).then(resolve, e => {
      child.kill();
      reject(e);
    });
  });
}
async function restore(b, docker, lines, spawnFn = spawn) {
  if (
    !b ||
    typeof b !== 'object' ||
    Array.isArray(b) ||
    Object.keys(b).some(k => !['file', 'target', 'confirm'].includes(k)) ||
    !validFile(b.file) ||
    typeof b.target !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(b.target) ||
    b.confirm !== b.target
  )
    throw Error('Tiklash ma’lumotlari noto‘g‘ri');
  const match = validFile(b.file);
  if (match[1] === 'project') throw Error('Loyiha backupini qo‘lda tiklang');
  const file = path.join(dir, b.file),
    stat = await f.stat(file);
  if (!stat.isFile()) throw Error('Fayl topilmadi');
  const ts = await targets(docker, lines);
  let db, sourceEngine;
  if (match[1] === 'database') {
    db = ts.databases.find(x => x.id === b.target || x.name === b.target);
    if (!db || typeof db.id !== 'string' || !/^[a-f0-9]{12,64}$/.test(db.id))
      throw Error('Ishlayotgan ma’lumotlar bazasi topilmadi');
    sourceEngine = (await meta()).engines?.[b.file] || (match[4] === 'archive.gz' ? 'mongo' : await sniffEngine(file));
    if (!sourceEngine || sourceEngine !== db.engine) throw Error('Backup bazasi turi aniqlanmadi yoki mos emas');
  }
  if (
    [...jobs.values()].filter(j => j.status === 'running').length >= 2 ||
    [...jobs.values()].some(j => j.status === 'running' && j.operation === 'restore' && j.target === b.target)
  )
    throw Error('Tiklash allaqachon bajarilmoqda');
  const job = {
    id: crypto.randomUUID(),
    operation: 'restore',
    type: match[1],
    target: b.target,
    status: 'running',
    error: null,
    file: b.file,
    log: '',
    started: new Date().toISOString(),
    finished: null
  };
  jobs.set(job.id, job);
  while (jobs.size > 30) {
    const old = [...jobs].find(([, j]) => j.status !== 'running');
    if (!old) break;
    jobs.delete(old[0]);
  }
  downloads.set(b.file, (downloads.get(b.file) || 0) + 1);
  trackJob(
    (async () => {
      try {
        if (match[1] === 'volume') {
          job.log += 'Arxiv tekshirilmoqda\n';
          await archive.validateArchive(file);
          if (!ts.volumes.includes(b.target)) await docker(['volume', 'create', b.target]);
          const script =
            'if [ -n "$(ls -A /data)" ]; then echo "Volume bo‘sh emas" >&2; exit 1; fi; exec tar -xzf - -C /data';
          await restoreProcess(
            [
              'run',
              '--rm',
              '-i',
              '--network',
              'none',
              '--mount',
              `type=volume,src=${b.target},dst=/data`,
              'alpine:3.21',
              'sh',
              '-c',
              script
            ],
            file,
            false,
            job,
            spawnFn
          );
        } else {
          const script =
            sourceEngine === 'postgres'
              ? 'exec psql -v ON_ERROR_STOP=0 -U "${POSTGRES_USER:-postgres}" -d postgres'
              : sourceEngine === 'mysql'
                ? 'export MYSQL_PWD="${MARIADB_ROOT_PASSWORD:-${MYSQL_ROOT_PASSWORD:-}}"; if command -v mariadb >/dev/null 2>&1; then exec mariadb -uroot; else exec mysql -uroot; fi'
                : 'if [ -n "${MONGO_INITDB_ROOT_USERNAME:-}" ] && [ -n "${MONGO_INITDB_ROOT_PASSWORD:-}" ]; then exec mongorestore --archive --gzip --drop -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin; else exec mongorestore --archive --gzip --drop; fi';
          await restoreProcess(['exec', '-i', db.id, 'sh', '-c', script], file, sourceEngine !== 'mongo', job, spawnFn);
        }
        job.status = 'done';
        job.log += 'Tiklash tugadi\n';
      } catch (e) {
        job.error = e.message;
        job.status = 'error';
        job.log += e.message + '\n';
      } finally {
        job.finished = new Date().toISOString();
        const n = downloads.get(b.file) - 1;
        if (n) downloads.set(b.file, n);
        else downloads.delete(b.file);
      }
    })()
  );
  return job;
}
async function handle(req, res, url, json, docker, lines) {
  if (!/^\/api\/backups(?:\/|$)/.test(url.pathname)) return false;
  try {
    return await route(req, res, url, json, docker, lines);
  } catch (e) {
    if (res.headersSent) {
      res.destroy();
      return true;
    }
    json(res, 400, { error: e instanceof SyntaxError ? 'JSON noto‘g‘ri' : e.message });
    return true;
  }
}
function hold(name) {
  if (!validFile(name)) throw Error('Fayl nomi noto‘g‘ri');
  downloads.set(name, (downloads.get(name) || 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const count = downloads.get(name) - 1;
    if (count) downloads.set(name, count);
    else downloads.delete(name);
  };
}
module.exports = {
  hold,
  drain: async () => {
    await Promise.allSettled([...pendingJobs]);
    await metaQueue;
  },
  handle,
  engine,
  start,
  list,
  targets,
  onJobFinished,
  autoDelete,
  isDownloading: name => downloads.has(name),
  restore,
  bundle,
  sniffEngine
};
