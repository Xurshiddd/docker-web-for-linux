'use strict';
function parseBytes(input) {
  const m = String(input || '')
    .trim()
    .match(/^([\d.]+)\s*(B|kB|MB|GB|TB|KiB|MiB|GiB|TiB)$/i);
  if (!m) return 0;
  const units = {
    b: 1,
    kb: 1000,
    mb: 1e6,
    gb: 1e9,
    tb: 1e12,
    kib: 1024,
    mib: 1024 ** 2,
    gib: 1024 ** 3,
    tib: 1024 ** 4
  };
  return Number(m[1]) * units[m[2].toLowerCase()];
}
function createMonitor(docker, lines) {
  const history = [],
    events = [],
    instance = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let previous = null,
    sequence = 0,
    busy = false,
    lastError = null;
  function addEvent(type, c) {
    events.push({
      id: `${instance}-${++sequence}`,
      type,
      name: c.Names,
      containerId: c.ID,
      time: new Date().toISOString()
    });
    if (events.length > 200) events.shift();
  }
  async function sample() {
    if (busy) return;
    busy = true;
    try {
      const containers = lines(await docker(['ps', '-a', '--format', '{{json .}}'])).map(c => ({
        ...c,
        HealthStatus:
          c.HealthStatus ||
          (/\(unhealthy\)/i.test(c.Status || '') ? 'unhealthy' : /\(healthy\)/i.test(c.Status || '') ? 'healthy' : '')
      }));
      const current = new Map(containers.map(c => [c.ID, c]));
      if (previous) {
        for (const [id, c] of current) {
          const old = previous.get(id);
          if (!old) continue;
          if (old.State === 'running' && c.State !== 'running') addEvent('stopped', c);
          if (old.HealthStatus !== 'unhealthy' && c.HealthStatus === 'unhealthy') addEvent('unhealthy', c);
        }
      }
      previous = current;
      const stats = lines(await docker(['stats', '--no-stream', '--format', '{{json .}}']));
      const byId = Object.fromEntries(
        stats.map(s => [s.ID, { cpu: parseFloat(s.CPUPerc) || 0, ram: parseBytes(s.MemUsage?.split('/')[0]) }])
      );
      history.push({ time: new Date().toISOString(), containers: byId });
      if (history.length > 240) history.shift();
      lastError = null;
    } catch (e) {
      lastError = e.message;
    } finally {
      busy = false;
    }
  }
  return {
    sample,
    reset: () => {
      history.length = 0;
      events.length = 0;
      previous = null;
      lastError = null;
    },
    snapshot: () => ({ history, events, lastError, intervalSeconds: 15 })
  };
}
module.exports = { createMonitor, parseBytes };
