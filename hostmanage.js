'use strict';
const { hostExec } = require('./hostexec');
const validUnit = s => typeof s === 'string' && /^[A-Za-z0-9@._:\-]{1,200}\.(service|timer|socket)$(?![\s\S])/.test(s);
const protectedUnit = s =>
  /^(?:docker\.service|docker\.socket|containerd\.service|ssh\.service|sshd\.service|dbus\.service|docker-dashboard\.service|caddy\.service|systemd-.*)$/.test(
    s
  );
function parseUnits(text) {
  return text
    .split('\n')
    .map(l =>
      l
        .trim()
        .replace(/^●\s*/, '')
        .match(/^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s*(.*)$/)
    )
    .filter(Boolean)
    .map(m => ({ unit: m[1], load: m[2], active: m[3], sub: m[4], description: m[5] }))
    .filter(x => validUnit(x.unit));
}
function parseUnitFiles(text) {
  const out = {};
  for (const l of text.split('\n')) {
    const m = l.trim().match(/^(\S+)\s+(\S+)/);
    if (m && validUnit(m[1])) out[m[1]] = m[2];
  }
  return out;
}
function parseTimers(text) {
  // Text fallback: columns may be separated by single spaces, so anchor on the "*.timer" token.
  const ts = /(?:[A-Z][a-z]{2} \d{4}-\d\d-\d\d \d\d:\d\d:\d\d \S+|n\/a|-)/g;
  return text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map(line => {
      const t = line.split(/\s+/),
        k = t.findIndex(x => /\.timer$/.test(x));
      if (k < 0) return null;
      const head = t.slice(0, k).join(' '),
        stamps = head.match(ts) || [];
      return {
        next: stamps[0] || '-',
        left: '',
        last: stamps[1] || '-',
        passed: '',
        unit: t[k],
        activates: t[k + 1] || ''
      };
    })
    .filter(Boolean);
}
function timersFromJson(text) {
  const us = v => (v ? new Date(Math.floor(Number(v) / 1000)).toISOString() : null);
  return JSON.parse(text).map(x => ({ next: us(x.next), last: us(x.last), unit: x.unit, activates: x.activates }));
}
async function timers() {
  const { hostExec } = require('./hostexec');
  try {
    return timersFromJson(
      (await hostExec(['systemctl', 'list-timers', '--all', '--no-pager', '--output=json'])).stdout
    );
  } catch {
    return parseTimers((await hostExec(['systemctl', 'list-timers', '--all', '--no-legend', '--no-pager'])).stdout);
  }
}
function parseShow(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 1);
  }
  return out;
}
function parseJournal(text) {
  return text
    .split('\n')
    .map(l => {
      try {
        const x = JSON.parse(l),
          message = Array.isArray(x.MESSAGE) ? Buffer.from(x.MESSAGE).toString('utf8') : String(x.MESSAGE ?? '');
        return {
          time: Number(x.__REALTIME_TIMESTAMP) / 1000,
          unit: x._SYSTEMD_UNIT || x.SYSLOG_IDENTIFIER || '',
          priority: Number(x.PRIORITY),
          message,
          pid: x._PID || '',
          cursor: x.__CURSOR || ''
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}
async function services() {
  const [a, b] = await Promise.all([
    hostExec(['systemctl', 'list-units', '--type=service', '--all', '--no-legend', '--plain', '--no-pager']),
    hostExec(['systemctl', 'list-unit-files', '--type=service', '--no-legend', '--no-pager'])
  ]);
  const files = parseUnitFiles(b.stdout),
    rows = parseUnits(a.stdout);
  for (const row of rows) {
    row.enabled = files[row.unit] || '';
    delete files[row.unit];
  }
  for (const [unit, enabled] of Object.entries(files))
    rows.push({ unit, load: '', active: 'inactive', sub: 'dead', description: '', enabled });
  return rows;
}
async function journal(params) {
  const { unit = '', priority = '', since = '', q = '', limit = '200', after = '' } = params;
  if (
    (unit && !validUnit(unit)) ||
    (priority && !/^[0-7]$/.test(priority)) ||
    (since && !/^(15m|1h|6h|24h|7d)$/.test(since)) ||
    typeof q !== 'string' ||
    q.length > 256 ||
    !/^(?:[1-9]\d{0,2}|1000)$/.test(limit) ||
    (after && !/^[A-Za-z0-9=;_\-]{1,512}$/.test(after))
  )
    throw Object.assign(Error('Jurnal filtri noto‘g‘ri'), { status: 400 });
  const args = ['journalctl', '-o', 'json', '--no-pager', '-n', limit];
  if (since) args.push('--since', `-${since}`);
  if (unit) args.push('-u', unit);
  if (priority) args.push('-p', priority);
  if (after) args.push('--after-cursor', after);
  const entries = parseJournal((await hostExec(args)).stdout);
  return {
    entries: entries.filter(x => x.message.toLowerCase().includes(q.toLowerCase())),
    cursor: entries.at(-1)?.cursor || after
  };
}
module.exports = {
  validUnit,
  protectedUnit,
  parseUnits,
  parseUnitFiles,
  parseTimers,
  timersFromJson,
  timers,
  parseShow,
  parseJournal,
  services,
  journal
};
