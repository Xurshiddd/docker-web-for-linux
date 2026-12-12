const fs = require('fs/promises'),
  path = require('path');
const { spawn } = require('child_process');
const root = path.resolve(process.env.PROJECTS_ROOT || path.join(__dirname, 'projects'));
const validName = x => typeof x === 'string' && /^[a-z0-9][a-z0-9_-]{0,62}$/.test(x);
async function readBody(req) {
  let s = '';
  for await (const chunk of req) {
    s += chunk;
    if (s.length > 262144) throw Error('So‘rov hajmi juda katta');
  }
  return JSON.parse(s);
}
async function handle(req, url, docker, lines, json, res) {
  if (url.pathname === '/api/v2/networks' && req.method === 'GET') {
    return (json(res, 200, { networks: lines(await docker(['network', 'ls', '--format', '{{json .}}'])) }), true);
  }
  if (url.pathname === '/api/v2/networks' && req.method === 'POST') {
    const b = await readBody(req);
    if (!validName(b.name) || !['bridge', 'internal'].includes(b.type)) throw Error('Tarmoq nomi yoki turi noto‘g‘ri');
    return (
      json(res, 200, {
        output: await docker(['network', 'create', ...(b.type === 'internal' ? ['--internal'] : []), b.name])
      }),
      true
    );
  }
  const volume = url.pathname.match(/^\/api\/v2\/volumes\/([a-zA-Z0-9_.-]+)\/(browse|backup|restore)$/);
  if (volume && volume[2] === 'restore' && req.method === 'POST') {
    const name = volume[1];
    await docker(['volume', 'inspect', name]);
    const args = [
      'run',
      '--rm',
      '-i',
      '--network',
      'none',
      '--read-only',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges',
      '--tmpfs',
      '/tmp:size=256m',
      '--mount',
      `type=volume,src=${name},dst=/data`,
      '--mount',
      `type=bind,src=${path.join(__dirname, 'volume-restore.py')},dst=/restore.py,readonly`,
      'python:3.12-alpine',
      'python3',
      '/restore.py'
    ];
    const result = await new Promise((resolve, reject) => {
      const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
      let output = '',
        errors = '',
        size = 0,
        tooLarge = false;
      child.stdout.on('data', x => (output += x.toString().slice(0, 4096)));
      child.stderr.on('data', x => (errors += x.toString().slice(0, 4096)));
      child.on('error', reject);
      child.on('close', code =>
        code === 0
          ? resolve(output)
          : reject(Error(tooLarge ? 'Arxiv 100 MB dan katta' : errors || 'Tiklash bajarilmadi'))
      );
      req.on('data', chunk => {
        size += chunk.length;
        if (size > 100 * 1024 * 1024) {
          tooLarge = true;
          child.kill();
          req.destroy();
        } else child.stdin.write(chunk);
      });
      req.on('end', () => child.stdin.end());
      req.on('error', () => child.kill());
      child.stdin.on('error', () => {});
    });
    return (json(res, 200, { output: result }), true);
  }
  if (volume && req.method === 'GET' && volume[2] !== 'restore') {
    const name = volume[1];
    const inspected = JSON.parse(await docker(['volume', 'inspect', name]));
    const common = [
      'run',
      '--rm',
      '--network',
      'none',
      '--read-only',
      '--cap-drop',
      'ALL',
      '--cap-add',
      'DAC_READ_SEARCH',
      '--security-opt',
      'no-new-privileges',
      '--mount',
      `type=volume,src=${name},dst=/data,readonly`,
      'alpine:3.21'
    ];
    if (volume[2] === 'browse') {
      const output = await docker([...common, 'find', '/data', '-maxdepth', '3', '-print']);
      return (
        json(res, 200, {
          entries: output.split('\n').filter(Boolean).slice(0, 1000),
          mountpoint: inspected[0]?.Mountpoint || null
        }),
        true
      );
    }
    const child = spawn('docker', [...common, 'tar', '-czf', '-', '-C', '/data', '.'], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let errors = '';
    child.stderr.on('data', chunk => {
      errors += chunk.toString().slice(0, 4096);
    });
    let started = false;
    child.stdout.once('data', chunk => {
      started = true;
      res.writeHead(200, {
        'Content-Type': 'application/gzip',
        'Content-Disposition': `attachment; filename=\"${name}.tar.gz\"`,
        'X-Content-Type-Options': 'nosniff'
      });
      res.write(chunk);
      child.stdout.pipe(res);
    });
    child.on('error', e => {
      if (!res.headersSent) json(res, 500, { error: e.message });
      else res.destroy(e);
    });
    child.on('close', code => {
      if (!started && !res.headersSent) json(res, 500, { error: errors || `Backup xatosi (${code})` });
      else if (code !== 0) res.destroy();
    });
    res.on('close', () => {
      if (child.exitCode === null) child.kill();
    });
    return true;
  }
  let net = url.pathname.match(/^\/api\/v2\/networks\/([a-zA-Z0-9_.-]+)\/(inspect|remove|connect|disconnect)$/);
  if (net) {
    let [, name, action] = net;
    if (action === 'inspect' && req.method === 'GET') {
      const n = JSON.parse(await docker(['network', 'inspect', name]))[0];
      return (
        json(res, 200, {
          network: {
            Name: n.Name,
            Driver: n.Driver,
            Scope: n.Scope,
            Internal: n.Internal,
            Containers: n.Containers,
            IPAM: n.IPAM
          }
        }),
        true
      );
    }
    if (req.method !== 'POST') return (json(res, 405, { error: 'Method not allowed' }), true);
    if (action === 'remove') return (json(res, 200, { output: await docker(['network', 'rm', name]) }), true);
    if (['connect', 'disconnect'].includes(action)) {
      const b = await readBody(req);
      if (!/^[a-f0-9]{12,64}$/.test(b.container || '')) throw Error('Konteyner ID noto‘g‘ri');
      return (json(res, 200, { output: await docker(['network', action, name, b.container]) }), true);
    }
  }
  if (url.pathname === '/api/v2/containers' && req.method === 'POST') {
    const b = await readBody(req);
    if (!validName(b.name) || typeof b.image !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,255}$/.test(b.image))
      throw Error('Konteyner nomi yoki image noto‘g‘ri');
    let args = ['run', '-d', '--name', b.name];
    for (const p of b.ports || []) {
      if (!/^\d{1,5}:\d{1,5}(\/(tcp|udp))?$/.test(p) || p.split(':').some(x => parseInt(x) < 1 || parseInt(x) > 65535))
        throw Error('Port formati: 8080:80');
      args.push('-p', p);
    }
    for (const v of b.volumes || []) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*:\/[a-zA-Z0-9_./-]+(?::ro)?$/.test(v) || v.includes('..'))
        throw Error('Volume formati: nom:/konteyner/yo‘li');
      args.push('-v', v);
    }
    for (const e of b.env || []) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*=[^\n\r]{0,4096}$/.test(e)) throw Error('Environment formati: NOM=qiymat');
      args.push('-e', e);
    }
    if (b.network) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(b.network)) throw Error('Tarmoq noto‘g‘ri');
      args.push('--network', b.network);
    }
    args.push(b.image);
    return (json(res, 200, { output: await docker(args) }), true);
  }
  let composeFile = url.pathname.match(/^\/api\/v2\/compose\/([a-z0-9_-]+)$/);
  if (composeFile) {
    const name = composeFile[1];
    if (!validName(name)) throw Error('Loyiha nomi noto‘g‘ri');
    const file = path.join(root, name, 'compose.yaml');
    if (req.method === 'GET') {
      try {
        return (json(res, 200, { yaml: await fs.readFile(file, 'utf8') }), true);
      } catch (e) {
        if (e.code === 'ENOENT') return (json(res, 404, { error: 'Bu loyiha panel orqali yaratilmagan' }), true);
        throw e;
      }
    }
    if (req.method === 'PUT') {
      const b = await readBody(req);
      if (typeof b.yaml !== 'string' || !b.yaml.trim() || b.yaml.length > 200000) throw Error('Compose YAML noto‘g‘ri');
      await fs.access(file);
      const temp = path.join(root, name, 'compose.candidate.yaml');
      await fs.writeFile(temp, b.yaml, { mode: 0o600 });
      try {
        await docker(['compose', '-p', name, '-f', temp, 'config', '--quiet']);
        await fs.rename(temp, file);
        return (json(res, 200, { output: await docker(['compose', '-p', name, '-f', file, 'up', '-d']) }), true);
      } catch (e) {
        await fs.rm(temp, { force: true });
        throw e;
      }
    }
  }
  if (url.pathname === '/api/v2/compose' && req.method === 'POST') {
    const b = await readBody(req);
    if (!validName(b.name) || typeof b.yaml !== 'string' || !b.yaml.trim() || b.yaml.length > 200000)
      throw Error('Loyiha nomi yoki Compose fayli noto‘g‘ri');
    await fs.mkdir(root, { recursive: true });
    const dir = path.join(root, b.name);
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, 'compose.yaml');
    try {
      await fs.access(file);
      return (json(res, 409, { error: 'Bunday loyiha fayli mavjud' }), true);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    await fs.writeFile(file, b.yaml, { flag: 'wx', mode: 0o600 });
    try {
      await docker(['compose', '-p', b.name, '-f', file, 'config', '--quiet']);
      const output = await docker(['compose', '-p', b.name, '-f', file, 'up', '-d']);
      return (json(res, 200, { output, file }), true);
    } catch (e) {
      throw Error(`Compose fayli ${file} manzilida saqlandi. ${e.message}`);
    }
  }
  return false;
}
module.exports = { handle, validName };
