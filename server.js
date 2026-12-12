const http = require('http');
const ipfilter = require('./ipfilter'),
  securityHeaders = require('./security-headers');
const blockedAudit = new Map();
function allowRequest(req) {
  if (ipfilter.allowed(req)) return true;
  const ip = ipfilter.clientIp(req),
    now = Date.now(),
    last = blockedAudit.get(ip);
  if (last === undefined || now - last >= 60000) {
    for (const [key, time] of blockedAudit) if (now - time >= 60000) blockedAudit.delete(key);
    blockedAudit.set(ip, now);
    auth.audit(req, 'ip.blocked');
  }
  return false;
}
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const pty = require('node-pty');
const { WebSocketServer } = require('ws');
const { createMonitor } = require('./monitoring');
const v2 = require('./v2'),
  auth = require('./auth'),
  backups = require('./backups');
require('./users').load();
const permissions = require('./permissions');
const tokens = require('./tokens');
const version = require('./package.json').version;
const containerResources = require('./container-resources');
const pending = new Set();
function track(p) {
  pending.add(p);
  p.finally(() => pending.delete(p)).catch(() => {});
  return p;
}
let shuttingDown = false;
const host = process.env.HOST || '127.0.0.1',
  port = Number(process.env.PORT || 3003);
const allowedOrigins = new Set([
  ...(process.env.PUBLIC_ORIGIN || '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean),
  `http://127.0.0.1:${port}`,
  `http://localhost:${port}`
]);
function docker(args) {
  return new Promise((resolve, reject) =>
    execFile('docker', args, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) =>
      err ? reject(new Error((stderr || err.message).trim())) : resolve(args[0] === 'logs' ? stdout + stderr : stdout)
    )
  );
}
function lines(s) {
  return s.trim()
    ? s
        .trim()
        .split('\n')
        .map(x => JSON.parse(x))
    : [];
}
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
const hostmetrics = require('./hostmetrics'),
  hostmanage = require('./hostmanage'),
  { hostExec, hostSpawnArgs } = require('./hostexec');
const security = require('./security').createSecurity();
const nginx = require('./nginx').createNginx();
const files = require('./files').createFiles();
const cron = require('./cron').createCron({ dir: auth.dataDir });
const hostSampler = hostmetrics.createSampler(auth.dataDir);
track(
  hostSampler
    .load()
    .then(() => (shuttingDown ? null : hostSampler.sample()))
    .catch(e => console.error('Host monitoring:', e.message))
);
const hostTimer = setInterval(
  () => track(hostSampler.sample().catch(e => console.error('Host monitoring:', e.message))),
  15000
);
const uptime = require('./uptime').createUptime(auth.dataDir);
const monitor = createMonitor(docker, lines);
const alerts = require('./alerts').createAlerts(auth.dataDir, {
  host: () => hostSampler.snapshot(),
  containers: async () => {
    const containers = lines(await docker(['ps', '-a', '--format', '{{json .}}'])).map(c => ({
      ...c,
      HealthStatus:
        c.HealthStatus ||
        (/\(unhealthy\)/i.test(c.Status || '') ? 'unhealthy' : /\(healthy\)/i.test(c.Status || '') ? 'healthy' : '')
    }));
    const want = containers.filter(c => c.State === 'running' || c.State === 'exited'),
      apply = info => {
        const c = want.find(x => info.Id && info.Id.startsWith(x.ID));
        if (!c) return;
        if (Number.isFinite(info.RestartCount)) c.RestartCount = info.RestartCount;
        c.InspectState = info.State;
      };
    const fmt = '{"Id":{{json .Id}},"RestartCount":{{json .RestartCount}},"State":{{json .State}}}';
    for (let i = 0; i < want.length; i += 100) {
      const ids = want.slice(i, i + 100).map(c => c.ID);
      try {
        lines(await docker(['inspect', '-f', fmt, ...ids])).forEach(apply);
      } catch {
        await Promise.all(
          ids.map(async id => {
            try {
              lines(await docker(['inspect', '-f', fmt, id])).forEach(apply);
            } catch {}
          })
        );
      }
    }
    return { containers, events: monitor.snapshot().events };
  },
  systemd: () => hostmanage.services(),
  ssh: () => security.ssh(10 / 1440),
  uptime: () => uptime.list(),
  updates: () => security.updates(),
  onBackupFinished: backups.onJobFinished
});
const certs = require('./certs').createCerts({ nginx, auth, alerts });
const imageUpdates = require('./image-updates').createImageUpdates({ dir: auth.dataDir, docker, hostExec, alerts });
const offsite = require('./offsite').createOffsite({ dir: auth.dataDir, auth, alerts });
const backupScheduler = require('./backup-schedule').createScheduler({
  dir: auth.dataDir,
  backups,
  auth,
  docker,
  lines,
  alerts,
  offsite
});
track(monitor.sample());
const monitorTimer = setInterval(() => track(monitor.sample()), 15000);
const server = http.createServer(async (req, res) => {
  securityHeaders.apply(req, res);
  const url = new URL(req.url, `http://${host}:${port}`);
  if (url.pathname !== '/api/health' && !allowRequest(req))
    return json(res, 403, { error: 'IP manzilga ruxsat berilmagan' });
  const isApi = url.pathname.startsWith('/api/'),
    origin = req.headers.origin;
  try {
    const bearer = /^Bearer(?:\s|$)/i.test(String(req.headers.authorization || ''));
    const tokenSession = bearer ? auth.getSession(req) : null;
    if (bearer && !tokenSession) return json(res, req.tokenBlocked ? 429 : 401, { error: 'Token noto‘g‘ri' });
    if (
      !tokenSession &&
      ((origin && !allowedOrigins.has(origin)) ||
        (isApi && !['GET', 'HEAD'].includes(req.method) && !allowedOrigins.has(origin)))
    )
      return json(res, 403, { error: 'Origin ruxsat etilmagan' });
    if (
      tokenSession &&
      (/^\/api\/auth(?:\/|$)/.test(url.pathname) || /^\/api\/(?:users|tokens|files)(?:\/|$)/.test(url.pathname))
    )
      return json(res, 403, { error: 'Token uchun ruxsat yo‘q' });
    if (tokenSession?.readOnly && !['GET', 'HEAD'].includes(req.method))
      return json(res, 403, { error: 'Token faqat o‘qish uchun' });
    if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true, version });
    if (url.pathname.startsWith('/api/auth/')) {
      if (!['GET', 'HEAD'].includes(req.method) && auth.getSession(req))
        auth.audit(req, 'api', { method: req.method, path: url.pathname });
      if (await auth.handle(req, res, url, json)) return;
      return json(res, 404, { error: 'Topilmadi' });
    }
    const publicPage =
      req.method === 'GET' && ['/login', '/login.js', '/style.css', '/login.css'].includes(url.pathname);
    if (!publicPage && !auth.getSession(req)) {
      if (isApi) return json(res, 401, { error: 'Avval tizimga kiring' });
      res.writeHead(302, { Location: '/login' });
      return res.end();
    }
    if (url.pathname.startsWith('/api/users') && (await auth.handleUsers(req, res, url, json))) return;
    if (isApi && !permissions.allowed(auth.getSession(req)?.role, req.method, url.pathname))
      return json(res, 403, { error: 'Bu amal uchun ruxsat yo‘q' });
    if (await tokens.handle(req, res, url, json, auth)) return;
    if (isApi && !['GET', 'HEAD'].includes(req.method))
      auth.audit(req, 'api', { method: req.method, path: url.pathname });
    if (isApi) {
      if (
        url.pathname === '/api/security/updates' &&
        url.searchParams.has('refresh') &&
        !tokenSession &&
        !allowedOrigins.has(origin) &&
        !(origin === undefined && req.headers['sec-fetch-site'] === 'same-origin')
      )
        return json(res, 403, { error: 'Origin ruxsat etilmagan' });
      if (await cron.handle(req, res, url, json, auth)) return;
      if (await files.handle(req, res, url, json, auth)) return;
      if (url.pathname.startsWith('/api/nginx')) {
        await nginx.handle(req, res, url, json, auth);
        return;
      }
      if (await certs.handle(req, res, url, json)) return;
      if (await imageUpdates.handle(req, res, url, json, auth)) return;
      if (await uptime.handle(req, res, url, json, auth)) return;
      if (await alerts.handle(req, res, url, json, auth)) return;
      if (await security.handle(req, res, url, json, auth)) return;
      if (await offsite.handle(req, res, url, json)) return;
      if (await backupScheduler.handle(req, res, url, json)) return;
      if (await backups.handle(req, res, url, json, docker, lines)) return;
      if (req.method === 'GET' && url.pathname === '/api/host/services')
        return json(res, 200, { services: await hostmanage.services() });
      if (req.method === 'GET' && url.pathname === '/api/host/timers')
        return json(res, 200, { timers: await hostmanage.timers() });
      if (req.method === 'GET' && url.pathname === '/api/host/journal') {
        try {
          return json(res, 200, await hostmanage.journal(Object.fromEntries(url.searchParams)));
        } catch (e) {
          if (e.status) return json(res, e.status, { error: e.message });
          throw e;
        }
      }
      const unitMatch = url.pathname.match(
        /^\/api\/host\/services\/([^/]+)(?:\/(start|stop|restart|reload|enable|disable))?$/
      );
      if (unitMatch) {
        const unit = decodeURIComponent(unitMatch[1]),
          action = unitMatch[2];
        if (!hostmanage.validUnit(unit)) return json(res, 400, { error: 'Xizmat nomi noto‘g‘ri' });
        if (req.method === 'GET' && !action) {
          const [show, logs] = await Promise.all([
            hostExec([
              'systemctl',
              'show',
              '-p',
              'Id,Description,LoadState,ActiveState,SubState,UnitFileState,MainPID,ExecMainStartTimestamp,MemoryCurrent,CPUUsageNSec,TasksCurrent,FragmentPath,Restart,NRestarts',
              '--',
              unit
            ]),
            hostmanage.journal({ unit, limit: '100' })
          ]);
          return json(res, 200, { service: hostmanage.parseShow(show.stdout), logs: logs.entries });
        }
        if (req.method === 'POST' && action) {
          if (!auth.requireSudo(req, res, json)) return;
          if (['stop', 'disable'].includes(action) && hostmanage.protectedUnit(unit))
            return json(res, 409, { error: 'Himoyalangan xizmatni to‘xtatish yoki o‘chirish mumkin emas' });
          auth.audit(req, 'service.' + action, { unit });
          await hostExec(['systemctl', action, '--', unit]);
          return json(res, 200, { ok: true });
        }
      }
      const signalMatch = url.pathname.match(/^\/api\/host\/processes\/(\d+)\/signal$/);
      if (req.method === 'POST' && signalMatch) {
        const pid = Number(signalMatch[1]);
        if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid)
          return json(res, 400, { error: 'Jarayon identifikatori noto‘g‘ri' });
        if (!auth.requireSudo(req, res, json)) return;
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) throw Error('So‘rov juda katta');
        }
        const { signal } = JSON.parse(body || '{}');
        if (!['TERM', 'KILL'].includes(signal)) return json(res, 400, { error: 'Signal noto‘g‘ri' });
        auth.audit(req, 'process.signal', { pid, signal });
        await hostExec(['kill', '-s', signal, String(pid)]);
        return json(res, 200, { ok: true });
      }

      if (req.method === 'GET' && url.pathname === '/api/host/summary') return json(res, 200, hostSampler.snapshot());
      if (req.method === 'GET' && url.pathname === '/api/host/history') {
        const range = url.searchParams.get('range') || '1h';
        if (!['1h', '24h', '7d'].includes(range)) return json(res, 400, { error: 'Tarix oralig‘i noto‘g‘ri' });
        return json(res, 200, { points: await hostSampler.history(range) });
      }
      if (req.method === 'GET' && url.pathname === '/api/host/processes') {
        const sort = url.searchParams.get('sort') || 'cpu',
          limit = url.searchParams.get('limit') || '60';
        if (!['cpu', 'mem'].includes(sort) || !/^([1-9]|[1-9][0-9]|100)$/.test(limit))
          return json(res, 400, { error: 'Jarayon filtri noto‘g‘ri' });
        auth.audit(req, 'host.processes', { sort, limit: Number(limit) });
        return json(res, 200, { processes: await hostmetrics.processes(sort, Number(limit)) });
      }
      if (req.method === 'GET' && url.pathname === '/api/host/ports') {
        auth.audit(req, 'host.ports', {});
        return json(res, 200, { ports: await hostmetrics.ports() });
      }
      if (req.method === 'GET' && url.pathname === '/api/audit')
        return json(res, 200, { entries: await auth.readAudit(300, url.searchParams.get('username') || '') });
      if (req.method === 'GET' && url.pathname === '/api/v2/contexts')
        return json(res, 200, {
          contexts: lines(await docker(['context', 'ls', '--format', '{{json .}}'])),
          selected: process.env.DOCKER_CONTEXT || 'default'
        });
      if (req.method === 'POST' && url.pathname === '/api/v2/contexts/select') {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 2048) throw Error('So‘rov juda katta');
        }
        const { name } = JSON.parse(body);
        if (typeof name !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(name))
          return json(res, 400, { error: 'Context nomi noto‘g‘ri' });
        const contexts = lines(await docker(['context', 'ls', '--format', '{{json .}}']));
        if (!contexts.some(c => c.Name === name)) return json(res, 404, { error: 'Context topilmadi' });
        await docker(['--context', name, 'info', '--format', '{{.ServerVersion}}']);
        process.env.DOCKER_CONTEXT = name;
        monitor.reset();
        monitor.sample();
        return json(res, 200, { selected: name });
      }
      if (url.pathname.startsWith('/api/v2/') && (await v2.handle(req, url, docker, lines, json, res))) return;
      if (req.method === 'GET' && url.pathname === '/api/status') {
        const [info, containers, images, volumes, unusedVolumes] = await Promise.all([
          docker(['info', '--format', '{{json .}}']),
          docker(['ps', '-a', '--format', '{{json .}}']),
          docker(['images', '--format', '{{json .}}']),
          docker(['volume', 'ls', '--format', '{{json .}}']),
          docker(['volume', 'ls', '-q', '--filter', 'dangling=true'])
        ]);
        const unused = new Set(unusedVolumes.trim().split('\n').filter(Boolean));
        return json(res, 200, {
          info: JSON.parse(info),
          containers: lines(containers),
          images: lines(images),
          volumes: lines(volumes).map(v => ({ ...v, Unused: unused.has(v.Name) }))
        });
      }
      if (req.method === 'GET' && url.pathname === '/api/monitoring') return json(res, 200, monitor.snapshot());
      if (req.method === 'GET' && url.pathname === '/api/storage') {
        const df = JSON.parse(await docker(['system', 'df', '-v', '--format', '{{json .}}']));
        return json(res, 200, {
          images: (df.Images || []).map(x => ({
            id: x.ID,
            repository: x.Repository,
            tag: x.Tag,
            unused: x.Containers === '0'
          })),
          volumes: (df.Volumes || []).map(x => ({ name: x.Name, size: x.Size }))
        });
      }
      if (req.method === 'POST' && url.pathname === '/api/storage/remove') {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 65536) throw Error('So‘rov juda katta');
        }
        const { type, items } = JSON.parse(body);
        if (
          !['images', 'volumes'].includes(type) ||
          !Array.isArray(items) ||
          !items.length ||
          items.length > 100 ||
          items.some(x => typeof x !== 'string' || !/^[-a-zA-Z0-9_.:]{1,255}$/.test(x))
        )
          return json(res, 400, { error: 'Noto‘g‘ri tanlov' });
        const df = JSON.parse(await docker(['system', 'df', '-v', '--format', '{{json .}}']));
        const available =
          type === 'images'
            ? new Set(
                (df.Images || []).filter(x => x.Containers === '0').map(x => x.ID.replace(/^sha256:/, '').slice(0, 12))
              )
            : new Set((await docker(['volume', 'ls', '-q', '--filter', 'dangling=true'])).trim().split('\n'));
        if (items.some(x => !available.has(x)))
          return json(res, 409, { error: 'Tanlovdagi resurs ishlatilmoqda yoki mavjud emas; ro‘yxatni yangilang' });
        const results = [];
        for (const id of [...new Set(items)]) {
          try {
            await docker(type === 'images' ? ['image', 'rm', id] : ['volume', 'rm', id]);
            results.push({ id, ok: true });
          } catch (e) {
            results.push({ id, ok: false, error: e.message });
          }
        }
        return json(res, 200, { results });
      }
      if (req.method === 'GET' && url.pathname === '/api/stats') {
        return json(res, 200, { stats: lines(await docker(['stats', '--no-stream', '--format', '{{json .}}'])) });
      }
      const inspectMatch = url.pathname.match(/^\/api\/containers\/([^/]+)\/inspect$/);
      if (req.method === 'GET' && inspectMatch) {
        const id = decodeURIComponent(inspectMatch[1]);
        if (!/^[a-f0-9]{12,64}$/.test(id)) return json(res, 400, { error: 'Noto‘g‘ri identifikator' });
        const c = JSON.parse(await docker(['inspect', id]))[0];
        return json(res, 200, {
          container: {
            Id: c.Id,
            Name: c.Name,
            Created: c.Created,
            State: c.State,
            Image: c.Config.Image,
            Ports: c.NetworkSettings.Ports,
            Networks: Object.keys(c.NetworkSettings.Networks || {}),
            Mounts: c.Mounts.map(m => ({
              Type: m.Type,
              Name: m.Name,
              Source: m.Source,
              Destination: m.Destination,
              Mode: m.Mode
            })),
            Resources: containerResources.inspectResources(c)
          }
        });
      }
      const resourcesMatch = url.pathname.match(/^\/api\/containers\/([a-f0-9]{12,64})\/resources$/);
      if (req.method === 'POST' && resourcesMatch) {
        if (!auth.requireSudo(req, res, json)) return;
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 4096) return json(res, 400, { error: 'So‘rov juda katta' });
        }
        let body;
        try {
          body = JSON.parse(raw);
        } catch {
          return json(res, 400, { error: 'JSON noto‘g‘ri' });
        }
        const id = resourcesMatch[1];
        const container = JSON.parse(await docker(['inspect', id]))[0];
        let args;
        try {
          args = containerResources.updateArgs(id, body, containerResources.inspectResources(container));
        } catch (error) {
          return json(res, 400, { error: error.message });
        }
        auth.audit(req, 'container.resources.update', { id, resources: body });
        await docker(args);
        return json(res, 200, { ok: true });
      }
      const projectLogs = url.pathname.match(/^\/api\/projects\/([^/]+)\/logs$/);
      if (req.method === 'GET' && projectLogs) {
        const project = decodeURIComponent(projectLogs[1]);
        if (!/^[a-z0-9][a-z0-9_-]{0,127}$/.test(project)) return json(res, 400, { error: 'Loyiha nomi noto‘g‘ri' });
        const containers = lines(
          await docker([
            'ps',
            '-a',
            '--filter',
            `label=com.docker.compose.project=${project}`,
            '--format',
            '{{json .}}'
          ])
        );
        if (!containers.length) return json(res, 404, { error: 'Loyiha topilmadi' });
        const logs = await Promise.all(
          containers.map(async c => ({
            name: c.Names,
            output: await docker(['logs', '--timestamps', '--tail', '100', c.ID]).catch(e => e.message)
          }))
        );
        const entries = [];
        for (const log of logs) {
          let lastTime = '';
          for (const line of log.output.split('\n')) {
            if (!line) continue;
            const match = line.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)\s?(.*)$/);
            if (match) lastTime = match[1];
            entries.push({ time: lastTime, name: log.name, text: match ? match[2] : line, index: entries.length });
          }
        }
        entries.sort((a, b) => a.time.localeCompare(b.time) || a.index - b.index);
        return json(res, 200, { logs, entries });
      }
      const projectMatch = url.pathname.match(/^\/api\/projects\/([^/]+)\/(start|stop|restart)$/);
      if (projectMatch && req.method === 'POST') {
        const project = decodeURIComponent(projectMatch[1]),
          action = projectMatch[2];
        if (!/^[a-z0-9][a-z0-9_-]{0,127}$/.test(project)) return json(res, 400, { error: 'Loyiha nomi noto‘g‘ri' });
        const all = lines(
          await docker([
            'ps',
            '-a',
            '--filter',
            `label=com.docker.compose.project=${project}`,
            '--format',
            '{{json .}}'
          ])
        );
        const targets = all
          .filter(c => (action === 'start' ? c.State !== 'running' : c.State === 'running'))
          .map(c => c.ID);
        if (!all.length) return json(res, 404, { error: 'Loyiha topilmadi' });
        if (!targets.length) return json(res, 200, { output: 'Mos konteynerlar yo‘q', count: 0 });
        const results = [];
        for (const id of targets) {
          try {
            await docker([action, id]);
            results.push({ id, ok: true });
          } catch (e) {
            results.push({ id, ok: false, error: e.message });
          }
        }
        return json(res, 200, { count: results.filter(x => x.ok).length, results });
      }
      const match = url.pathname.match(
        /^\/api\/(containers|images|volumes)\/([^/]+)\/(start|stop|restart|remove|logs)$/
      );
      if (match) {
        const [, type, raw, action] = match;
        const id = decodeURIComponent(raw);
        if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,255}$/.test(id))
          return json(res, 400, { error: 'Noto‘g‘ri identifikator' });
        if (type === 'containers' && action === 'logs' && req.method === 'GET')
          return json(res, 200, { output: await docker(['logs', '--timestamps', '--tail', '200', id]) });
        if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
        const commands = {
          containers: { start: ['start'], stop: ['stop'], restart: ['restart'], remove: ['rm'] },
          images: { remove: ['image', 'rm'] },
          volumes: { remove: ['volume', 'rm'] }
        };
        if (!commands[type]?.[action]) return json(res, 400, { error: 'Amal mavjud emas' });
        return json(res, 200, { output: await docker([...commands[type][action], id]) });
      }
      if (req.method === 'POST' && url.pathname === '/api/pull') {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) throw Error('So‘rov juda katta');
        }
        const { image } = JSON.parse(body);
        if (typeof image !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,255}$/.test(image))
          throw Error('Image nomi noto‘g‘ri');
        return json(res, 200, { output: await docker(['pull', image]) });
      }
      return json(res, 404, { error: 'Topilmadi' });
    }
    const assets = {
      '/vendor/xterm.js': ['@xterm/xterm/lib/xterm.js', 'text/javascript'],
      '/vendor/xterm.css': ['@xterm/xterm/css/xterm.css', 'text/css'],
      '/vendor/xterm-addon-fit.js': ['@xterm/addon-fit/lib/addon-fit.js', 'text/javascript']
    };
    if (req.method === 'GET' && assets[url.pathname]) {
      const [asset, type] = assets[url.pathname];
      return fs.readFile(path.join(__dirname, 'node_modules', asset), (err, data) => {
        if (err) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        res.end(data);
      });
    }
    // Pages map to their HTML; any other top-level public/*.js or *.css file is served by name.
    const pages = { '/': 'index.html', '/index.html': 'index.html', '/login': 'login.html' };
    const name = pages[url.pathname] || (/^\/[a-z0-9-]+\.(js|css)$/.test(url.pathname) ? url.pathname.slice(1) : null);
    if (req.method !== 'GET' || !name) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
    fs.readFile(path.join(__dirname, 'public', name), (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': types[name.split('.').pop()] + '; charset=utf-8' });
      res.end(data);
    });
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: e.message });
    else res.destroy();
  }
});
const sockets = new WebSocketServer({ noServer: true, maxPayload: 65536 });
server.on('upgrade', async (req, socket, head) => {
  const origin = req.headers.origin;
  if (!allowRequest(req)) {
    const h = securityHeaders.headers(req);
    socket.end(
      'HTTP/1.1 403 Forbidden\r\n' +
        Object.entries(h)
          .map(([k, v]) => k + ': ' + v + '\r\n')
          .join('') +
        'Connection: close\r\nContent-Length: 0\r\n\r\n'
    );
    return;
  }
  if (shuttingDown) {
    socket.destroy();
    return;
  }
  if (
    /^Bearer(?:\s|$)/i.test(String(req.headers.authorization || '')) ||
    !allowedOrigins.has(origin) ||
    !auth.getSession(req)
  ) {
    socket.destroy();
    return;
  }
  const url = new URL(req.url, `http://${host}:${port}`),
    match = url.pathname.match(/^\/api\/terminal\/([a-f0-9]{12,64})$/);
  const hostTerminal = url.pathname === '/api/host-terminal';
  if (!permissions.allowed(auth.getSession(req)?.role, 'WS', url.pathname)) {
    socket.destroy();
    return;
  }
  if (!match && !hostTerminal) {
    socket.destroy();
    return;
  }
  if (match)
    try {
      const state = await docker(['inspect', '--format', '{{.State.Running}}', match[1]]);
      if (state.trim() !== 'true') {
        socket.destroy();
        return;
      }
    } catch {
      socket.destroy();
      return;
    }
  if (shuttingDown) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(req, socket, head, ws => {
    if (hostTerminal && !auth.sudoActive(auth.getSession(req))) {
      ws.close(4403, 'sudo');
      return;
    }
    const started = Date.now();
    let idle;
    const resetIdle = () => {
      clearTimeout(idle);
      idle = setTimeout(() => ws.close(1000, 'idle'), 1800000);
    };
    const hostArgs = hostTerminal
        ? hostSpawnArgs(['/bin/sh', '-c', 'command -v bash >/dev/null && exec bash -l || exec sh -l'], { tty: true })
        : null,
      hostName = hostArgs ? hostArgs[hostArgs.indexOf('--name') + 1] : null,
      removeHost = () => {
        if (hostName && !removed) {
          removed = true;
          track(new Promise(resolve => execFile('docker', ['rm', '-f', hostName], { timeout: 8000 }, () => resolve())));
        }
      };
    let removed = false;
    let terminal;
    try {
      terminal = pty.spawn(
        'docker',
        hostTerminal
          ? hostArgs
          : [
              'exec',
              '-it',
              match[1],
              'sh',
              '-c',
              'if command -v bash >/dev/null 2>&1; then exec bash; else exec sh; fi'
            ],
        { name: 'xterm-256color', cols: 80, rows: 24, env: process.env }
      );
    } catch (e) {
      ws.close(1011, 'Terminal ishga tushmadi');
      return;
    }
    const cleanup = () => {
      clearTimeout(idle);
      try {
        terminal.kill();
      } catch {}
      removeHost();
    };
    ws.cleanupTerminal = cleanup;
    if (hostTerminal) {
      auth.audit(req, 'host_terminal.open');
      resetIdle();
    } else auth.audit(req, 'terminal.open', { container: match[1] });
    terminal.onData(data => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'data', data }));
    });
    terminal.onExit(({ exitCode }) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'exit', exitCode }));
        ws.close();
      }
    });
    ws.on('message', raw => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'input' && typeof msg.data === 'string' && msg.data.length <= 32768)
          (terminal.write(msg.data), hostTerminal && resetIdle());
        if (
          msg.type === 'resize' &&
          Number.isInteger(msg.cols) &&
          Number.isInteger(msg.rows) &&
          msg.cols >= 2 &&
          msg.cols <= 500 &&
          msg.rows >= 2 &&
          msg.rows <= 300
        )
          terminal.resize(msg.cols, msg.rows);
      } catch {}
    });
    ws.on('close', () => {
      if (hostTerminal) auth.audit(req, 'host_terminal.close', { duration: Date.now() - started });
      cleanup();
    });
    ws.on('error', () => {
      try {
        terminal.kill();
      } catch {}
      removeHost();
    });
  });
});
server.listen(port, host, () => {
  alerts.start();
  backupScheduler.start();
  imageUpdates.start();
  certs.start();
  console.log(`Docker Dashboard: http://${host}:${server.address().port}`);
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const hard = setTimeout(() => process.exit(1), 10000);
  hard.unref();
  clearInterval(hostTimer);
  clearInterval(monitorTimer);
  alerts.stop();
  imageUpdates.stop();
  uptime.close();
  backupScheduler.stop();
  certs.stop();
  const closed = new Promise(resolve => server.close(resolve));
  server.closeIdleConnections?.();
  for (const ws of sockets.clients) {
    ws.cleanupTerminal?.();
    ws.terminate();
  }
  await closed;
  await Promise.allSettled([
    alerts.drain(),
    imageUpdates.drain(),
    uptime.drain(),
    backups.drain(),
    offsite.drain(),
    certs.drain(),
    ...pending
  ]);
  await backupScheduler.drain();
  while (pending.size) await Promise.allSettled([...pending]);
  clearTimeout(hard);
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
