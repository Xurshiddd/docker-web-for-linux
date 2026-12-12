'use strict';

const path = require('path');
const crypto = require('crypto');
const { hostExec: defaultHostExec } = require('./hostexec');
const { validDomain, parseConfig, generateVhost } = require('./nginx');

const namePattern = /^[a-zA-Z0-9.-]+$/;
const listScript = `import os,sys,json\np=sys.argv[1]\ntry: names=[n for n in os.listdir(p) if os.path.isdir(os.path.join(p,n))]\nexcept FileNotFoundError: names=[]\nprint(json.dumps(names))`;

function createCerts({ env = process.env, hostExec = defaultHostExec, nginx, auth, alerts, now = Date.now } = {}) {
  const dir = env.LETSENCRYPT_DIR || '/etc/letsencrypt';
  const webroot = env.CERTBOT_WEBROOT || '/var/www/certbot';
  const containerDir = env.NGINX_LETSENCRYPT_DIR_IN_CONTAINER || '/etc/letsencrypt';
  const image = env.CERTBOT_IMAGE || 'certbot/certbot:v3.1.0';
  const configured = env.CERT_AUTO_RENEW !== '0';
  for (const value of [dir, webroot, containerDir]) {
    if (!/^\/(?:[a-zA-Z0-9._-]+\/)*[a-zA-Z0-9._-]+$/.test(value) || value.split('/').includes('..'))
      throw Error('Sertifikat katalogi noto‘g‘ri');
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,255}$/.test(image)) throw Error('Certbot image noto‘g‘ri');
  const jobs = new Map();
  let timer = null;
  let running = null;
  let pending = Promise.resolve();
  function locked(fn) {
    const task = pending.then(fn, fn);
    pending = task.catch(() => {});
    return task;
  }
  function validateName(name) {
    if (
      typeof name !== 'string' ||
      name.length > 253 ||
      !namePattern.test(name) ||
      name === '.' ||
      name === '..' ||
      name.startsWith('-')
    )
      throw Error('Sertifikat nomi noto‘g‘ri');
  }
  async function command(args, options = {}) {
    return hostExec(args, options);
  }
  async function hostRenewal() {
    for (const unit of ['certbot.timer', 'snap.certbot.renew.timer']) {
      try {
        await command(['systemctl', 'is-enabled', unit]);
        return true;
      } catch {}
    }
    try {
      await command(['test', '-f', '/etc/cron.d/certbot']);
      return true;
    } catch {
      return false;
    }
  }
  async function vhosts(strict = false) {
    try {
      const files = await nginx.list();
      return await Promise.all(
        files.map(async file => ({ ...file, content: await nginx.read(file.name, file.enabled) }))
      );
    } catch (error) {
      if (nginx.mode === 'off' && !strict) return [];
      throw error;
    }
  }
  async function list() {
    const result = await command(['python3', '-c', listScript, path.posix.join(dir, 'live')]);
    const names = JSON.parse(result.stdout)
      .filter(
        name =>
          typeof name === 'string' &&
          name.length <= 253 &&
          namePattern.test(name) &&
          name !== '.' &&
          name !== '..' &&
          !name.startsWith('-')
      )
      .sort();
    const files = await vhosts();
    const certs = [];
    for (const name of names) {
      let cert;
      try {
        const pem = await command(['cat', path.posix.join(dir, 'live', name, 'fullchain.pem')], {
          maxBuffer: 1024 * 1024
        });
        cert = new crypto.X509Certificate(pem.stdout);
      } catch (error) {
        // One unreadable certificate must not hide the others.
        certs.push({
          name,
          domains: [],
          notBefore: null,
          notAfter: null,
          daysLeft: null,
          issuer: '',
          vhosts: [],
          error: 'Sertifikatni o‘qib bo‘lmadi'
        });
        continue;
      }
      const certPath = path.posix.join(nginx.mode === 'docker' ? containerDir : dir, 'live', name, 'fullchain.pem');
      const used = files
        .filter(file => {
          const clean = file.content.replace(/#.*$/gm, '');
          return [...clean.matchAll(/(?:^|[;{}\s])ssl_certificate\s+([^;\s]+)\s*;/gm)].some(
            match => match[1].replace(/^['"]|['"]$/g, '') === certPath
          );
        })
        .map(file => ({ name: file.name, enabled: file.enabled }));
      certs.push({
        name,
        domains: (cert.subjectAltName || '')
          .split(/,\s*/)
          .filter(x => x.startsWith('DNS:'))
          .map(x => x.slice(4)),
        notBefore: cert.validFrom,
        notAfter: cert.validTo,
        daysLeft: Math.ceil((Date.parse(cert.validTo) - now()) / 86400000),
        issuer: cert.issuer,
        vhosts: used
      });
    }
    return certs;
  }
  function dockerArgs(args) {
    return [
      'docker',
      'run',
      '--rm',
      '-v',
      dir + ':/etc/letsencrypt',
      '-v',
      webroot + ':/var/www/certbot',
      image,
      ...args
    ];
  }
  async function issue(input) {
    const { domains, dryRun = false, vhost } = input;
    const email = input.email || env.CERTBOT_EMAIL;
    if (!Array.isArray(domains) || !domains.length || domains.length > 50 || !domains.every(validDomain))
      throw Error('Domen noto‘g‘ri');
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      !/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}$/.test(email)
    )
      throw Error('Email noto‘g‘ri');
    if (typeof dryRun !== 'boolean') throw Error('Sinov holati noto‘g‘ri');
    if (
      vhost !== undefined &&
      (typeof vhost !== 'string' || !/^[a-zA-Z0-9._-]+\.conf$/.test(vhost) || vhost.length > 200)
    )
      throw Error('Vhost nomi noto‘g‘ri');
    if (vhost && nginx.mode === 'off') throw Error('Nginx o‘chiq');
    const args = ['certonly', '--webroot', '-w', '/var/www/certbot'];
    for (const domain of domains) args.push('-d', domain);
    args.push('--email', email, '--agree-tos', '--non-interactive');
    if (dryRun) args.push('--dry-run');
    const job = { id: crypto.randomUUID(), status: 'running', output: '' };
    jobs.set(job.id, job);
    while (jobs.size > 100) {
      const old = [...jobs.values()].find(item => item.status !== 'running');
      if (!old) break;
      jobs.delete(old.id);
    }
    const append = chunk => {
      job.output = Buffer.from(job.output + chunk)
        .subarray(-102400)
        .toString();
    };
    locked(async () => {
      try {
        const result = await command(dockerArgs(args), {
          timeout: 600000,
          maxBuffer: 10 * 1024 * 1024,
          onOutput: append
        });
        if (!job.output) append((result.stdout || '') + (result.stderr || ''));
        if (!dryRun && vhost) {
          const files = await nginx.list();
          const file = files.find(item => item.name === vhost);
          if (!file) throw Error('Vhost topilmadi');
          const content = await nginx.read(file.name, file.enabled);
          const parsed = parseConfig(content);
          const names = [...new Set(parsed.serverNames)];
          const proxies = [...new Set(parsed.proxies)];
          if (
            !names.length ||
            !names.every(validDomain) ||
            proxies.length !== 1 ||
            names.some(name => !domains.includes(name))
          )
            throw Error('Vhost domenlari yoki upstream mos emas');
          const match = job.output.match(/(?:\/etc\/letsencrypt\/live\/)([a-zA-Z0-9.-]+)\/fullchain\.pem/);
          const certName = match ? match[1] : domains[0];
          validateName(certName);
          const base = path.posix.join(nginx.mode === 'docker' ? containerDir : dir, 'live', certName);
          const generated = generateVhost({
            domains: names,
            upstream: proxies[0],
            websocket: /proxy_set_header\s+Upgrade\s+\$http_upgrade\s*;/.test(content),
            bodySize: content.match(/client_max_body_size\s+([^;\s]+)\s*;/)?.[1] || '10m',
            webroot,
            ssl: { cert: base + '/fullchain.pem', key: base + '/privkey.pem' }
          });
          await nginx.change(file.name, file.enabled, 'write', generated);
        }
        job.status = 'success';
        auth?.audit(null, 'cert.issue.completed', { id: job.id, status: job.status });
      } catch (error) {
        append('\n' + error.message);
        job.status = 'error';
        auth?.audit(null, 'cert.issue.completed', { id: job.id, status: job.status, error: error.message });
      }
    });
    return { ...job };
  }
  async function renewUnlocked(input) {
    if (
      !input ||
      typeof input !== 'object' ||
      (input.all !== true && typeof input.name !== 'string') ||
      (input.all === true && input.name !== undefined)
    )
      throw Error('Yangilash tanlovi noto‘g‘ri');
    const args = ['renew'];
    if (input.name !== undefined) {
      validateName(input.name);
      args.push('--cert-name', input.name);
    }
    const result = await command(dockerArgs(args), { timeout: 600000 });
    if (nginx.mode !== 'off') await nginx.reload();
    return [result.stdout, result.stderr].filter(Boolean).join('\n');
  }
  async function renew(input) {
    return locked(() => renewUnlocked(input));
  }
  async function remove(name) {
    validateName(name);
    return locked(async () => {
      await vhosts(true);
      const cert = (await list()).find(item => item.name === name);
      if (!cert) throw Error('Sertifikat topilmadi');
      if (cert.vhosts.length) throw Error('Sertifikat vhost tomonidan ishlatilmoqda');
      const result = await command(dockerArgs(['delete', '--cert-name', name, '--non-interactive']), {
        timeout: 600000
      });
      return [result.stdout, result.stderr].filter(Boolean).join('\n');
    });
  }
  async function autoCheck() {
    if (!configured) return;
    try {
      if (await hostRenewal()) return;
      const due = (await list()).filter(cert => cert.notAfter && Date.parse(cert.notAfter) - now() < 30 * 86400000);
      if (!due.length) return;
      await renew({ all: true });
      auth?.audit(null, 'cert.auto_renew', { status: 'success', names: due.map(cert => cert.name) });
    } catch (error) {
      auth?.audit(null, 'cert.auto_renew', { status: 'error', error: error.message });
      alerts?.raise('critical', 'Sertifikatni yangilashda xato', error.message, 'cert_renew_failed');
    }
  }
  function start() {
    if (timer) return;
    const tick = () => {
      if (!running)
        running = autoCheck().finally(() => {
          running = null;
        });
    };
    tick();
    timer = setInterval(tick, 86400000);
    timer.unref?.();
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }
  async function handle(req, res, url, json) {
    if (!/^\/api\/certs(?:\/|$)/.test(url.pathname)) return false;
    try {
      if (req.method === 'GET' && url.pathname === '/api/certs') {
        const [certificates, host] = await Promise.all([list(), hostRenewal()]);
        json(res, 200, {
          certificates,
          hostRenewal: host,
          autoRenew: configured && !host,
          email: env.CERTBOT_EMAIL || ''
        });
        return true;
      }
      const match = url.pathname.match(/^\/api\/certs\/jobs\/([a-f0-9-]+)$/);
      if (req.method === 'GET' && match) {
        const job = jobs.get(match[1]);
        json(res, job ? 200 : 404, job ? { job } : { error: 'Vazifa topilmadi' });
        return true;
      }
      if (
        req.method === 'POST' &&
        ['/api/certs/issue', '/api/certs/renew', '/api/certs/delete'].includes(url.pathname)
      ) {
        if (!auth.requireSudo(req, res, json)) return true;
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 16384) throw Error('So‘rov juda katta');
        }
        const body = JSON.parse(raw || '{}');
        const action = url.pathname.split('/').pop();
        auth.audit(req, 'cert.' + action, { name: body.name, domains: body.domains });
        if (action === 'issue') json(res, 202, { job: await issue(body) });
        else if (action === 'renew') json(res, 200, { ok: true, output: await renew(body) });
        else json(res, 200, { ok: true, output: await remove(body.name) });
        return true;
      }
      json(res, 404, { error: 'Topilmadi' });
    } catch (error) {
      json(res, 400, { error: error.message });
    }
    return true;
  }
  return {
    list,
    issue,
    renew,
    remove,
    hostRenewal,
    autoCheck,
    start,
    stop,
    handle,
    jobs,
    drain: () => Promise.all([pending, running])
  };
}

module.exports = { createCerts };
