'use strict';

// Destination validation is kept separate from transport so credentials never
// need to be placed in a command line or returned by the API.
const common = ['name', 'type', 'keepLast'];
const fields = {
  s3: ['endpoint', 'region', 'bucket', 'accessKey', 'secret', 'prefix'],
  sftp: ['host', 'port', 'user', 'password', 'privateKey', 'path']
};
const secrets = ['accessKey', 'secret', 'password', 'privateKey'];

function text(value, max, required = true) {
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1f\x7f]/.test(value) || (required && !value.trim())) {
    throw Error('Manzil ma’lumotlari noto‘g‘ri');
  }
  return value.trim();
}

function validateDestination(input, previous = null) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    !Object.hasOwn(fields, input.type) ||
    Object.keys(input).some(key => !common.includes(key) && !fields[input.type].includes(key)) ||
    (previous && previous.type !== input.type)
  ) {
    throw Error('Manzil ma’lumotlari noto‘g‘ri');
  }
  const result = {
    name: text(input.name, 100),
    type: input.type,
    keepLast: input.keepLast
  };
  if (!Number.isInteger(result.keepLast) || result.keepLast < 1 || result.keepLast > 100) {
    throw Error('Saqlash soni noto‘g‘ri');
  }
  for (const key of fields[input.type]) {
    let value = input[key];
    if (secrets.includes(key) && (value === '' || value === undefined)) {
      value = previous?.[key] || '';
    }
    if (key === 'port') {
      if (!Number.isInteger(value) || value < 1 || value > 65535) throw Error('Port noto‘g‘ri');
      result.port = value;
    } else if (key === 'privateKey') {
      if (typeof value !== 'string' || value.length > 32768 || /[\x00\r]/.test(value)) throw Error('Kalit noto‘g‘ri');
      result[key] = value;
    } else {
      result[key] = text(
        value ?? '',
        2048,
        !['endpoint', 'region', 'prefix', 'password', 'secret', 'accessKey'].includes(key)
      );
    }
  }
  if (result.type === 's3') {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$/.test(result.bucket) || !result.accessKey || !result.secret)
      throw Error('S3 sozlamalari noto‘g‘ri');
    if (result.endpoint) {
      let endpoint;
      try {
        endpoint = new URL(result.endpoint);
      } catch {
        throw Error('Endpoint noto‘g‘ri');
      }
      if (
        !['http:', 'https:'].includes(endpoint.protocol) ||
        endpoint.username ||
        endpoint.password ||
        endpoint.search ||
        endpoint.hash
      )
        throw Error('Endpoint noto‘g‘ri');
    }
  } else {
    if (
      !/^[a-zA-Z0-9][a-zA-Z0-9.:-]{0,252}$/.test(result.host) ||
      !/^[a-zA-Z0-9_.-]{1,128}$/.test(result.user) ||
      (!result.password && !result.privateKey)
    )
      throw Error('SFTP sozlamalari noto‘g‘ri');
  }
  return result;
}

function visibleDestination(destination) {
  const result = {};
  for (const [key, value] of Object.entries(destination)) {
    if (secrets.includes(key)) result[key + 'Set'] = Boolean(value);
    else result[key] = value;
  }
  return result;
}

module.exports = { validateDestination, visibleDestination };

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const IMAGE = 'rclone/rclone:1.69.1';
const OBSCURE_KEY = Buffer.from('9c935b48730a554d6bfd7c63c886a92bd390198eb8128afbf4de162b8b95f638', 'hex');
const filePattern =
  /^(?:volume--[a-zA-Z0-9_.-]+--\d{8}-\d{6}\.tar\.gz|database--[a-zA-Z0-9_.-]+--\d{8}-\d{6}\.(?:sql|archive)\.gz|project--[a-zA-Z0-9_.-]+--\d{8}-\d{6}\.tar)$/;
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function obscure(password, iv = crypto.randomBytes(16)) {
  const cipher = crypto.createCipheriv('aes-256-ctr', OBSCURE_KEY, iv);
  return Buffer.concat([iv, cipher.update(password, 'utf8'), cipher.final()]).toString('base64url');
}

function validName(name) {
  return typeof name === 'string' && name.length <= 255 && filePattern.test(name);
}

function rcloneArgs(target, op, options = {}) {
  const t = validateDestination(Object.fromEntries(Object.entries(target).filter(([key]) => key !== 'id')));
  const config =
    t.type === 's3'
      ? {
          TYPE: 's3',
          PROVIDER: 'Other',
          ACCESS_KEY_ID: t.accessKey,
          SECRET_ACCESS_KEY: t.secret,
          ENDPOINT: t.endpoint,
          REGION: t.region
        }
      : {
          TYPE: 'sftp',
          HOST: t.host,
          PORT: String(t.port),
          USER: t.user,
          PASS: t.password ? obscure(t.password) : '',
          KEY_PEM: t.privateKey
        };
  const env = {};
  const args = ['run', '--rm'];
  for (const [key, value] of Object.entries(config)) {
    if (!value) continue;
    const name = 'RCLONE_CONFIG_OFFSITE_' + key;
    env[name] = value;
    args.push('-e', name);
  }
  const remote =
    t.type === 's3'
      ? `offsite:${t.bucket}/${t.prefix.replace(/^\/+|\/+$/g, '')}`
      : `offsite:${t.path.replace(/\/+$/g, '')}`;
  const remoteFile = name => remote.replace(/\/$/, '') + '/' + name;
  if (['upload', 'download', 'delete'].includes(op) && !validName(options.name)) throw Error('Fayl nomi noto‘g‘ri');
  if (['upload', 'download', 'test-write', 'test-read'].includes(op)) {
    if (typeof options.dir !== 'string' || !path.isAbsolute(options.dir) || options.dir.includes(','))
      throw Error('Katalog noto‘g‘ri');
    args.push(
      '--mount',
      `type=bind,src=${options.dir},dst=/data${op === 'upload' || op === 'test-write' ? ',readonly' : ''}`
    );
  }
  args.push(IMAGE);
  if (op === 'list') args.push('lsjson', remote, '--files-only');
  else if (op === 'upload') args.push('copyto', '/data/' + options.name, remoteFile(options.name));
  else if (op === 'download') args.push('copyto', remoteFile(options.name), '/data/' + options.name);
  else if (op === 'delete') args.push('deletefile', remoteFile(options.name));
  else if (['test-write', 'test-read', 'test-delete'].includes(op)) {
    if (!/^\.dd-test-[a-f0-9]{32}$/.test(options.name)) throw Error('Sinov nomi noto‘g‘ri');
    if (op === 'test-write') args.push('copyto', '/data/' + options.name, remoteFile(options.name));
    if (op === 'test-read') args.push('copyto', remoteFile(options.name), '/data/' + options.name);
    if (op === 'test-delete') args.push('deletefile', remoteFile(options.name));
  } else throw Error('Amal noto‘g‘ri');
  return { args, env };
}

// Last meaningful rclone error line, with any secret values removed.
function rcloneError(stderr, env = {}) {
  let line =
    String(stderr || '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean)
      .filter(x => /ERROR|Failed|error/i.test(x))
      .pop() || '';
  for (const [key, value] of Object.entries(env)) {
    if (/(_PASS|_KEY_PEM|_SECRET_ACCESS_KEY|_ACCESS_KEY_ID)$/.test(key) && value && value.length >= 4)
      line = line.split(value).join('[yashirin]');
  }
  line = line.replace(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d\s+/, '').slice(0, 300);
  return line ? 'Tashqi saqlash xatosi: ' + line : 'Tashqi saqlash buyrug‘i bajarilmadi';
}

function createOffsite({
  dir,
  backupDir = path.resolve(process.env.BACKUP_DIR || path.join(dir, 'backups')),
  auth,
  alerts,
  execFileFn = execFile
}) {
  const root = path.join(dir, 'offsite');
  const targetsFile = path.join(root, 'targets.json');
  const queueFile = path.join(root, 'queue.json');
  const historyFile = path.join(root, 'history.jsonl');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  function read(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return fallback;
      throw e;
    }
  }
  function write(file, data) {
    const tmp = file + '.' + crypto.randomBytes(8).toString('hex');
    try {
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600, flag: 'wx' });
      fs.renameSync(tmp, file);
    } finally {
      try {
        fs.unlinkSync(tmp);
      } catch {}
    }
  }
  let targets = read(targetsFile, []);
  let queue = read(queueFile, []);
  function saveQueue() {
    // Keep active jobs and only the 50 most recent finished ones.
    const finished = queue.filter(j => j.status === 'done' || j.status === 'error');
    const drop = new Set(finished.slice(0, Math.max(0, finished.length - 50)));
    queue = queue.filter(j => !drop.has(j));
    write(queueFile, queue);
  }
  const audit = (req, action, extra = {}) => auth?.audit(req, 'offsite.' + action, extra);
  function history(record) {
    fs.appendFileSync(historyFile, JSON.stringify(record) + '\n', { mode: 0o600 });
  }
  function lastHistory() {
    try {
      return fs
        .readFileSync(historyFile, 'utf8')
        .split('\n')
        .filter(Boolean)
        .slice(-50)
        .reverse()
        .map(line => JSON.parse(line));
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
  }
  function failed(job, message) {
    job.status = 'error';
    job.error = message;
    job.finished = new Date().toISOString();
    if (job.operation === 'upload')
      history({
        time: job.finished,
        target: job.target,
        file: job.file,
        size: job.size || 0,
        duration: job.started ? Date.now() - Date.parse(job.started) : 0,
        ok: false,
        error: message
      });
    audit(null, 'failed', { id: job.id, target: job.target, operation: job.operation, error: message });
    alerts?.raise(
      'critical',
      'Tashqi backup xatosi',
      `Manzil: ${job.target}; fayl: ${job.file || '—'}; ${message}`,
      'offsite_failed'
    );
  }
  for (const job of queue) {
    if (job.status === 'running') failed(job, 'Xizmat qayta ishga tushdi');
  }
  saveQueue();
  function getTarget(id) {
    const target = targets.find(t => t.id === id);
    if (!target) throw Error('Manzil topilmadi');
    return target;
  }
  function run(target, op, options) {
    const { args, env } = rcloneArgs(target, op, options);
    audit(null, 'command', { target: target.id, operation: op });
    return new Promise((resolve, reject) => {
      execFileFn(
        'docker',
        args,
        { env: { ...process.env, ...env }, timeout: 3600000, maxBuffer: 10 * 1024 * 1024 },
        (err, stdout, stderr) => {
          if (err) return reject(Object.assign(Error(rcloneError(stderr, env)), { rclone: true }));
          resolve(stdout || '');
        }
      );
    });
  }
  async function localStat(name) {
    if (!validName(name)) throw Error('Fayl nomi noto‘g‘ri');
    const stat = await fs.promises.lstat(path.join(backupDir, name));
    if (!stat.isFile()) throw Error('Backup fayli topilmadi');
    return stat;
  }
  async function list(target) {
    const value = JSON.parse(await run(target, 'list'));
    if (!Array.isArray(value)) throw Error('Tashqi fayllar javobi noto‘g‘ri');
    return value
      .filter(item => item && validName(item.Name) && !item.IsDir)
      .map(item => ({ name: item.Name, size: item.Size, modified: item.ModTime }));
  }
  async function upload(target, file) {
    await localStat(file);
    await run(target, 'upload', { dir: backupDir, name: file });
  }
  async function download(target, name) {
    if (!validName(name)) throw Error('Fayl nomi noto‘g‘ri');
    if (!(await list(target)).some(file => file.name === name)) throw Error('Tashqi fayl topilmadi');
    const tmp = await fs.promises.mkdtemp(path.join(root, 'download-'));
    try {
      await fs.promises.chmod(tmp, 0o777);
      await run(target, 'download', { dir: tmp, name });
      const source = path.join(tmp, name);
      const stat = await fs.promises.lstat(source);
      if (!stat.isFile()) throw Error('Yuklangan fayl noto‘g‘ri');
      await fs.promises.chmod(source, 0o600);
      await fs.promises.link(source, path.join(backupDir, name));
    } finally {
      await fs.promises.rm(tmp, { recursive: true, force: true });
    }
  }
  async function prune(target, keepLast) {
    if (!Number.isInteger(keepLast) || keepLast < 1 || keepLast > 100) throw Error('Saqlash soni noto‘g‘ri');
    const files = await list(target);
    files.sort(
      (a, b) => String(b.modified || '').localeCompare(String(a.modified || '')) || b.name.localeCompare(a.name)
    );
    for (const file of files.slice(keepLast)) await run(target, 'delete', { name: file.name });
    return files.slice(keepLast).map(file => file.name);
  }
  async function testTarget(target) {
    const tmp = await fs.promises.mkdtemp(path.join(root, 'test-'));
    const name = '.dd-test-' + crypto.randomBytes(16).toString('hex');
    const content = crypto.randomBytes(32);
    let wrote = false;
    try {
      await fs.promises.chmod(tmp, 0o777);
      await fs.promises.writeFile(path.join(tmp, name), content, { mode: 0o644 });
      await run(target, 'test-write', { dir: tmp, name });
      wrote = true;
      await fs.promises.unlink(path.join(tmp, name));
      await run(target, 'test-read', { dir: tmp, name });
      if (!(await fs.promises.readFile(path.join(tmp, name))).equals(content)) throw Error('Sinov fayli mos emas');
    } finally {
      try {
        if (wrote) await run(target, 'test-delete', { name });
      } finally {
        await fs.promises.rm(tmp, { recursive: true, force: true });
      }
    }
  }
  let worker = null;
  function start() {
    if (worker) return worker;
    worker = (async () => {
      while (true) {
        const job = queue.find(j => j.status === 'waiting');
        if (!job) break;
        job.status = 'running';
        job.started = new Date().toISOString();
        saveQueue();
        try {
          const target = getTarget(job.target);
          if (job.operation === 'upload') {
            job.size = (await localStat(job.file)).size;
            await upload(target, job.file);
            if (job.prune) await prune(target, target.keepLast);
          } else if (job.operation === 'download') await download(target, job.file);
          else if (job.operation === 'test') await testTarget(target);
          else throw Error('Navbat amali noto‘g‘ri');
          job.status = 'done';
          job.finished = new Date().toISOString();
          if (job.operation === 'upload')
            history({
              time: job.finished,
              target: job.target,
              file: job.file,
              size: job.size,
              duration: Date.now() - Date.parse(job.started),
              ok: true
            });
          audit(null, 'done', { id: job.id, target: job.target, operation: job.operation });
        } catch (e) {
          failed(
            job,
            e.code === 'ENOENT'
              ? 'Fayl topilmadi'
              : e.code === 'EEXIST'
                ? 'Fayl allaqachon mavjud'
                : e.rclone || /^(Manzil|Fayl|Sinov|Tashqi)/.test(e.message)
                  ? e.message
                  : 'Tashqi backup amali bajarilmadi'
          );
        }
        saveQueue();
      }
    })().finally(() => {
      worker = null;
      if (queue.some(j => j.status === 'waiting')) start();
    });
    return worker;
  }
  function enqueue(operation, target, file, options = {}) {
    getTarget(target);
    if (!['upload', 'download', 'test'].includes(operation) || (operation !== 'test' && !validName(file)))
      throw Error('Navbat ma’lumotlari noto‘g‘ri');
    const job = {
      id: crypto.randomUUID(),
      operation,
      target,
      file: file || null,
      prune: Boolean(options.prune),
      status: 'waiting',
      created: new Date().toISOString(),
      started: null,
      finished: null,
      error: null
    };
    queue.push(job);
    saveQueue();
    audit(options.req || null, 'enqueue', { id: job.id, operation, target, file: job.file });
    start();
    return job;
  }
  async function drain() {
    while (worker) await worker;
  }
  async function body(req) {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 65536) throw Error('So‘rov juda katta');
    }
    return JSON.parse(raw || '{}');
  }
  async function handle(req, res, url, json) {
    if (!/^\/api\/offsite(?:\/|$)/.test(url.pathname)) return false;
    try {
      const p = url.pathname;
      const match = p.match(/^\/api\/offsite\/targets\/([a-f0-9-]{36})(?:\/(test|files))?$/);
      if (p === '/api/offsite/targets' && req.method === 'GET') {
        audit(req, 'targets.list');
        json(res, 200, { targets: targets.map(visibleDestination) });
      } else if (p === '/api/offsite/status' && req.method === 'GET') {
        audit(req, 'status');
        json(res, 200, { queue, history: lastHistory() });
      } else if (p === '/api/offsite/targets' && req.method === 'POST') {
        if (!auth.requireSudo(req, res, json)) return true;
        const target = { id: crypto.randomUUID(), ...validateDestination(await body(req)) };
        targets.push(target);
        write(targetsFile, targets);
        audit(req, 'target.create', { id: target.id });
        json(res, 200, { target: visibleDestination(target) });
      } else if (match && !match[2] && ['PUT', 'DELETE'].includes(req.method)) {
        if (!auth.requireSudo(req, res, json)) return true;
        const target = getTarget(match[1]);
        if (req.method === 'PUT') Object.assign(target, validateDestination(await body(req), target));
        else targets = targets.filter(t => t.id !== target.id);
        write(targetsFile, targets);
        audit(req, 'target.' + (req.method === 'PUT' ? 'update' : 'delete'), { id: target.id });
        json(res, 200, req.method === 'PUT' ? { target: visibleDestination(target) } : { ok: true });
      } else if (match && match[2] === 'test' && req.method === 'POST') {
        json(res, 200, { job: enqueue('test', match[1], null, { req }) });
      } else if (match && match[2] === 'files' && req.method === 'GET') {
        audit(req, 'files', { target: match[1] });
        json(res, 200, { files: await list(getTarget(match[1])) });
      } else if (['/api/offsite/upload', '/api/offsite/download'].includes(p) && req.method === 'POST') {
        const input = await body(req);
        const operation = p.endsWith('upload') ? 'upload' : 'download';
        if (
          !input ||
          typeof input !== 'object' ||
          Array.isArray(input) ||
          Object.keys(input).some(k => !['target', operation === 'upload' ? 'file' : 'name'].includes(k))
        )
          throw Error('So‘rov noto‘g‘ri');
        const name = operation === 'upload' ? input.file : input.name;
        if (operation === 'upload') await localStat(name);
        json(res, 200, { job: enqueue(operation, input.target, name, { req }) });
      } else {
        json(res, 404, { error: 'Topilmadi' });
      }
    } catch (e) {
      json(res, 400, {
        error: e instanceof SyntaxError ? 'JSON noto‘g‘ri' : e.code === 'ENOENT' ? 'Fayl topilmadi' : e.message
      });
    }
    return true;
  }
  start();
  return {
    handle,
    enqueue,
    drain,
    testTarget,
    upload,
    list,
    download,
    prune,
    getTarget,
    status: () => ({ queue, history: lastHistory() })
  };
}

module.exports = { validateDestination, visibleDestination, obscure, rcloneArgs, validName, createOffsite };
