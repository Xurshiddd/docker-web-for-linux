'use strict';
const fs = require('fs').promises,
  path = require('path'),
  os = require('os');
const { hostExec } = require('./hostexec');
const read = p => fs.readFile(p, 'utf8');
function parseStat(s) {
  const out = {};
  for (const l of s.split('\n')) {
    const m = l.match(/^(cpu\d*)\s+(.+)/);
    if (m) {
      const a = m[2].trim().split(/\s+/).map(Number);
      out[m[1]] = { total: a.slice(0, 8).reduce((x, y) => x + y, 0), idle: (a[3] || 0) + (a[4] || 0) };
    }
  }
  return out;
}
function cpuDelta(a, b) {
  const out = {};
  for (const [k, v] of Object.entries(b)) {
    const old = a?.[k],
      d = v.total - (old?.total || 0);
    out[k] = old && d > 0 ? Math.max(0, Math.min(100, 100 * (1 - (v.idle - old.idle) / d))) : 0;
  }
  return out;
}
function parseMeminfo(s) {
  const v = {};
  for (const l of s.split('\n')) {
    const m = l.match(/^(\w+):\s+(\d+)/);
    if (m) v[m[1]] = Number(m[2]) * 1024;
  }
  const total = v.MemTotal || 0,
    available = v.MemAvailable ?? v.MemFree ?? 0,
    swapTotal = v.SwapTotal || 0;
  return {
    total,
    available,
    used: Math.max(0, total - available),
    cached: v.Cached || 0,
    swapTotal,
    swapUsed: Math.max(0, swapTotal - (v.SwapFree || 0))
  };
}
function parseNetDev(s) {
  const out = {};
  for (const l of s.split('\n')) {
    const m = l.match(/^\s*([^:]+):\s*(.*)/);
    if (!m) continue;
    const n = m[1].trim(),
      a = m[2].trim().split(/\s+/).map(Number);
    if (n === 'lo' || /^(veth|br-|docker)/.test(n) || a.length < 16) continue;
    out[n] = { rx: a[0], tx: a[8] };
  }
  return out;
}
function parseDiskstats(s) {
  const out = {};
  for (const l of s.split('\n')) {
    const a = l.trim().split(/\s+/);
    if (a.length >= 14 && /^(?:sd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+)$/.test(a[2]))
      out[a[2]] = { read: Number(a[5]) * 512, write: Number(a[9]) * 512 };
  }
  return out;
}
function rates(now, prev, seconds) {
  const out = {};
  for (const [name, v] of Object.entries(now)) {
    out[name] = {};
    for (const [k, n] of Object.entries(v))
      out[name][k] = prev?.[name] && seconds > 0 ? Math.max(0, (n - prev[name][k]) / seconds) : 0;
  }
  return out;
}
function parseMounts(s) {
  const seen = new Set(),
    out = [];
  for (const l of s.split('\n')) {
    const a = l.split(' ');
    if (!/^(ext[234]|xfs|btrfs|zfs|vfat|exfat|ntfs|f2fs)$/.test(a[2] || '')) continue;
    const un = x => x.replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8)));
    const device = un(a[0]),
      mount = un(a[1]);
    if (seen.has(device)) {
      if (mount === '/') {
        const i = out.findIndex(x => x.device === device);
        if (i >= 0) out[i] = { device, mount, fs: a[2] };
      }
      continue;
    }
    seen.add(device);
    out.push({ device, mount, fs: a[2] });
  }
  return out;
}
function parseCgroup(s) {
  return (
    (s.match(/(?:docker-([a-f0-9]{12,64})\.scope|\/docker\/([a-f0-9]{12,64})(?:\/|$))/m) || [])
      .slice(1)
      .find(Boolean)
      ?.slice(0, 12) || null
  );
}
function isLocal(addr) {
  return /^127\./.test(addr) || addr === '::1' || addr === '[::1]' || /^(?:::ffff:|0:0:0:0:0:ffff:)127\./i.test(addr);
}
function parseSs(s) {
  return s
    .split('\n')
    .map(l => {
      const a = l.trim().split(/\s+/);
      if (a.length < 5 || !/^\s*(tcp|udp)\b/.test(l)) return null;
      const match = a[4].match(/^(?:\[([^\]]+)\]|(.*)):(\d+)$/);
      if (!match) return null;
      const address = match[1] || match[2],
        proc = l.match(/\(\("([^"\n]+)",pid=(\d+)/);
      return {
        proto: a[0],
        address,
        port: Number(match[3]),
        process: proc?.[1] || null,
        pid: proc ? Number(proc[2]) : null,
        scope: isLocal(address) ? 'local' : 'public'
      };
    })
    .filter(Boolean);
}
function decodeAddress(hex, ipv6) {
  if (!ipv6)
    return (hex.match(/../g) || [])
      .reverse()
      .map(x => parseInt(x, 16))
      .join('.');
  const bytes = [];
  for (let i = 0; i < 32; i += 8)
    bytes.push(
      ...hex
        .slice(i, i + 8)
        .match(/../g)
        .reverse()
    );
  const groups = [];
  for (let i = 0; i < 16; i += 2) groups.push(parseInt(bytes[i] + bytes[i + 1], 16).toString(16));
  if (groups.every(x => x === '0')) return '::';
  if (groups.slice(0, 7).every(x => x === '0') && groups[7] === '1') return '::1';
  return groups.join(':');
}
function parseProcPorts(s, proto) {
  const ipv6 = proto.endsWith('6'),
    udp = proto.startsWith('udp');
  return s
    .split('\n')
    .slice(1)
    .map(l => {
      const a = l.trim().split(/\s+/);
      if (a.length < 4 || (!udp && a[3] !== '0A') || (udp && !/^0+:0000$/.test(a[2]))) return null;
      const [ip, p] = a[1].split(':');
      if (!ip || !p) return null;
      const address = decodeAddress(ip, ipv6);
      return {
        proto,
        address,
        port: parseInt(p, 16),
        process: null,
        pid: null,
        scope: isLocal(address) ? 'local' : 'public'
      };
    })
    .filter(Boolean);
}
function downsample(points, ms = 600000) {
  const buckets = new Map();
  for (const p of points) {
    const t = Math.floor(new Date(p.time).getTime() / ms) * ms;
    if (!Number.isFinite(t)) continue;
    if (!buckets.has(t)) buckets.set(t, []);
    buckets.get(t).push(p);
  }
  return [...buckets].sort((a, b) => a[0] - b[0]).map(([t, rows]) => average(rows, t));
}
function average(rows, time = Date.now()) {
  const out = { time };
  for (const k of ['cpu', 'mem', 'disk', 'rx', 'tx', 'read', 'write', 'load1', 'temp']) {
    const vals = rows.map(p => p[k]).filter(Number.isFinite);
    out[k] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }
  return out;
}
async function temperatures() {
  const values = [];
  try {
    for (const dir of await fs.readdir('/sys/class/hwmon')) {
      const base = '/sys/class/hwmon/' + dir,
        name = (await read(base + '/name').catch(() => dir)).trim();
      for (const file of await fs.readdir(base)) {
        const m = file.match(/^(temp\d+)_input$/);
        if (!m) continue;
        const value = Number((await read(base + '/' + file)).trim()) / 1000;
        if (Number.isFinite(value))
          values.push({ name, label: (await read(base + '/' + m[1] + '_label').catch(() => m[1])).trim(), value });
      }
    }
  } catch {}
  try {
    for (const dir of await fs.readdir('/sys/class/thermal'))
      if (/^thermal_zone\d+$/.test(dir)) {
        const base = '/sys/class/thermal/' + dir,
          value = Number((await read(base + '/temp')).trim()) / 1000;
        if (Number.isFinite(value))
          values.push({ name: dir, label: (await read(base + '/type').catch(() => dir)).trim(), value });
      }
  } catch {}
  return { values, max: values.length ? Math.max(...values.map(x => x.value)) : null };
}
async function disks() {
  const mounts = parseMounts(await read('/proc/mounts'));
  return (
    await Promise.all(
      mounts.map(async m => {
        try {
          const s = await fs.statfs(m.mount),
            total = s.blocks * s.bsize,
            free = s.bavail * s.bsize,
            used = (s.blocks - s.bfree) * s.bsize;
          return {
            ...m,
            total,
            free,
            used,
            percent: total ? (used / total) * 100 : 0,
            inodes: s.files ? (100 * (s.files - s.ffree)) / s.files : null
          };
        } catch {
          return null;
        }
      })
    )
  ).filter(Boolean);
}
function createSampler(dataDir) {
  const dir = path.join(dataDir, 'metrics');
  let current = null,
    previous = null,
    history = [],
    minutes = [],
    lastMinute = -1,
    lastCleanup = 0,
    running = false;
  async function load() {
    await fs.mkdir(dir, { recursive: true });
    const cutoff = Date.now() - 86400000;
    minutes = await readFiles(cutoff);
  }
  async function readFiles(cutoff) {
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      return [];
    }
    const rows = [];
    for (const f of files.filter(x => /^\d{4}-\d\d-\d\d\.jsonl$/.test(x)).sort()) {
      if (Date.parse(f.slice(0, 10) + 'T00:00:00Z') + 86400000 < cutoff) continue;
      for (const l of (await read(path.join(dir, f)).catch(() => '')).split('\n')) {
        try {
          const p = JSON.parse(l);
          if (Number.isFinite(p.time) && p.time >= cutoff) rows.push(p);
        } catch {}
      }
    }
    return rows.sort((a, b) => a.time - b.time);
  }
  async function sample() {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      const [stat, mem, net, disk, loadavg, uptime, mounts, temp, release] = await Promise.all([
        read('/proc/stat'),
        read('/proc/meminfo'),
        read('/proc/net/dev'),
        read('/proc/diskstats'),
        read('/proc/loadavg'),
        read('/proc/uptime'),
        disks(),
        temperatures(),
        read('/etc/os-release').catch(() => '')
      ]);
      const raw = { stat: parseStat(stat), net: parseNetDev(net), disk: parseDiskstats(disk), time: now };
      const sec = previous ? (now - previous.time) / 1000 : 0,
        cpus = cpuDelta(previous?.stat, raw.stat),
        network = rates(raw.net, previous?.net, sec),
        io = rates(raw.disk, previous?.disk, sec);
      previous = raw;
      const sum = (obj, key) => Object.values(obj).reduce((a, v) => a + (v[key] || 0), 0),
        memory = parseMeminfo(mem),
        root = mounts.find(x => x.mount === '/');
      current = {
        time: now,
        cpu: {
          percent: cpus.cpu || 0,
          cores: Object.entries(cpus)
            .filter(([k]) => k !== 'cpu')
            .map(([name, percent]) => ({ name, percent })),
          model: os.cpus()[0]?.model || '',
          count: os.cpus().length
        },
        load: loadavg.split(/\s+/).slice(0, 3).map(Number),
        uptime: Number(uptime.split(' ')[0]),
        hostname: os.hostname(),
        kernel: os.release(),
        distro: (release.match(/^PRETTY_NAME=(.*)$/m)?.[1] || '').replace(/^['"]|['"]$/g, ''),
        memory,
        disks: mounts,
        network: { interfaces: network, rx: sum(network, 'rx'), tx: sum(network, 'tx') },
        diskIO: { devices: io, read: sum(io, 'read'), write: sum(io, 'write') },
        temperature: temp
      };
      const point = {
        time: now,
        cpu: current.cpu.percent,
        mem: memory.total ? (100 * memory.used) / memory.total : 0,
        disk: root?.percent ?? null,
        rx: current.network.rx,
        tx: current.network.tx,
        read: current.diskIO.read,
        write: current.diskIO.write,
        load1: current.load[0],
        temp: temp.max
      };
      history.push(point);
      history = history.slice(-240);
      const minute = Math.floor(now / 60000);
      if (lastMinute !== -1 && minute !== lastMinute) {
        const p = average(
          history.filter(x => Math.floor(x.time / 60000) === lastMinute),
          lastMinute * 60000
        );
        await fs.mkdir(dir, { recursive: true });
        await fs.appendFile(
          path.join(dir, new Date(p.time).toISOString().slice(0, 10) + '.jsonl'),
          JSON.stringify(p) + '\n',
          { mode: 0o600 }
        );
        minutes.push(p);
        minutes = minutes.filter(x => x.time >= now - 86400000);
      }
      lastMinute = minute;
      if (now - lastCleanup > 86400000) {
        lastCleanup = now;
        for (const f of await fs.readdir(dir))
          if (
            /^\d{4}-\d\d-\d\d\.jsonl$/.test(f) &&
            Date.parse(f.slice(0, 10) + 'T00:00:00Z') + 86400000 < now - 7 * 86400000
          )
            await fs.unlink(path.join(dir, f));
      }
    } finally {
      running = false;
    }
  }
  return {
    load,
    sample,
    snapshot: () => current,
    history: async range =>
      range === '1h' ? history : range === '24h' ? minutes : downsample(await readFiles(Date.now() - 7 * 86400000))
  };
}
async function processSnapshot() {
  const [dirs, stat, passwd] = await Promise.all([
    fs.readdir('/proc'),
    read('/proc/stat'),
    read('/etc/passwd').catch(() => '')
  ]);
  const users = Object.fromEntries(
    passwd
      .split('\n')
      .map(l => l.split(':'))
      .filter(a => a.length > 2)
      .map(a => [a[2], a[0]])
  );
  const rows = (
    await Promise.all(
      dirs
        .filter(x => /^\d+$/.test(x))
        .map(async pid => {
          try {
            const base = '/proc/' + pid;
            const [st, status, cmd, cgroup] = await Promise.all([
              read(base + '/stat'),
              read(base + '/status'),
              read(base + '/cmdline').catch(() => ''),
              read(base + '/cgroup').catch(() => '')
            ]);
            const fields = st.slice(st.lastIndexOf(')') + 2).split(' '),
              uid = status.match(/^Uid:\s+(\d+)/m)?.[1];
            return {
              pid: Number(pid),
              name: status.match(/^Name:\s*(.*)/m)?.[1] || '',
              user: users[uid] || uid || '?',
              rss: Number(status.match(/^VmRSS:\s*(\d+)/m)?.[1] || 0) * 1024,
              cmd: cmd.replace(/\0/g, ' ').trim(),
              container: parseCgroup(cgroup),
              ticks: Number(fields[11]) + Number(fields[12]),
              start: fields[19]
            };
          } catch {
            return null;
          }
        })
    )
  ).filter(Boolean);
  return { total: parseStat(stat).cpu.total, rows };
}
async function processes(sort = 'cpu', limit = 60) {
  const a = await processSnapshot();
  await new Promise(r => setTimeout(r, 700));
  const b = await processSnapshot(),
    old = new Map(a.rows.map(p => [p.pid, p]));
  return b.rows
    .map(p => {
      const prev = old.get(p.pid),
        delta = b.total - a.total;
      return {
        ...p,
        cpu: prev && prev.start === p.start && delta > 0 ? Math.max(0, (100 * (p.ticks - prev.ticks)) / delta) : 0
      };
    })
    .sort((x, y) => (sort === 'mem' ? y.rss - x.rss : y.cpu - x.cpu))
    .slice(0, limit);
}
async function ports() {
  try {
    return parseSs((await hostExec(['ss', '-H', '-ltnup'])).stdout);
  } catch {
    return (
      await Promise.all(
        ['tcp', 'tcp6', 'udp', 'udp6'].map(async p => parseProcPorts(await read('/proc/net/' + p).catch(() => ''), p))
      )
    ).flat();
  }
}
module.exports = {
  parseStat,
  cpuDelta,
  parseMeminfo,
  parseNetDev,
  parseDiskstats,
  parseMounts,
  parseSs,
  parseProcPorts,
  parseCgroup,
  downsample,
  rates,
  createSampler,
  processes,
  ports
};
