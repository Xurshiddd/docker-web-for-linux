'use strict';

const path = require('path');
const { hostExec: defaultHostExec } = require('./hostexec');

const filePattern = /^[a-zA-Z0-9._-]+\.conf$/;
const hostScript = String.raw`
import os, sys, json, stat, tempfile
p = json.load(sys.stdin)
d = os.open(p['dir'], os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
def read(name):
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=d)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode): raise ValueError('Oddiy fayl emas')
        with os.fdopen(fd, 'rb') as f:
            fd = -1
            data = f.read(1048577)
        if len(data) > 1048576: raise ValueError('Fayl juda katta')
        return data
    finally:
        if fd >= 0: os.close(fd)
def write(name, data, preserve=False):
    previous = None
    if preserve:
        try: previous = os.stat(name, dir_fd=d, follow_symlinks=False)
        except FileNotFoundError: pass
        if previous and not stat.S_ISREG(previous.st_mode): raise ValueError('Oddiy fayl emas')
    temp = '.dashboard-' + os.urandom(16).hex()
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=d)
    try:
        if preserve:
            if previous: os.fchown(fd, previous.st_uid, previous.st_gid)
            os.fchmod(fd, stat.S_IMODE(previous.st_mode) if previous else 0o644)
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp, name, src_dir_fd=d, dst_dir_fd=d)
    finally:
        try: os.unlink(temp, dir_fd=d)
        except FileNotFoundError: pass
def prune_backups(keep=20):
    backups = [n for n in os.listdir(d) if n.startswith('.dashboard-backup-')]
    backups.sort(key=lambda n: os.stat(n, dir_fd=d, follow_symlinks=False).st_mtime)
    for n in backups[:-keep]:
        os.unlink(n, dir_fd=d)
op = p['op']
name = p.get('name')
if op == 'list':
    print(json.dumps(os.listdir(d)))
elif op == 'read':
    sys.stdout.buffer.write(read(name))
elif op == 'write':
    try:
        old = read(name)
        write('.dashboard-backup-' + os.urandom(16).hex(), old)
    except FileNotFoundError: pass
    write(name, p['content'].encode('utf-8'), True)
    prune_backups()
elif op == 'remove':
    old = read(name)
    write('.dashboard-backup-' + os.urandom(16).hex(), old)
    os.unlink(name, dir_fd=d)
elif op == 'rename':
    read(name)
    try: os.stat(p['target'], dir_fd=d, follow_symlinks=False)
    except FileNotFoundError: pass
    else: raise ValueError('Maqsad fayl allaqachon mavjud')
    os.rename(name, p['target'], src_dir_fd=d, dst_dir_fd=d)
`;

function validDomain(domain) {
  return (
    typeof domain === 'string' &&
    domain.length <= 253 &&
    domain.includes('.') &&
    domain.split('.').every(part => /^(?!-)[a-zA-Z0-9-]{1,63}(?<!-)$/.test(part))
  );
}

function generateVhost({
  domains,
  upstream,
  websocket = false,
  ssl = null,
  bodySize = '10m',
  webroot = '/var/www/certbot'
}) {
  if (!Array.isArray(domains) || !domains.length || domains.length > 50 || !domains.every(validDomain))
    throw Error('Domen noto‘g‘ri');
  if (typeof upstream !== 'string' || !/^http:\/\/[a-zA-Z0-9][a-zA-Z0-9.-]*:[0-9]{1,5}$/.test(upstream))
    throw Error('Maqsad manzili noto‘g‘ri');
  const port = Number(upstream.split(':').pop());
  if (port < 1 || port > 65535) throw Error('Maqsad porti noto‘g‘ri');
  if (!/^[1-9][0-9]{0,5}[kKmMgG]?$/.test(bodySize)) throw Error('Tana hajmi noto‘g‘ri');
  const safePath = value =>
    typeof value === 'string' &&
    /^\/(?:[a-zA-Z0-9._-]+\/)*[a-zA-Z0-9._-]+\/?$/.test(value) &&
    !value.split('/').includes('..');
  if (!safePath(webroot) || (ssl && (!safePath(ssl.cert) || !safePath(ssl.key)))) throw Error('Fayl yo‘li noto‘g‘ri');
  const names = domains.join(' ');
  const proxy = `    location / {\n        proxy_pass ${upstream};\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;\n${websocket ? '        proxy_http_version 1.1;\n        proxy_set_header Upgrade $http_upgrade;\n        proxy_set_header Connection "upgrade";\n' : ''}    }\n`;
  const block = tls =>
    `server {\n    listen ${tls ? '443 ssl' : '80'};\n    server_name ${names};\n    client_max_body_size ${bodySize};\n${tls ? `    ssl_certificate ${ssl.cert};\n    ssl_certificate_key ${ssl.key};\n` : ''}    location /.well-known/acme-challenge/ {\n        root ${webroot};\n    }\n${ssl && !tls ? '    location / {\n        return 301 https://$host$request_uri;\n    }\n' : proxy}}\n`;
  return block(false) + (ssl ? '\n' + block(true) : '');
}

function parseConfig(content) {
  const clean = content.replace(/#.*$/gm, '');
  const values = key =>
    [...clean.matchAll(new RegExp('(?:^|[;{}\\s])' + key + '\\s+([^;]+);', 'gm'))].flatMap(match =>
      match[1].trim().split(/\s+/)
    );
  return {
    serverNames: values('server_name'),
    listens: values('listen').filter(x => /^(?:\d+|\[[^\]]+\]:\d+|[^:]+:\d+)$/.test(x)),
    ssl: /(?:^|[;{}\s])(?:ssl_certificate|ssl)\s+/.test(clean) || /\blisten\s+[^;]*\bssl\b/.test(clean),
    proxies: values('proxy_pass')
  };
}

function createNginx({ env = process.env, hostExec = defaultHostExec } = {}) {
  const mode = env.NGINX_MODE || 'off';
  const dir = env.NGINX_CONF_DIR || '/etc/nginx/conf.d';
  const containerDir = env.NGINX_CONF_DIR_IN_CONTAINER || '/etc/nginx/conf.d';
  const container = env.NGINX_CONTAINER || 'nginx';
  const webroot = env.CERTBOT_WEBROOT || '/var/www/certbot';
  if (!['off', 'docker', 'host'].includes(mode)) throw Error('NGINX_MODE noto‘g‘ri');
  if (
    !path.posix.isAbsolute(dir) ||
    path.posix.normalize(dir) !== dir ||
    !path.posix.isAbsolute(containerDir) ||
    path.posix.normalize(containerDir) !== containerDir ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(container)
  )
    throw Error('Nginx sozlamasi noto‘g‘ri');
  let pending = Promise.resolve();
  function locked(fn) {
    const task = pending.then(fn, fn);
    pending = task.catch(() => {});
    return task;
  }
  function validate(name) {
    if (typeof name !== 'string' || !filePattern.test(name) || name.length > 200) throw Error('Fayl nomi noto‘g‘ri');
  }
  async function file(op, name, extra = {}) {
    const result = await hostExec(['python3', '-c', hostScript], {
      input: JSON.stringify({ dir, op, name, ...extra }),
      maxBuffer: 2 * 1024 * 1024
    });
    return result.stdout;
  }
  async function run(args) {
    const result = await hostExec(
      mode === 'docker' ? ['docker', 'exec', container, 'nginx', ...args] : ['nginx', ...args]
    );
    return [result.stdout, result.stderr].filter(Boolean).join('\n');
  }
  async function list() {
    const names = JSON.parse(await file('list'));
    const result = [];
    for (const entry of names.sort()) {
      const enabled = !entry.endsWith('.disabled');
      const name = enabled ? entry : entry.slice(0, -9);
      if (!filePattern.test(name)) continue;
      const content = await file('read', entry);
      result.push({ name, enabled, ...parseConfig(content) });
    }
    return result;
  }
  async function change(name, enabled, action, content, create = false) {
    validate(name);
    if (typeof enabled !== 'boolean') throw Error('Holat noto‘g‘ri');
    if (
      action === 'write' &&
      (typeof content !== 'string' || Buffer.byteLength(content) > 1048576 || content.includes('\0'))
    )
      throw Error('Fayl mazmuni noto‘g‘ri');
    return locked(async () => {
      const entries = JSON.parse(await file('list'));
      const current = name + (enabled ? '' : '.disabled');
      const target = name + (enabled ? '.disabled' : '');
      if (create && (entries.includes(name) || entries.includes(name + '.disabled')))
        throw Error('Fayl allaqachon mavjud');
      if (!create && !entries.includes(current)) throw Error('Fayl topilmadi');
      const old = create ? null : await file('read', current);
      try {
        if (action === 'write') await file('write', current, { content });
        else if (action === 'remove') await file('remove', current);
        else if (action === 'toggle') await file('rename', current, { target });
        else throw Error('Amal noto‘g‘ri');
        const output = await run(['-t']);
        await run(['-s', 'reload']);
        return output;
      } catch (error) {
        try {
          if (action === 'toggle') await file('rename', target, { target: current });
          else if (old === null) await file('remove', current);
          else await file('write', current, { content: old });
        } catch (rollback) {
          throw Error(error.message + ' | Tiklash xatosi: ' + rollback.message);
        }
        throw error;
      }
    });
  }
  async function handle(req, res, url, json, auth) {
    if (!url.pathname.startsWith('/api/nginx')) return false;
    if (req.method === 'GET' && url.pathname === '/api/nginx/status') return json(res, 200, { mode, containerDir });
    if (mode === 'off') return json(res, 404, { error: 'Nginx o‘chiq' });
    try {
      if (req.method === 'GET') auth.audit(req, 'nginx.read', { path: url.pathname });
      if (req.method === 'GET' && url.pathname === '/api/nginx') return json(res, 200, { files: await list() });
      if (req.method === 'GET' && url.pathname === '/api/nginx/test')
        return json(res, 200, { output: await locked(() => run(['-t'])) });
      if (req.method === 'GET' && url.pathname === '/api/nginx/file') {
        const name = url.searchParams.get('name');
        validate(name);
        const enabled = url.searchParams.get('enabled') !== 'false';
        return json(res, 200, { content: await file('read', name + (enabled ? '' : '.disabled')) });
      }
      if (req.method === 'POST' && url.pathname === '/api/nginx/change') {
        if (!auth.requireSudo(req, res, json)) return true;
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 1500000) throw Error('So‘rov juda katta');
        }
        const body = JSON.parse(raw);
        const action = body.action;
        let content = body.content;
        if (action === 'create') content = generateVhost({ ...body, ssl: null, webroot });
        auth.audit(req, 'nginx.' + (['create', 'write', 'toggle', 'remove'].includes(action) ? action : 'invalid'), {
          name: body.name
        });
        const output = await change(
          body.name,
          action === 'create' ? true : body.enabled,
          action === 'create' ? 'write' : action,
          content,
          action === 'create'
        );
        return json(res, 200, { ok: true, output });
      }
      return json(res, 404, { error: 'Topilmadi' });
    } catch (error) {
      return json(res, 400, { error: error.message });
    }
  }
  return {
    handle,
    list,
    change,
    read: (name, enabled = true) => {
      validate(name);
      return file('read', name + (enabled ? '' : '.disabled'));
    },
    reload: () => locked(() => run(['-s', 'reload'])),
    test: () => locked(() => run(['-t'])),
    mode
  };
}

module.exports = { createNginx, generateVhost, parseConfig, validDomain };
