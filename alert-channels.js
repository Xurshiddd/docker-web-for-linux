'use strict';
const net = require('net');
const tls = require('tls');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const os = require('os');

const emailDefaults = {
  enabled: false,
  host: '',
  port: 587,
  security: 'starttls',
  auth: 'plain',
  username: '',
  password: '',
  from: '',
  recipients: [],
  rejectUnauthorized: true
};
const webhookDefaults = { enabled: false, url: '', format: 'json', secret: '' };
const address = value =>
  typeof value === 'string' &&
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/.test(value) &&
  value.length <= 254;
function validateEmail(v) {
  if (
    !v ||
    typeof v.enabled !== 'boolean' ||
    typeof v.host !== 'string' ||
    (v.host && !/^[A-Za-z0-9.:-]{1,253}$/.test(v.host)) ||
    !Number.isInteger(v.port) ||
    v.port < 1 ||
    v.port > 65535 ||
    !['ssl', 'starttls'].includes(v.security) ||
    !['plain', 'login'].includes(v.auth) ||
    typeof v.username !== 'string' ||
    /[\r\n\0]/.test(v.username) ||
    typeof v.password !== 'string' ||
    /[\r\n\0]/.test(v.password) ||
    typeof v.rejectUnauthorized !== 'boolean' ||
    !Array.isArray(v.recipients) ||
    v.recipients.length > 50 ||
    v.recipients.some(x => !address(x)) ||
    (v.from !== '' && !address(v.from)) ||
    (v.enabled && (!v.host || !address(v.from) || !v.recipients.length))
  )
    throw Error('Email sozlamalari noto‘g‘ri');
}
function validateWebhook(v) {
  if (
    !v ||
    typeof v.enabled !== 'boolean' ||
    typeof v.url !== 'string' ||
    typeof v.secret !== 'string' ||
    v.secret.length > 1024 ||
    !['json', 'slack', 'discord'].includes(v.format)
  )
    throw Error('Webhook sozlamalari noto‘g‘ri');
  if (!v.url && !v.enabled) return;
  let u;
  try {
    u = new URL(v.url);
  } catch {
    throw Error('Webhook manzili noto‘g‘ri');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.username || u.password || u.hash || !(u.protocol === 'https:' || (u.protocol === 'http:' && local)))
    throw Error('Webhook uchun HTTPS talab qilinadi');
}
function mime(event, config) {
  const subject = (event.resolved ? 'Hal bo‘ldi: ' : '') + event.title;
  const text = subject + '\n' + (event.detail || '');
  const html =
    '<p>' +
    text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/\n/g, '<br>') +
    '</p>';
  const words = [];
  let part = '';
  for (const char of subject) {
    if (Buffer.byteLength(part + char) > 45) {
      words.push(part);
      part = '';
    }
    part += char;
  }
  if (part || !words.length) words.push(part);
  const encodedSubject = words.map(word => '=?UTF-8?B?' + Buffer.from(word).toString('base64') + '?=').join('\r\n ');
  const boundary = 'dashboard-' + crypto.randomBytes(16).toString('hex');
  const encode = s =>
    Buffer.from(s)
      .toString('base64')
      .replace(/.{1,76}/g, '$&\r\n')
      .trimEnd();
  return [
    'From: ' + config.from,
    'To: ' + config.recipients.join(', '),
    'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + crypto.randomUUID() + '@' + (os.hostname().replace(/[^A-Za-z0-9.-]/g, '') || 'localhost') + '>',
    'Subject: ' + encodedSubject,
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(text),
    '--' + boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(html),
    '--' + boundary + '--',
    ''
  ]
    .join('\r\n')
    .replace(/^\./gm, '..');
}
async function sendEmail(config, event, options = {}) {
  validateEmail(config);
  const timeout = options.timeout || 10000;
  let socket;
  let buffer = '';
  let pending;
  let failure;
  const attach = s => {
    socket = s;
    s.setTimeout(timeout, () => s.destroy(Error('SMTP vaqti tugadi')));
    s.on('data', chunk => {
      buffer += chunk.toString('utf8');
      if (buffer.length > 65536) return s.destroy(Error('SMTP javobi juda katta'));
      const lines = buffer.split('\r\n');
      let end = -1;
      for (let i = 0; i < lines.length - 1; i++)
        if (/^\d{3} /.test(lines[i])) {
          end = i;
          break;
        }
      if (end >= 0 && pending) {
        const reply = lines.slice(0, end + 1).join('\n');
        buffer = lines.slice(end + 1).join('\r\n');
        const done = pending;
        pending = null;
        done.resolve(reply);
      }
    });
    const fail = err => {
      failure = err;
      if (pending) {
        pending.reject(err);
        pending = null;
      }
    };
    s.on('error', fail);
    s.on('close', () => fail(Error('SMTP ulanishi yopildi')));
  };
  const read = () =>
    new Promise((resolve, reject) => {
      if (failure) reject(failure);
      else pending = { resolve, reject };
    });
  const expect = async (command, codes) => {
    const response = read();
    if (command !== null) socket.write(command + '\r\n');
    const reply = await response;
    if (!codes.includes(Number(reply.slice(0, 3))))
      throw Error('SMTP xatosi: ' + reply.split('\n').pop().slice(0, 200));
    return reply;
  };
  try {
    const opts = {
      host: config.host,
      port: config.port,
      rejectUnauthorized: config.rejectUnauthorized,
      servername: net.isIP(config.host) ? undefined : config.host
    };
    attach(config.security === 'ssl' ? tls.connect(opts) : net.connect(opts));
    await expect(null, [220]);
    await expect('EHLO localhost', [250]);
    if (config.security === 'starttls') {
      await expect('STARTTLS', [220]);
      const old = socket;
      old.removeAllListeners('data');
      old.removeAllListeners('error');
      old.removeAllListeners('close');
      buffer = '';
      attach(tls.connect({ socket: old, rejectUnauthorized: config.rejectUnauthorized, servername: opts.servername }));
      await new Promise((resolve, reject) => {
        socket.once('secureConnect', resolve);
        socket.once('error', reject);
      });
      await expect('EHLO localhost', [250]);
    }
    if (config.username) {
      if (config.auth === 'plain')
        await expect(
          'AUTH PLAIN ' + Buffer.from('\0' + config.username + '\0' + config.password).toString('base64'),
          [235]
        );
      else {
        await expect('AUTH LOGIN', [334]);
        await expect(Buffer.from(config.username).toString('base64'), [334]);
        await expect(Buffer.from(config.password).toString('base64'), [235]);
      }
    }
    await expect('MAIL FROM:<' + config.from + '>', [250]);
    for (const recipient of config.recipients) await expect('RCPT TO:<' + recipient + '>', [250, 251]);
    await expect('DATA', [354]);
    await expect(mime(event, config) + '\r\n.', [250]);
    socket.write('QUIT\r\n');
  } finally {
    if (socket) socket.destroy();
  }
}
async function sendWebhook(config, event, options = {}) {
  validateWebhook(config);
  const message = (event.resolved ? 'Hal bo‘ldi: ' : '') + event.title + (event.detail ? '\n' + event.detail : '');
  const body = JSON.stringify(
    config.format === 'slack' ? { text: message } : config.format === 'discord' ? { content: message } : event
  );
  const url = new URL(config.url);
  const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) };
  if (config.secret)
    headers['X-Signature'] = 'sha256=' + crypto.createHmac('sha256', config.secret).update(body).digest('hex');
  let error;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await new Promise((resolve, reject) => {
        const req = (url.protocol === 'https:' ? https : http).request(
          url,
          { method: 'POST', headers, timeout: options.timeout || 10000 },
          res => {
            res.resume();
            res.on('end', () =>
              res.statusCode >= 200 && res.statusCode < 300
                ? resolve()
                : reject(Error('Webhook HTTP ' + res.statusCode))
            );
          }
        );
        req.on('timeout', () => req.destroy(Error('Webhook vaqti tugadi')));
        req.on('error', reject);
        req.end(body);
      });
      return;
    } catch (e) {
      error = e;
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, (options.backoff ?? 500) * 2 ** attempt));
  }
  throw Error('Webhook yuborilmadi: ' + error.message);
}
module.exports = { emailDefaults, webhookDefaults, validateEmail, validateWebhook, sendEmail, sendWebhook, mime };
