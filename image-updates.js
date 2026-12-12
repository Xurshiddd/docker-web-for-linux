'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const accept = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.docker.distribution.manifest.v2+json'
].join(', ');

function parseImage(image) {
  if (typeof image === 'string' && image.includes('@'))
    throw Object.assign(Error('Image digest bilan qotirilgan'), { uncheckable: true });
  if (
    typeof image !== 'string' ||
    image.length > 255 ||
    image.includes('@') ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(image)
  )
    throw Error('Image nomini tekshirib bo‘lmaydi');
  const parts = image.split('/');
  let registry = 'registry-1.docker.io';
  if (parts.length > 1 && (parts[0].includes('.') || parts[0].includes(':') || parts[0] === 'localhost'))
    registry = parts.shift();
  if (registry === 'docker.io' || registry === 'index.docker.io') registry = 'registry-1.docker.io';
  let last = parts.pop();
  const index = last.lastIndexOf(':');
  const tag = index < 0 ? 'latest' : last.slice(index + 1);
  last = index < 0 ? last : last.slice(0, index);
  parts.push(last);
  if (registry === 'registry-1.docker.io' && parts.length === 1) parts.unshift('library');
  if (
    !/^[a-z0-9][a-z0-9.-]*(?::[0-9]{1,5})?$/.test(registry) ||
    !parts.every(p => /^[a-z0-9]+(?:[._-]+[a-z0-9]+)*$/.test(p)) ||
    !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/.test(tag)
  )
    throw Error('Image nomi noto‘g‘ri');
  return { registry, repository: parts.join('/'), tag };
}

function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
      return reject(Error('Registry HTTPS manzili noto‘g‘ri'));
    const req = https.request(parsed, options, res => {
      let body = '';
      res.on('data', chunk => {
        body += chunk;
        if (body.length > 1048576) req.destroy(Error('Registry javobi juda katta'));
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.setTimeout(15000, () => req.destroy(Error('Registry javobi vaqti tugadi')));
    req.on('error', reject);
    req.end();
  });
}

async function remoteDigest(image, fetch = request) {
  const ref = parseImage(image);
  const url = `https://${ref.registry}/v2/${ref.repository}/manifests/${encodeURIComponent(ref.tag)}`;
  let result = await fetch(url, { method: 'HEAD', headers: { Accept: accept } });
  if (result.status === 401) {
    const challenge = result.headers['www-authenticate'] || '';
    if (!/^Bearer\s/i.test(challenge)) throw Error('Registry Bearer autentifikatsiyasini taklif qilmadi');
    const fields = {};
    for (const match of challenge.matchAll(/([a-z]+)="([^"\r\n]*)"/gi)) fields[match[1].toLowerCase()] = match[2];
    if (!fields.realm) throw Error('Registry token manzili topilmadi');
    const tokenUrl = new URL(fields.realm);
    if (tokenUrl.protocol !== 'https:' || tokenUrl.username || tokenUrl.password)
      throw Error('Registry token manzili noto‘g‘ri');
    if (fields.service) tokenUrl.searchParams.set('service', fields.service);
    tokenUrl.searchParams.set('scope', `repository:${ref.repository}:pull`);
    const response = await fetch(tokenUrl.toString(), { method: 'GET' });
    if (response.status !== 200) throw Error(`Registry token xatosi: HTTP ${response.status}`);
    let token;
    try {
      const body = JSON.parse(response.body);
      token = body.token || body.access_token;
    } catch {}
    if (typeof token !== 'string' || !token || /[\r\n]/.test(token)) throw Error('Registry tokeni noto‘g‘ri');
    result = await fetch(url, { method: 'HEAD', headers: { Accept: accept, Authorization: `Bearer ${token}` } });
  }
  if ([401, 403, 404].includes(result.status))
    throw Object.assign(Error('Registrda topilmadi yoki yopiq (lokal build bo‘lishi mumkin)'), { uncheckable: true });
  if (result.status !== 200) throw Error(`Registry xatosi: HTTP ${result.status}`);
  const digest = result.headers['docker-content-digest'];
  if (typeof digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(digest)) throw Error('Registry digest qaytarmadi');
  return digest;
}

function composeArgs(labels) {
  const dir = labels['com.docker.compose.project.working_dir'];
  const files = labels['com.docker.compose.project.config_files'];
  const service = labels['com.docker.compose.service'];
  const project = labels['com.docker.compose.project'];
  if (!dir || !files || !service || !project) return null;
  const validPath = p =>
    typeof p === 'string' && p.startsWith('/') && /^[a-zA-Z0-9_./ -]+$/.test(p) && !p.split('/').includes('..');
  const rawFiles = files.split(',');
  if (rawFiles.some(f => !f || f.split('/').includes('..'))) throw Error('Compose label ma’lumotlari noto‘g‘ri');
  const list = rawFiles.map(f => (f.startsWith('/') ? f : path.posix.join(dir, f)));
  if (
    !validPath(dir) ||
    list.length > 20 ||
    list.some(f => !validPath(f)) ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(service) ||
    !/^[a-z0-9][a-z0-9_-]{0,127}$/.test(project)
  )
    throw Error('Compose label ma’lumotlari noto‘g‘ri');
  return ['docker', 'compose', '--project-name', project, '--project-directory', dir, ...list.flatMap(f => ['-f', f])];
}

function createImageUpdates({
  dir,
  docker,
  hostExec,
  alerts,
  intervalMs = Number(process.env.IMAGE_UPDATE_INTERVAL_MS) || 21600000,
  fetch = request
}) {
  const file = path.join(dir, 'image-updates.json');
  let cache = { checkedAt: null, items: [], notified: {} };
  try {
    cache = { ...cache, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {}
  intervalMs = Number.isFinite(intervalMs) ? Math.max(60000, intervalMs) : 21600000;
  let running;
  let timer;
  const jobs = new Map();
  const save = () => {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file + '.' + crypto.randomBytes(8).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(cache), { mode: 0o600 });
    fs.renameSync(tmp, file);
  };
  async function check() {
    if (running) return running;
    running = (async () => {
      const ids = (await docker(['ps', '-q', '--no-trunc'])).trim().split('\n').filter(Boolean);
      const containers = ids.length ? JSON.parse(await docker(['inspect', ...ids])) : [];
      const results = [];
      const memo = new Map();
      for (const c of containers) {
        const image = c.Config?.Image || '';
        const item = {
          id: c.Id,
          name: (c.Name || '').replace(/^\//, ''),
          image,
          compose: false,
          status: 'uncheckable'
        };
        try {
          const labels = c.Config?.Labels || {};
          item.compose = !!composeArgs(labels);
          const ref = parseImage(image);
          let inspect;
          try {
            inspect = JSON.parse(await docker(['image', 'inspect', c.Image]))[0];
          } catch (e) {
            if (/No such image/i.test(e.message))
              throw Object.assign(
                Error(
                  'Konteyner eski image’da ishlayapti (image qayta build qilingan yoki o‘chirilgan) — qayta yaratish kerak'
                ),
                { uncheckable: true, stale: true }
              );
            throw e;
          }
          const matching = (inspect.RepoDigests || [])
            .filter(d => {
              try {
                const name = d.split('@')[0];
                const parsed = parseImage(name);
                return parsed.registry === ref.registry && parsed.repository === ref.repository;
              } catch {
                return false;
              }
            })
            .map(d => d.split('@')[1])
            .filter(d => /^sha256:[a-f0-9]{64}$/.test(d));
          if (!matching.length) throw Error('Lokal RepoDigest mavjud emas');
          if (!memo.has(image)) memo.set(image, remoteDigest(image, fetch));
          const digest = await memo.get(image);
          item.status = matching.includes(digest) ? 'current' : 'update';
          item.remoteDigest = digest;
          if (item.status === 'update' && cache.notified[image] !== digest) {
            if (alerts.raise('info', 'Image yangilanishi mavjud', image, 'image_update'))
              cache.notified[image] = digest;
          }
        } catch (e) {
          item.reason = e.message;
          if (e.stale) item.stale = true;
          if (!e.uncheckable && !/RepoDigest|Image nom/.test(e.message)) item.status = 'error';
        }
        results.push(item);
      }
      for (const image of Object.keys(cache.notified)) {
        const related = results.filter(item => item.image === image);
        if (related.length && related.every(item => item.status === 'current')) delete cache.notified[image];
      }
      cache.items = results;
      cache.checkedAt = new Date().toISOString();
      save();
      return snapshot();
    })().finally(() => {
      running = null;
    });
    return running;
  }
  function snapshot() {
    return { checkedAt: cache.checkedAt, items: cache.items, checking: !!running };
  }
  async function startJob(id, req, auth) {
    if (!/^[a-f0-9]{12,64}$/.test(id)) throw Error('Konteyner ID noto‘g‘ri');
    const c = JSON.parse(await docker(['inspect', id]))[0];
    if (!c || !c.State?.Running) throw Error('Ishlayotgan konteyner topilmadi');
    const args = composeArgs(c.Config?.Labels || {});
    const image = c.Config?.Image;
    parseImage(image);
    const service = c.Config?.Labels?.['com.docker.compose.service'];
    const job = { id: crypto.randomBytes(12).toString('hex'), status: 'running', output: '' };
    jobs.set(job.id, job);
    if (jobs.size > 100) jobs.delete(jobs.keys().next().value);
    auth.audit(req, args ? 'image_update.compose' : 'image_update.pull', { container: id, image });
    const append = text => {
      job.output = (job.output + text).slice(-100000);
    };
    Promise.resolve()
      .then(async () => {
        const commands = args
          ? [
              [...args, 'pull', service],
              [...args, 'up', '-d', service]
            ]
          : [['docker', 'pull', image]];
        for (const command of commands) {
          append(command.join(' ') + '\n');
          await hostExec(command, { timeout: 1200000, onOutput: append });
        }
        job.status = 'done';
      })
      .catch(e => {
        append('\n' + e.message);
        job.status = 'error';
      });
    return job;
  }
  async function handle(req, res, url, json, auth) {
    if (!url.pathname.startsWith('/api/image-updates')) return false;
    try {
      if (req.method === 'GET' && url.pathname === '/api/image-updates') json(res, 200, snapshot());
      else if (req.method === 'POST' && url.pathname === '/api/image-updates/check') {
        auth.audit(req, 'image_update.check', {});
        json(res, 200, await check());
      } else if (req.method === 'POST' && /^\/api\/image-updates\/containers\/[a-f0-9]{12,64}$/.test(url.pathname)) {
        if (!auth.requireSudo(req, res, json)) return true;
        json(res, 200, await startJob(url.pathname.split('/').pop(), req, auth));
      } else if (req.method === 'GET' && /^\/api\/image-updates\/jobs\/[a-f0-9]{24}$/.test(url.pathname)) {
        const job = jobs.get(url.pathname.split('/').pop());
        json(res, job ? 200 : 404, job || { error: 'Jarayon topilmadi' });
      } else json(res, 404, { error: 'Topilmadi' });
    } catch (e) {
      json(res, 400, { error: e.message });
    }
    return true;
  }
  function start() {
    const elapsed = Date.now() - Date.parse(cache.checkedAt);
    const delay = Number.isFinite(elapsed) ? Math.max(0, intervalMs - elapsed) : 0;
    const schedule = () => {
      check().catch(console.error);
      timer = setInterval(() => check().catch(console.error), intervalMs);
      timer.unref();
    };
    timer = setTimeout(schedule, delay);
    timer.unref();
  }
  return {
    check,
    snapshot,
    startJob,
    handle,
    start,
    stop: () => {
      clearTimeout(timer);
      clearInterval(timer);
    },
    drain: async () => {
      if (running) await running;
    }
  };
}

module.exports = { parseImage, remoteDigest, composeArgs, createImageUpdates };
