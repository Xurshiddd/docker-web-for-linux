'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const auth = require('../../auth');

const root = path.resolve(__dirname, '../..');
const password = 'integration-password';
const secret = auth.base32Encode(crypto.randomBytes(20));

function totp(stepOffset = 0) {
  return auth.hotp(auth.base32Decode(secret), Math.floor(Date.now() / 30000) + stepOffset);
}

async function startServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-api-'));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.copyFileSync(path.join(root, 'tests/fixtures/fake-docker'), path.join(bin, 'docker'));
  fs.chmodSync(path.join(bin, 'docker'), 0o755);
  fs.writeFileSync(
    path.join(dir, 'auth.json'),
    JSON.stringify({
      username: 'tester',
      passwordHash: auth.hashPassword(password),
      totpSecret: secret
    })
  );
  if (options.users) {
    const rows = options.users.map(user => ({
      id: crypto.randomUUID(),
      username: user.username,
      role: user.role,
      passwordHash: auth.hashPassword(user.password || password),
      totpSecret: user.totpSecret || secret,
      disabled: false,
      created: new Date().toISOString(),
      passwordChanged: new Date().toISOString(),
      ...user
    }));
    fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify(rows), { mode: 0o600 });
  }
  const log = path.join(dir, 'docker.jsonl');
  const responses = path.join(dir, 'responses.json');
  fs.writeFileSync(
    responses,
    JSON.stringify({
      info: '{}',
      'system df': '{"Images":[],"Volumes":[]}',
      inspect: '[]',
      ps: '',
      images: '',
      'volume ls': '',
      'network ls': '',
      'compose ls': '',
      ...options.responses
    })
  );
  const origin = 'http://dashboard.test';
  const child = spawn(process.execPath, ['--require', path.join(__dirname, 'mock-pty.js'), 'server.js'], {
    cwd: root,
    env: {
      ...process.env,
      DATA_DIR: dir,
      BACKUP_DIR: path.join(dir, 'backups'),
      PROJECTS_ROOT: path.join(dir, 'projects'),
      PATH: bin + path.delimiter + process.env.PATH,
      FAKE_DOCKER_LOG: log,
      FAKE_DOCKER_RESPONSES: responses,
      HOST: '127.0.0.1',
      PORT: '0',
      PUBLIC_ORIGIN: origin,
      COOKIE_SECURE: '1',
      ALLOWED_IPS: '',
      TRUST_PROXY: '0',
      SUDO_DURATION_MS: '250',
      ...options.env
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await new Promise(resolve => child.once('exit', resolve));
    }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  try {
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server startup timeout: ' + output)), 10000);
      child.stdout.on('data', chunk => {
        output += chunk;
        const match = output.match(/Docker Dashboard: http:\/\/127\.0\.0\.1:(\d+)/);
        if (match) {
          clearTimeout(timer);
          resolve(Number(match[1]));
        }
      });
      child.stderr.on('data', chunk => {
        output += chunk;
      });
      child.once('exit', () => {
        clearTimeout(timer);
        reject(new Error(output));
      });
      child.once('error', error => {
        clearTimeout(timer);
        reject(error);
      });
    });
    async function request(url, { method = 'GET', body, cookie, authorization, requestOrigin = origin } = {}) {
      const headers = {};
      if (requestOrigin !== null) headers.origin = requestOrigin;
      if (cookie) headers.cookie = cookie;
      if (authorization) headers.authorization = authorization;
      if (body !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(`http://127.0.0.1:${port}${url}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      return { status: response.status, headers: response.headers, body: await response.json() };
    }
    async function login() {
      const first = await request('/api/auth/login', { method: 'POST', body: { username: 'tester', password } });
      const second = await request('/api/auth/totp', {
        method: 'POST',
        body: { ticket: first.body.ticket, code: totp(-1) }
      });
      if (second.status !== 200) throw new Error('Login failed: ' + JSON.stringify(second.body));
      return second.headers.get('set-cookie').split(';')[0];
    }
    return { dir, log, origin, request, login, stop, totp, password };
  } catch (error) {
    await stop();
    throw error;
  }
}
module.exports = { startServer, totp, password };
