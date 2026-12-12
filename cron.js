'use strict';

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { hostExec: defaultExec } = require('./hostexec');

const macros = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *'
};
const names = [
  null,
  null,
  null,
  { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 },
  { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
];
const limits = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7]
];
function parseSchedule(value) {
  if (typeof value !== 'string') throw Error('Jadval noto‘g‘ri');
  const original = value.trim().toLowerCase();
  if (original === '@reboot') return { original, reboot: true };
  const fields = (macros[original] || original).split(/\s+/);
  if (fields.length !== 5) throw Error('Jadval 5 maydondan iborat bo‘lishi kerak');
  const sets = fields.map((field, index) => {
    const [min, max] = limits[index];
    const set = new Set();
    const number = s => {
      const n = names[index] && names[index][s] !== undefined ? names[index][s] : /^\d+$/.test(s) ? Number(s) : NaN;
      if (!Number.isInteger(n) || n < min || n > max) throw Error('Jadval maydoni noto‘g‘ri');
      return n;
    };
    for (const part of field.split(',')) {
      const pieces = part.split('/');
      if (
        pieces.length > 2 ||
        !pieces[0] ||
        (pieces.length === 2 &&
          (!/^\d+$/.test(pieces[1]) || Number(pieces[1]) < 1 || Number(pieces[1]) > max - min + 1))
      )
        throw Error('Jadval qadami noto‘g‘ri');
      const range = pieces[0].split('-');
      if (range.length > 2 || range.some(x => !x)) throw Error('Jadval oralig‘i noto‘g‘ri');
      const start = range[0] === '*' ? min : number(range[0]);
      const end = range[0] === '*' ? max : range.length === 2 ? number(range[1]) : start;
      if ((range[0] === '*' && range.length > 1) || start > end) throw Error('Jadval oralig‘i noto‘g‘ri');
      for (let n = start; n <= end; n += Number(pieces[1] || 1)) set.add(index === 4 && n === 7 ? 0 : n);
    }
    return set;
  });
  return { original, fields, sets };
}
function nextRuns(schedule, from = new Date(), count = 5) {
  const p = typeof schedule === 'string' ? parseSchedule(schedule) : schedule;
  if (p.reboot) return [];
  const result = [];
  const date = new Date(Math.floor(from.getTime() / 60000) * 60000 + 60000);
  const end = date.getTime() + 8 * 366 * 86400000;
  while (date.getTime() < end && result.length < count) {
    const [minute, hour, day, month, weekday] = p.sets;
    const dom = day.has(date.getDate());
    const dow = weekday.has(date.getDay());
    const dayMatches = p.fields[2].startsWith('*') ? dow : p.fields[4].startsWith('*') ? dom : dom || dow;
    // Skip whole days/hours that cannot match, so impossible schedules finish fast.
    if (!month.has(date.getMonth() + 1) || !dayMatches) {
      date.setHours(24, 0, 0, 0);
      continue;
    }
    if (!hour.has(date.getHours())) {
      date.setHours(date.getHours() + 1, 0, 0, 0);
      continue;
    }
    if (minute.has(date.getMinutes())) result.push(date.toISOString());
    date.setTime(date.getTime() + 60000);
  }
  return result;
}
function describeSchedule(value) {
  const p = parseSchedule(value);
  if (p.reboot) return 'Server qayta ishga tushganda';
  const [m, h, d, mo, w] = p.fields;
  if (m === '*' && h === '*' && d === '*' && mo === '*' && w === '*') return 'Har daqiqada';
  if (/^\*\/\d+$/.test(m) && h === '*' && d === '*' && mo === '*' && w === '*') return `Har ${m.slice(2)} daqiqada`;
  if (/^\d+$/.test(m) && h === '*' && d === '*' && mo === '*' && w === '*') return `Har soatning ${m}-daqiqasida`;
  if (/^\d+$/.test(m) && /^\*\/\d+$/.test(h) && d === '*' && mo === '*' && w === '*')
    return `Har ${h.slice(2)} soatda (${m}-daqiqada)`;
  if (/^\d+$/.test(m) && /^\d+$/.test(h) && /^\d+$/.test(d) && mo === '*' && w === '*')
    return `Har oyning ${d}-kuni ${h.padStart(2, '0')}:${m.padStart(2, '0')} da`;
  if (/^\d+$/.test(m) && /^\d+$/.test(h) && d === '*' && mo === '*') {
    const time = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
    if (w === '*') return `Har kuni ${time} da`;
    if (w === '1-5' || w === 'mon-fri') return `Dushanba-juma ${time} da`;
    const days = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
    if (p.sets[4].size === 1) return `Har ${days[[...p.sets[4]][0]].toLowerCase()} ${time} da`;
  }
  return `Cron jadvali: ${p.original.replace(/\s+/g, ' ')}`;
}
function parseLine(line, source, user, index) {
  let text = line.trim();
  let enabled = true;
  if (text.startsWith('#')) {
    enabled = false;
    text = text.slice(1).trim();
  }
  if (!text || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(text)) return null;
  const system = source === '/etc/crontab' || source.startsWith('/etc/cron.d/');
  // System files are read-only here; commented lines there are documentation, not jobs.
  if (system && !enabled) return null;
  const match = text.match(/^(@\w+|\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.+)$/);
  if (!match) return null;
  let command = match[2];
  if (system) {
    const parts = command.match(/^(\S+)\s+(.+)$/);
    if (!parts) return null;
    user = parts[1];
    command = parts[2];
  }
  try {
    const parsed = parseSchedule(match[1]);
    return {
      source,
      user,
      schedule: match[1],
      command,
      comment: '',
      enabled,
      index,
      line,
      description: describeSchedule(match[1]),
      next: nextRuns(parsed)
    };
  } catch {
    return null;
  }
}
const scanScript = String.raw`
import os, json, pwd
out = {'files': [], 'scripts': [], 'users': []}
for p in pwd.getpwall():
    if p.pw_name not in out['users']: out['users'].append(p.pw_name)
def read(p, user=None):
    try:
        if os.path.isfile(p):
            with open(p, encoding='utf-8', errors='replace') as f: text = f.read(1048577)
            if len(text) <= 1048576: out['files'].append({'source': p, 'user': user, 'text': text})
    except (OSError, PermissionError): pass
read('/etc/crontab')
for directory in ['/etc/cron.d', '/var/spool/cron/crontabs', '/var/spool/cron']:
    try:
        for name in sorted(os.listdir(directory)):
            p = os.path.join(directory, name)
            if directory == '/etc/cron.d': read(p)
            elif name in out['users']: read(p, name)
    except OSError: pass
for period in ['hourly', 'daily', 'weekly', 'monthly']:
    directory = '/etc/cron.' + period
    try:
        for name in sorted(os.listdir(directory)):
            if os.path.isfile(os.path.join(directory, name)): out['scripts'].append({'source': directory, 'name': name, 'period': period})
    except OSError: pass
print(json.dumps(out))
`;
function createCron({ dir, hostExec = defaultExec }) {
  let queue = Promise.resolve();
  async function scan() {
    const data = JSON.parse((await hostExec(['python3', '-c', scanScript])).stdout);
    let status = 'noma’lum';
    try {
      status = (await hostExec(['systemctl', 'is-active', 'cron'])).stdout.trim();
    } catch {
      try {
        status = (await hostExec(['systemctl', 'is-active', 'crond'])).stdout.trim();
      } catch {
        status = 'ishlamayapti';
      }
    }
    const jobs = data.files.flatMap(file => {
      const lines = file.text.split('\n');
      return lines
        .map((line, i) => {
          const job = parseLine(line, file.source, file.user, i);
          if (job && i > 0 && /^\s*#/.test(lines[i - 1]) && !parseLine(lines[i - 1], file.source, file.user, i - 1))
            job.comment = lines[i - 1].replace(/^\s*#\s?/, '');
          return job;
        })
        .filter(Boolean);
    });
    return { jobs, scripts: data.scripts, users: data.users, status };
  }
  async function readUser(user) {
    try {
      return (await hostExec(['crontab', '-u', user, '-l'])).stdout;
    } catch (e) {
      if (/no crontab for/i.test(e.message)) return '';
      throw e;
    }
  }
  async function change(body) {
    if (!body || typeof body.user !== 'string' || !/^[a-z_][a-z0-9_.-]{0,31}\$?$/i.test(body.user))
      throw Error('Foydalanuvchi noto‘g‘ri');
    const inventory = await scan();
    if (!inventory.users.includes(body.user)) throw Error('Foydalanuvchi topilmadi');
    if (!['add', 'edit', 'delete', 'toggle', 'run'].includes(body.action)) throw Error('Amal noto‘g‘ri');
    const old = await readUser(body.user);
    const lines = old.split('\n');
    if (
      body.action !== 'add' &&
      (!Number.isInteger(body.index) ||
        body.index < 0 ||
        body.index >= lines.length ||
        lines[body.index] !== body.line ||
        !parseLine(lines[body.index], 'user', body.user, body.index))
    )
      throw Error('Crontab o‘zgargan, ro‘yxatni yangilang');
    if (body.action === 'run') {
      const job = parseLine(lines[body.index], 'user', body.user, body.index);
      const runner = String.raw`import json, subprocess, sys
p = json.load(sys.stdin)
try:
 r = subprocess.run(['runuser', '-u', p['user'], '--', '/bin/sh', '-c', p['command']], capture_output=True, timeout=25)
 print(json.dumps({'output': (r.stdout + r.stderr).decode('utf-8', 'replace'), 'code': r.returncode}))
except subprocess.TimeoutExpired as e:
 print(json.dumps({'output': ((e.stdout or b'') + (e.stderr or b'')).decode('utf-8', 'replace') + '\nVaqt tugadi', 'code': 124}))`;
      const result = await hostExec(['python3', '-c', runner], {
        input: JSON.stringify({ user: body.user, command: job.command }),
        timeout: 30000,
        maxBuffer: 1024 * 1024
      });
      return JSON.parse(result.stdout);
    }
    if (body.action === 'add' || body.action === 'edit') {
      parseSchedule(body.schedule);
      if (
        typeof body.command !== 'string' ||
        !body.command.trim() ||
        body.command.length > 4096 ||
        /[\r\n\0]/.test(body.command)
      )
        throw Error('Buyruq noto‘g‘ri');
      const line = `${body.enabled === false ? '# ' : ''}${body.schedule.trim()} ${body.command.trim()}`;
      if (body.action === 'add') {
        if (lines[lines.length - 1] === '') lines.pop();
        lines.push(line, '');
      } else lines[body.index] = line;
    } else if (body.action === 'delete') lines.splice(body.index, 1);
    else
      lines[body.index] = /^\s*#/.test(lines[body.index])
        ? lines[body.index].replace(/^(\s*)#\s?/, '$1')
        : '# ' + lines[body.index];
    const backupDir = path.join(dir, 'cron-backups');
    await fs.mkdir(backupDir, { recursive: true, mode: 0o700 });
    await fs.writeFile(
      path.join(backupDir, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.json`),
      JSON.stringify({ user: body.user, time: new Date().toISOString(), crontab: old }),
      { mode: 0o600, flag: 'wx' }
    );
    await hostExec(['crontab', '-u', body.user, '-'], { input: lines.join('\n') });
    return { ok: true };
  }
  async function handle(req, res, url, json, auth) {
    if (url.pathname !== '/api/cron') return false;
    if (req.method === 'GET') {
      auth.audit(req, 'cron.list');
      json(res, 200, await scan());
      return true;
    }
    if (req.method !== 'POST') return false;
    if (!auth.requireSudo(req, res, json)) return true;
    try {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 16384) throw Error('So‘rov juda katta');
      }
      const body = JSON.parse(raw);
      auth.audit(
        req,
        'cron.' + (['add', 'edit', 'delete', 'toggle', 'run'].includes(body.action) ? body.action : 'invalid'),
        {
          user: body.user,
          schedule: typeof body.schedule === 'string' ? body.schedule.slice(0, 100) : undefined,
          command:
            typeof (body.command ?? body.line) === 'string'
              ? String(body.command ?? body.line).slice(0, 300)
              : undefined
        }
      );
      const task = queue.then(() => change(body));
      queue = task.catch(() => {});
      json(res, 200, await task);
    } catch (e) {
      json(res, 400, { error: e.message });
    }
    return true;
  }
  return { scan, change, handle };
}
module.exports = { parseSchedule, nextRuns, describeSchedule, parseLine, createCron };
