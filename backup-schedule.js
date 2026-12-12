'use strict';
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto');
const DAY = 86400000;
const human = n => {
  const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return (i ? n.toFixed(1) : n) + ' ' + u[i];
};
function nextRun(s, fromDate) {
  const from = new Date(fromDate),
    [hour, minute] = s.time.split(':').map(Number);
  for (let offset = 0; offset < 400; offset++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset, 12);
    if (s.frequency === 'weekly' && day.getDay() !== s.weekday) continue;
    if (s.frequency === 'monthly' && day.getDate() !== s.monthday) continue;
    const hours =
      s.frequency === 'hourly'
        ? Array.from({ length: 24 }, (_, i) => i).filter(h => h % s.everyHours === hour % s.everyHours)
        : [hour];
    for (const h of hours) {
      const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, minute, 0, 0);
      if (d > from) return d;
    }
  }
  throw Error('Jadval vaqti noto‘g‘ri');
}
const oldest = (a, b) => Date.parse(a.created) - Date.parse(b.created) || a.name.localeCompare(b.name);
function keepLastSelection(files, type, target, keepLast) {
  return files
    .filter(f => f.type === type && f.target === target)
    .sort(oldest)
    .slice(0, Math.max(0, files.filter(f => f.type === type && f.target === target).length - keepLast));
}
function retentionSelection(files, settings, now = Date.now()) {
  const ordered = [...files].sort(oldest),
    selected = [],
    remaining = new Set(ordered.map(f => f.name));
  let size = ordered.reduce((n, f) => n + f.size, 0);
  const eligible = f =>
    !f.downloading &&
    !(
      Date.parse(f.created) > now - DAY &&
      ordered.filter(
        x => remaining.has(x.name) && x.type === f.type && x.target === f.target && Date.parse(x.created) > now - DAY
      ).length === 1
    );
  const remove = f => {
    if (!remaining.has(f.name) || !eligible(f)) return;
    remaining.delete(f.name);
    size -= f.size;
    selected.push(f);
  };
  if (settings.deleteDownloadedAfterDays)
    for (const f of ordered)
      if (f.downloaded && Date.parse(f.downloaded) <= now - settings.deleteDownloadedAfterDays * DAY) remove(f);
  if (settings.maxTotalGB && size > settings.maxTotalGB * 1073741824)
    for (const downloaded of [true, false]) {
      if (!downloaded && !settings.allowDeleteNotDownloaded) break;
      for (const f of ordered) {
        if (size <= settings.maxTotalGB * 1073741824) break;
        if (!!f.downloaded === downloaded) remove(f);
      }
    }
  return selected;
}
function validateSchedule(b) {
  const keys = [
    'name',
    'type',
    'target',
    'frequency',
    'everyHours',
    'time',
    'weekday',
    'monthday',
    'keepLast',
    'enabled',
    'offsite'
  ];
  if (
    !b ||
    typeof b !== 'object' ||
    Array.isArray(b) ||
    Object.keys(b).some(k => !keys.includes(k)) ||
    typeof b.name !== 'string' ||
    !b.name.trim() ||
    b.name.length > 100 ||
    /[\x00-\x1f\x7f]/.test(b.name) ||
    !['volume', 'database', 'project'].includes(b.type) ||
    typeof b.target !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/.test(b.target) ||
    (b.type === 'project' && !/^[a-z0-9][a-z0-9_-]*$/.test(b.target)) ||
    !['hourly', 'daily', 'weekly', 'monthly'].includes(b.frequency) ||
    typeof b.time !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time) ||
    !Number.isInteger(b.weekday) ||
    b.weekday < 0 ||
    b.weekday > 6 ||
    !Number.isInteger(b.monthday) ||
    b.monthday < 1 ||
    b.monthday > 28 ||
    !Number.isInteger(b.keepLast) ||
    b.keepLast < 1 ||
    b.keepLast > 100 ||
    typeof b.enabled !== 'boolean' ||
    (b.frequency === 'hourly'
      ? !Number.isInteger(b.everyHours) || b.everyHours < 1 || b.everyHours > 24
      : b.everyHours !== undefined && b.everyHours !== null)
  )
    throw Error('Jadval ma’lumotlari noto‘g‘ri');
  if (
    b.offsite !== undefined &&
    (!b.offsite ||
      typeof b.offsite !== 'object' ||
      Array.isArray(b.offsite) ||
      Object.keys(b.offsite).some(k => k !== 'targets') ||
      !Array.isArray(b.offsite.targets) ||
      b.offsite.targets.length > 100 ||
      new Set(b.offsite.targets).size !== b.offsite.targets.length ||
      b.offsite.targets.some(
        id => typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)
      ))
  )
    throw Error('Tashqi manzillar noto‘g‘ri');
  return { ...b, name: b.name.trim(), everyHours: b.frequency === 'hourly' ? b.everyHours : null };
}
function createScheduler({ dir, backups, auth, docker, lines, alerts, offsite, now = () => Date.now() }) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const scheduleFile = path.join(dir, 'backup-schedules.json'),
    settingsFile = path.join(dir, 'backup-settings.json'),
    summaryFile = path.join(dir, 'backup-summary.json');
  function read(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return fallback;
      throw e;
    }
  }
  function write(file, value) {
    const tmp = file + '.' + crypto.randomBytes(8).toString('hex');
    try {
      fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600, flag: 'wx' });
      fs.renameSync(tmp, file);
    } finally {
      try {
        fs.unlinkSync(tmp);
      } catch {}
    }
  }
  let schedules = read(scheduleFile, []),
    settings = {
      deleteDownloadedAfterDays: 0,
      maxTotalGB: 0,
      allowDeleteNotDownloaded: false,
      dailySummary: false,
      ...read(settingsFile, {})
    };
  const pending = new Map(),
    running = new Map();
  let summary = read(summaryFile, { created: [], lastSummary: '' });
  let timer,
    lastRetention = 0,
    busy = false,
    retentionQueue = Promise.resolve(),
    tickPromise = null;
  const save = () => write(scheduleFile, schedules),
    view = s => ({ ...s, nextRun: s.enabled ? nextRun(s, new Date(now())).toISOString() : null });
  function retention(task) {
    const work = retentionQueue.then(task);
    retentionQueue = work.catch(e => console.error('Backup retention:', e.message));
    return work;
  }
  async function removeSelected(files, reason) {
    let unDownloaded = 0;
    for (const file of files) {
      if (await backups.autoDelete(file.name)) {
        auth.audit(null, 'backup.auto_delete', { file: file.name, reason });
        if (!file.downloaded) unDownloaded++;
      }
    }
    if (unDownloaded)
      alerts.raise('warning', 'Yuklab olinmagan backuplar o‘chirildi', `${unDownloaded} ta fayl`, 'backup');
  }
  async function globalRetention() {
    const files = (await backups.list()).files.map(f => ({ ...f, downloading: backups.isDownloading(f.name) }));
    await removeSelected(retentionSelection(files, settings, now()), 'global_retention');
  }
  async function run(s, req, due) {
    if (running.has(s.id)) return null;
    let job;
    try {
      job = await backups.start(s.type, s.target, docker, lines);
    } catch (e) {
      if (/ko‘pi bilan 2 ta backup|allaqachon bajarilmoqda/.test(e.message)) {
        if (due) pending.set(s.id, due);
        return null;
      }
      s.lastRun = new Date(now()).toISOString();
      s.lastStatus = 'error';
      s.lastError = e.message;
      s.lastFile = null;
      save();
      auth.audit(req, 'backup.schedule.failed', { id: s.id, error: e.message });
      alerts.raise('critical', 'Jadvaldagi backup xatosi', s.name + ': ' + e.message, 'backup');
      return null;
    }
    pending.delete(s.id);
    s.lastRun = new Date(now()).toISOString();
    s.lastStatus = 'running';
    s.lastError = null;
    s.lastFile = null;
    running.set(s.id, job.id);
    save();
    auth.audit(req, 'backup.schedule.run', { id: s.id, job: job.id });
    return job;
  }
  backups.onJobFinished(job => {
    if (job.status === 'done') {
      summary.created = summary.created.filter(t => t > now() - DAY);
      summary.created.push(now());
      write(summaryFile, summary);
    }
    const entry = [...running].find(([, id]) => id === job.id);
    if (entry) {
      running.delete(entry[0]);
      const s = schedules.find(x => x.id === entry[0]);
      if (s) {
        s.lastStatus = job.status;
        s.lastError = job.error;
        s.lastFile = job.file;
        save();
        if (job.status === 'done') {
          const release = s.offsite?.targets?.length && offsite && backups.hold ? backups.hold(job.file) : () => {};
          for (const id of s.offsite?.targets || []) {
            try {
              if (!offsite) throw Error('Tashqi backup xizmati mavjud emas');
              offsite.enqueue('upload', id, job.file, { prune: true });
            } catch (e) {
              auth.audit(null, 'offsite.schedule.failed', { target: id, file: job.file });
              alerts.raise(
                'critical',
                'Tashqi backup xatosi',
                'Manzil: ' + id + '; navbatga qo‘shilmadi',
                'offsite_failed'
              );
            }
          }
          retention(async () => {
            try {
              if (s.offsite?.targets?.length && offsite) await offsite.drain();
            } finally {
              release();
            }
            const files = (await backups.list()).files;
            await removeSelected(keepLastSelection(files, s.type, s.target, s.keepLast), 'keep_last');
            await globalRetention();
          }).catch(() => {});
        }
      }
    }
    if (!entry || job.status !== 'done') retention(globalRetention).catch(() => {});
  });
  async function tick(startup = false) {
    if (busy) return;
    busy = true;
    try {
      const t = now();
      for (const s of schedules) {
        if (!s.enabled || running.has(s.id)) continue;
        const base = new Date(Math.max(Date.parse(s.lastRun || s.createdAt), Date.parse(s.dueAfter || s.createdAt)));
        if (!Number.isFinite(+base)) continue;
        let due = nextRun(s, base);
        if (due <= t) {
          if (startup && t - due >= DAY) {
            let cursor = new Date(t - DAY - 1);
            due = nextRun(s, cursor);
            if (due > t) {
              s.dueAfter = new Date(t).toISOString();
              save();
              continue;
            }
          }
          pending.set(s.id, due);
        }
        if (pending.has(s.id)) await run(s, null, pending.get(s.id));
      }
      if (t - lastRetention >= 3600000) {
        lastRetention = t;
        await retention(globalRetention);
      }
      const date = new Date(t),
        key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      if (settings.dailySummary && summary.lastSummary !== key) {
        summary.lastSummary = key;
        summary.created = summary.created.filter(x => x > t - DAY);
        write(summaryFile, summary);
        const files = (await backups.list()).files;
        const count = summary.created.length,
          size = files.filter(f => !f.downloaded).reduce((n, f) => n + f.size, 0);
        alerts.raise(
          'info',
          'Kunlik backup hisoboti',
          `${count} ta backup; serverdagi yuklab olinmagan hajm: ${human(size)}`,
          'backup'
        );
      }
    } finally {
      busy = false;
    }
  }
  async function body(req) {
    let raw = '';
    for await (const c of req) {
      raw += c;
      if (raw.length > 8192) throw Error('So‘rov juda katta');
    }
    return JSON.parse(raw || '{}');
  }
  async function handle(req, res, url, json) {
    if (!/^\/api\/backups\/(schedules|settings)(?:\/|$)/.test(url.pathname)) return false;
    try {
      return await route(req, res, url, json);
    } catch (e) {
      if (res.headersSent) throw e;
      json(res, 400, { error: e instanceof SyntaxError ? 'JSON noto‘g‘ri' : e.message });
      return true;
    }
  }
  async function route(req, res, url, json) {
    const p = url.pathname,
      m = p.match(/^\/api\/backups\/schedules\/([a-f0-9-]{36})(?:\/(run))?$/);
    if (p === '/api/backups/schedules') {
      if (req.method === 'GET') {
        json(res, 200, { schedules: schedules.map(view) });
        return true;
      }
      if (req.method === 'POST') {
        if (!auth.requireSudo(req, res, json)) return true;
        const v = validateSchedule(await body(req));
        if (v.type === 'database') {
          const ts = await backups.targets(docker, lines);
          if (!ts.databases.some(x => x.name === v.target)) throw Error('Ma’lumotlar bazasi nomi topilmadi');
        }
        const s = {
          id: crypto.randomUUID(),
          ...v,
          createdAt: new Date(now()).toISOString(),
          lastRun: null,
          lastStatus: null,
          lastError: null,
          lastFile: null
        };
        schedules.push(s);
        save();
        auth.audit(req, 'backup.schedule.create', { id: s.id, type: s.type, target: s.target });
        json(res, 200, { schedule: view(s) });
        return true;
      }
    }
    if (p === '/api/backups/settings') {
      if (req.method === 'GET') {
        json(res, 200, settings);
        return true;
      }
      if (req.method === 'PUT') {
        if (!auth.requireSudo(req, res, json)) return true;
        const input = await body(req);
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Sozlamalar noto‘g‘ri');
        const v = { ...settings, ...input };
        if (
          Object.keys(input).some(
            k => !['deleteDownloadedAfterDays', 'maxTotalGB', 'allowDeleteNotDownloaded', 'dailySummary'].includes(k)
          ) ||
          !Number.isInteger(v.deleteDownloadedAfterDays) ||
          v.deleteDownloadedAfterDays < 0 ||
          v.deleteDownloadedAfterDays > 36500 ||
          !Number.isFinite(v.maxTotalGB) ||
          v.maxTotalGB < 0 ||
          v.maxTotalGB > 1000000 ||
          typeof v.allowDeleteNotDownloaded !== 'boolean' ||
          typeof v.dailySummary !== 'boolean'
        )
          throw Error('Sozlamalar noto‘g‘ri');
        settings = v;
        write(settingsFile, settings);
        auth.audit(req, 'backup.settings.update', settings);
        json(res, 200, settings);
        return true;
      }
    }
    if (m) {
      const s = schedules.find(x => x.id === m[1]);
      if (!s) {
        json(res, 404, { error: 'Jadval topilmadi' });
        return true;
      }
      if (req.method === 'POST' && m[2]) {
        const job = await run(s, req, null);
        if (!job) {
          json(res, 409, { error: 'Backup boshlanmadi' });
          return true;
        }
        json(res, 200, { job });
        return true;
      }
      if (!m[2] && ['PUT', 'DELETE'].includes(req.method)) {
        if (!auth.requireSudo(req, res, json)) return true;
        if (req.method === 'DELETE') {
          schedules = schedules.filter(x => x !== s);
          pending.delete(s.id);
          save();
          auth.audit(req, 'backup.schedule.delete', { id: s.id });
          json(res, 200, { ok: true });
          return true;
        }
        const v = validateSchedule(await body(req));
        if (v.type === 'database') {
          const ts = await backups.targets(docker, lines);
          if (!ts.databases.some(x => x.name === v.target)) throw Error('Ma’lumotlar bazasi nomi topilmadi');
        }
        const timingChanged = ['type', 'target', 'frequency', 'everyHours', 'time', 'weekday', 'monthday'].some(
            k => s[k] !== v[k]
          ),
          wasEnabled = s.enabled;
        Object.assign(s, v);
        if (timingChanged)
          Object.assign(s, {
            createdAt: new Date(now()).toISOString(),
            dueAfter: null,
            lastRun: null,
            lastStatus: null,
            lastError: null,
            lastFile: null
          });
        else if (!wasEnabled && v.enabled) s.dueAfter = new Date(now()).toISOString();
        pending.delete(s.id);
        save();
        auth.audit(req, 'backup.schedule.update', { id: s.id, type: s.type, target: s.target });
        json(res, 200, { schedule: view(s) });
        return true;
      }
    }
    return false;
  }
  function runTick(startup = false) {
    if (!tickPromise)
      tickPromise = tick(startup).finally(() => {
        tickPromise = null;
      });
    return tickPromise;
  }
  function start() {
    if (timer) return;
    runTick(true).catch(e => console.error('Backup jadvali:', e.message));
    timer = setInterval(() => runTick().catch(e => console.error('Backup jadvali:', e.message)), 30000);
    timer.unref?.();
  }
  return {
    handle,
    start,
    tick,
    stop: () => {
      clearInterval(timer);
      timer = null;
    },
    drain: async () => {
      if (tickPromise) await tickPromise;
      await retentionQueue;
    }
  };
}
module.exports = { nextRun, keepLastSelection, retentionSelection, validateSchedule, createScheduler };
