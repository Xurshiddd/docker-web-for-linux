const currentUserPromise = fetch('/api/auth/me').then(r =>
  r.ok ? r.json() : Promise.reject(Error('Hisob aniqlanmadi'))
);
const adminOnly = run =>
  currentUserPromise.then(
    user => (user.role === 'admin' ? run() : undefined),
    () => undefined
  );
fetch('/api/health')
  .then(r => (r.ok ? r.json() : Promise.reject()))
  .then(d => {
    document.getElementById('footer-version').textContent = 'v' + d.version;
  })
  .catch(() => {});
const iconPaths = {
  home: '<path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M9 21v-7h6v7"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  box: '<path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 6"/>',
  network:
    '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5M5 17v-3h14v3"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  memory:
    '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4m4-4v4m4-4v4m4-4v4M6 17v2m4-2v2m4-2v2m4-2v2"/>',
  server:
    '<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
  shield: '<path d="M12 3 20 6v5c0 5-3 8-8 10-5-2-8-5-8-10V6z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9M10 21h4"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/><circle cx="12" cy="12" r="8"/>',
  moon: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5M5 9a7 7 0 0 1 12-3l3 6M4 12l3 6a7 7 0 0 0 12-3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4z"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  restart: '<path d="M20 7v5h-5M4 17v-5h5M5 9a7 7 0 0 1 12-3l3 6M4 12l3 6a7 7 0 0 0 12-3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m5 0h5"/>',
  logs: '<path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h6"/>',
  'external-link': '<path d="M13 5h6v6M19 5l-9 9M19 14v5H5V5h5"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
  logout: '<path d="M10 4H4v16h6m4-4 4-4-4-4m4 4H8"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  alert: '<path d="m12 3 10 18H2zM12 9v5m0 3h.01"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
function icon(name) {
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || ''}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => {
  el.innerHTML = icon(el.dataset.icon);
});
for (const [id, name] of Object.entries({
  'menu-open': 'menu',
  refresh: 'refresh',
  'notifications-open': 'bell',
  'context-open': 'server',
  'settings-open': 'settings',
  logout: 'logout'
})) {
  const el = document.getElementById(id);
  el.insertAdjacentHTML('afterbegin', icon(name));
}
let initialLoading = true;
document.querySelector('.stats').classList.add('is-loading');
let savedFavorites = [];
try {
  savedFavorites = JSON.parse(localStorage.getItem('docker-favorites') || '[]');
} catch {}
const favoriteProjects = new Set(Array.isArray(savedFavorites) ? savedFavorites : []);
let backupInfo = { disk: {}, jobs: [] },
  backupTimer = null,
  backupTab = 'files',
  backupSchedules = [],
  backupSettings = null;
const selectedBackups = new Set(),
  knownJobs = new Map();
let data = { containers: [], images: [], volumes: [], projects: [], networks: [], backups: [] },
  tab = 'overview',
  busy = false,
  page = 1;
const expandedProjects = new Set(),
  selectedContainers = new Set();
let latestStats = [],
  storage = { images: [], volumes: [] };
const selectedStorage = { images: new Set(), volumes: new Set() };
function getProject(c) {
  return (c.Labels || '')
    .split(',')
    .find(x => x.startsWith('com.docker.compose.project='))
    ?.slice('com.docker.compose.project='.length);
}
function collectProjects(containers) {
  const groups = new Map();
  for (const c of containers) {
    const name = getProject(c);
    if (!name) continue;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(c);
  }
  return [...groups].map(([name, containers]) => ({ name, containers })).sort((a, b) => a.name.localeCompare(b.name));
}
const $ = id => document.getElementById(id),
  esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
function bytes(value) {
  const m = String(value || '')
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
  return Number(m[1]) * (units[m[2].toLowerCase()] || 0);
}
function readableBytes(n) {
  return n >= 1024 ** 3
    ? (n / 1024 ** 3).toFixed(2) + ' GiB'
    : n >= 1024 ** 2
      ? (n / 1024 ** 2).toFixed(1) + ' MiB'
      : n >= 1024
        ? (n / 1024).toFixed(1) + ' KiB'
        : n + ' B';
}
function statFor(c) {
  return latestStats.find(st => st.ID === c.ID || st.ID?.startsWith(c.ID) || c.ID.startsWith(st.ID));
}
function projectUsage(project) {
  return project.containers.reduce(
    (a, c) => {
      const st = statFor(c);
      a.cpu += parseFloat(st?.CPUPerc) || 0;
      a.ram += bytes(st?.MemUsage?.split('/')[0]);
      return a;
    },
    { cpu: 0, ram: 0 }
  );
}
function problem(c) {
  return c.HealthStatus === 'unhealthy' || c.State === 'restarting';
}
function renderPorts(c) {
  const raw = c.Ports || '';
  const links = [...raw.matchAll(/(?:\[::\]|[\d.]+|localhost):([0-9]+)->([0-9]+)\/tcp/g)].map(m => Number(m[1]));
  const unique = [...new Set(links)];
  const published = unique
    .map(
      p =>
        `<a class="port-link" href="http://${location.hostname}:${p}" target="_blank" rel="noopener noreferrer" title="HTTP orqali brauzerda ochish">${p} ${icon('external-link')}</a>`
    )
    .join(' ');
  const host = (c.Networks || '').split(',').includes('host');
  const label =
    published ||
    (host
      ? '<span class="port-hint">Host tarmoq</span>'
      : raw
        ? `<span class="port-hint">${esc(raw)}</span>`
        : '<span class="port-hint">Port ko‘rsatilmagan</span>');
  return `${label} <button type="button" class="port-open" data-open-port="${esc(c.ID)}" title="Port ochish" aria-label="Port ochish">${icon('external-link')}</button>`;
}
function openPort(id) {
  const c = data.containers.find(x => x.ID === id);
  $('modal-title').textContent = 'Portni brauzerda ochish';
  $('modal-body').innerHTML =
    `<p class="modal-help">${esc(c?.Names || id)} uchun HTTP port raqamini kiriting. Host tarmoqda Docker port raqamini avtomatik ko‘rsatmasligi mumkin.</p><input id="manual-port" class="modal-input" type="number" min="1" max="65535" placeholder="Masalan: 3003"><button type="button" id="manual-port-open" class="primary">Brauzerda ochish ${icon('external-link')}</button>`;
  if (!$('modal').open) $('modal').showModal();
  $('manual-port-open').onclick = () => {
    const port = Number($('manual-port').value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      notify('1 dan 65535 gacha port kiriting');
      return;
    }
    window.open(`http://${location.hostname}:${port}`, '_blank', 'noopener,noreferrer');
  };
}
async function api(url, options, retry = true) {
  const r = await fetch(url, options);
  const d = await r.json();
  if (r.status === 403 && d.sudo && retry) {
    await requestSudo();
    return api(url, options, false);
  }
  if (r.status === 401) {
    location.href = '/login';
    throw Error('Avval tizimga kiring');
  }
  if (!r.ok) throw Error(d.error || 'Xatolik yuz berdi');
  return d;
}
function notify(text, type = 'info') {
  const stack = $('toast'),
    item = document.createElement('div'),
    label = document.createElement('span'),
    close = document.createElement('button');
  item.className = 'toast-item ' + type;
  label.textContent = text;
  close.type = 'button';
  close.innerHTML = icon('x');
  close.setAttribute('aria-label', 'Yopish');
  close.onclick = () => item.remove();
  item.append(label, close);
  stack.append(item);
  while (stack.children.length > 4) stack.firstElementChild.remove();
  setTimeout(() => item.remove(), type === 'error' ? 6000 : 3500);
}
function confirmDialog(message, { title = 'Tasdiqlash', confirmText = 'Tasdiqlash', danger = false } = {}) {
  return new Promise(resolve => {
    const dialog = $('confirm-modal'),
      accept = $('confirm-accept');
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    accept.textContent = confirmText;
    accept.classList.toggle('confirm-danger', danger);
    dialog.returnValue = 'cancel';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
    (danger ? $('confirm-cancel') : accept).focus();
  });
}
function loading(button, on) {
  if (!button) return;
  if (on) {
    button.disabled = true;
    button.insertAdjacentHTML('afterbegin', '<span class="spinner" aria-hidden="true"></span>');
  } else {
    button.disabled = false;
    button.querySelector('.spinner')?.remove();
  }
}
async function withLoading(button, work) {
  loading(button, true);
  try {
    return await work();
  } finally {
    loading(button, false);
  }
}
async function refresh() {
  if (busy) return;
  busy = true;
  try {
    const user = await currentUserPromise;
    const status = await api('/api/status');
    const networks = user.role === 'admin' ? (await api('/api/v2/networks')).networks : [];
    data = { ...status, networks, projects: collectProjects(status.containers), backups: data.backups || [] };
    const context = user.role === 'admin' ? await api('/api/v2/contexts') : { selected: '—' };
    for (const id of ['brand-host', 'workspace-host', 'footer-host']) $(id).textContent = data.info.Name || '—';
    for (const id of ['workspace-context', 'header-context']) $(id).textContent = context.selected;
    if (user.role === 'admin') await loadBackups(false);
    $('error').hidden = true;
    $('engine-dot').classList.remove('off');
    $('engine-label').textContent = 'Docker ishlayapti';
    $('engine-version').textContent = 'Docker ' + (data.info.ServerVersion || 'Engine');
    initialLoading = false;
    document.querySelector('.stats').classList.remove('is-loading');
    render();
  } catch (e) {
    $('engine-dot').classList.add('off');
    $('engine-label').textContent = 'Docker ulanmagan';
    $('error').hidden = false;
    $('error').textContent = 'Docker bilan bog‘lanib bo‘lmadi: ' + e.message;
    initialLoading = false;
    document.querySelector('.stats').classList.remove('is-loading');
    render();
  } finally {
    busy = false;
  }
}
function render() {
  $('files-page').hidden = tab !== 'files';
  if (tab === 'files') {
    for (const id of [
      'compose-open',
      'container-open',
      'pull-open',
      'network-create',
      'backup-create',
      'host-terminal-open',
      'overview-server',
      'server-page',
      'manage-page',
      'security-page',
      'alerts-page',
      'backup-page',
      'nginx-page'
    ])
      $(id).hidden = true;
    for (const selector of ['.stats', '.monitor-panel', '.overview-cards', '.list-panel'])
      document.querySelector(selector).hidden = true;
    $('crumb').textContent = $('title').textContent = 'Fayllar';
    $('subtitle').textContent = 'Host fayllarini ko‘rish va boshqarish.';
    return;
  }
  $('nginx-page').hidden = tab !== 'nginx';
  if (tab === 'nginx') {
    for (const id of [
      'compose-open',
      'container-open',
      'pull-open',
      'network-create',
      'backup-create',
      'host-terminal-open'
    ])
      $(id).hidden = true;
    for (const selector of ['.stats', '.monitor-panel', '.overview-cards', '.list-panel'])
      document.querySelector(selector).hidden = true;
    for (const id of ['overview-server', 'server-page', 'manage-page', 'security-page', 'alerts-page', 'backup-page'])
      $(id).hidden = true;
    $('crumb').textContent = $('title').textContent = 'Nginx';
    $('subtitle').textContent = 'Virtual hostlarni boshqarish';
    return;
  }
  $('backup-page').hidden = tab !== 'backups';
  if (tab === 'backups') {
    renderBackupPage();
    if (backupTab !== 'files') {
      for (const id of [
        'compose-open',
        'container-open',
        'pull-open',
        'network-create',
        'backup-create',
        'host-terminal-open'
      ])
        $(id).hidden = true;
      for (const selector of ['.stats', '.monitor-panel', '.overview-cards', '.list-panel'])
        document.querySelector(selector).hidden = true;
      $('overview-server').hidden = true;
      $('server-page').hidden = true;
      $('manage-page').hidden = true;
      $('alerts-page').hidden = true;
      $('security-page').hidden = true;
      $('crumb').textContent = $('title').textContent = 'Backuplar';
      $('subtitle').textContent = 'Serverdagi backup fayllarini boshqaring.';
      return;
    }
  }
  $('alerts-page').hidden = tab !== 'alerts';
  $('security-page').hidden = tab !== 'security';
  if (tab === 'alerts') {
    for (const id of [
      'compose-open',
      'container-open',
      'pull-open',
      'network-create',
      'backup-create',
      'host-terminal-open'
    ])
      $(id).hidden = true;
    for (const selector of ['.stats', '.monitor-panel', '.overview-cards', '.list-panel'])
      document.querySelector(selector).hidden = true;
    $('overview-server').hidden = true;
    $('server-page').hidden = true;
    $('manage-page').hidden = true;
    $('crumb').textContent = $('title').textContent = 'Ogohlantirishlar';
    $('subtitle').textContent = '';
    return;
  }
  if (tab === 'security') {
    for (const id of [
      'compose-open',
      'container-open',
      'pull-open',
      'network-create',
      'backup-create',
      'host-terminal-open'
    ])
      $(id).hidden = true;
    for (const selector of ['.stats', '.monitor-panel', '.overview-cards', '.list-panel'])
      document.querySelector(selector).hidden = true;
    $('overview-server').hidden = true;
    $('server-page').hidden = true;
    $('manage-page').hidden = true;
    $('crumb').textContent = $('title').textContent = 'Xavfsizlik';
    $('subtitle').textContent = '';
    return;
  }
  $('manage-page').hidden = !['services', 'journal'].includes(tab);
  $('host-terminal-open').hidden = tab !== 'server';
  if (['services', 'journal'].includes(tab)) {
    document.querySelector('.stats').hidden = true;
    document.querySelector('.monitor-panel').hidden = true;
    document.querySelector('.overview-cards').hidden = true;
    document.querySelector('.list-panel').hidden = true;
    $('overview-server').hidden = true;
    $('server-page').hidden = true;
    for (const id of ['compose-open', 'container-open', 'pull-open', 'network-create', 'backup-create'])
      $(id).hidden = true;
    $('crumb').textContent = $('title').textContent = tab === 'services' ? 'Xizmatlar' : 'Loglar';
    $('subtitle').textContent = '';
    return;
  }
  if (tab === 'server') {
    for (const id of ['compose-open', 'container-open', 'pull-open', 'network-create', 'backup-create'])
      $(id).hidden = true;
    document.querySelector('.stats').hidden = true;
    document.querySelector('.monitor-panel').hidden = true;
    document.querySelector('.overview-cards').hidden = true;
    document.querySelector('.list-panel').hidden = true;
    $('overview-server').hidden = true;
    $('server-page').hidden = false;
    $('crumb').textContent = $('title').textContent = 'Server';
    $('subtitle').textContent = 'Server resurslari va holati.';
    return;
  }
  $('server-page').hidden = true;
  $('overview-server').hidden = tab !== 'overview';
  if (initialLoading) {
    if (tab === 'overview') {
      document.querySelector('.stats').hidden = false;
      document.querySelector('.monitor-panel').hidden = false;
      document.querySelector('.overview-cards').hidden = false;
      document.querySelector('.list-panel').hidden = true;
    } else {
      document.querySelector('.stats').hidden = true;
      document.querySelector('.monitor-panel').hidden = true;
      document.querySelector('.overview-cards').hidden = true;
      document.querySelector('.list-panel').hidden = false;
      $('empty').hidden = true;
      $('tbody').innerHTML = Array.from(
        { length: 5 },
        () => '<tr><td colspan="6"><div class="skeleton skeleton-row"></div></td></tr>'
      ).join('');
    }
    return;
  }
  let running = data.containers.filter(c => c.State === 'running').length;
  $('total').textContent = data.containers.length;
  $('running').textContent = running;
  $('stopped').textContent = data.containers.length - running;
  $('images-count').textContent = data.images.length;
  renderResources();
  for (const t of ['projects', 'containers', 'images', 'volumes', 'networks', 'backups'])
    $('nav-' + t).textContent = data[t].length;
  let titles = {
    overview: ['Umumiy', 'Docker muhiti va resurslar holati.', '', ''],
    backups: [
      'Backuplar',
      'Serverdagi backup fayllarini boshqaring.',
      'Backuplar',
      'Fayllarni yuklab oling va boshqaring.'
    ],
    networks: [
      'Networks',
      'Docker tarmoqlarini boshqaring.',
      'Tarmoqlar',
      'Tarmoqni tekshiring va konteynerlarni ulang.'
    ],
    projects: [
      'Loyihalar',
      'Docker Compose loyihalari va ularning konteynerlarini boshqaring.',
      'Compose loyihalar',
      'Loyihani ochib, konteynerlarini ko‘ring.'
    ],
    containers: [
      'Containers',
      'Barcha konteynerlaringizni bir joyda boshqaring.',
      'Konteynerlar',
      'Konteynerlarni ko‘ring va boshqaring.'
    ],
    images: ['Images', 'Docker image’laringizni ko‘ring va boshqaring.', 'Image’lar', 'Mahalliy image’lar ro‘yxati.'],
    volumes: [
      'Volumes',
      'Docker volume’laringizni ko‘ring va boshqaring.',
      'Volume’lar',
      'Mahalliy volume’lar ro‘yxati.'
    ]
  };
  let t = titles[tab];
  $('crumb').textContent = $('title').textContent = t[0];
  $('subtitle').textContent = t[1];
  const overview = tab === 'overview';
  document.querySelector('.stats').hidden = overview === false;
  document.querySelector('.monitor-panel').hidden = !overview;
  document.querySelector('.overview-cards').hidden = !overview;
  document.querySelector('.list-panel').hidden = overview;
  for (const id of ['compose-open', 'container-open']) $(id).hidden = !['projects', 'containers'].includes(tab);
  $('pull-open').hidden = tab !== 'images';
  $('network-create').hidden = tab !== 'networks';
  $('backup-create').hidden = tab !== 'backups';
  if (overview) {
    renderOverview();
    drawMonitoring();
    return;
  }
  $('list-count').textContent = data[tab].length + ' ta element';
  let query = $('search').value.toLowerCase();
  let items = data[tab].filter(x => JSON.stringify(x).toLowerCase().includes(query));
  const filter = $('filter').value;
  if (tab === 'backups' && filter !== 'all')
    items = items.filter(x =>
      filter === 'downloaded' ? !!x.downloaded : filter === 'server' ? !x.downloaded : x.type === filter
    );
  if (tab === 'projects' && filter !== 'all')
    items = items.filter(x =>
      filter === 'problem'
        ? x.containers.some(problem)
        : filter === 'running'
          ? x.containers.some(c => c.State === 'running')
          : x.containers.every(c => c.State !== 'running')
    );
  if (tab === 'projects' && $('sort').value !== 'name')
    items.sort((a, b) => projectUsage(b)[$('sort').value] - projectUsage(a)[$('sort').value]);
  if (tab === 'containers' && filter !== 'all')
    items = items.filter(x =>
      filter === 'problem' ? problem(x) : filter === 'running' ? x.State === 'running' : x.State !== 'running'
    );
  if (tab === 'images' && filter === 'unused')
    items = items.filter(x =>
      storage.images.some(i => i.id.replace(/^sha256:/, '').startsWith(x.ID.replace(/^sha256:/, '')) && i.unused)
    );
  if (tab === 'images' && filter === 'dangling')
    items = items.filter(x => x.Repository === '<none>' || x.Tag === '<none>');
  if (tab === 'images' && filter === 'tagged')
    items = items.filter(x => x.Repository !== '<none>' && x.Tag !== '<none>');
  if (tab === 'volumes' && filter !== 'all')
    items = items.filter(x => (filter === 'unused' ? x.Unused : x.Driver === filter));
  if (tab === 'projects')
    items.sort((a, b) => Number(favoriteProjects.has(b.name)) - Number(favoriteProjects.has(a.name)));
  const count = items.length,
    size = Number($('page-size').value),
    pages = Math.max(1, Math.ceil(count / size));
  page = Math.min(page, pages);
  const start = (page - 1) * size;
  items = items.slice(start, start + size);
  $('footer-count').textContent = count ? `${start + 1}–${start + items.length} / ${count} ta element` : '0 ta element';
  $('page-info').textContent = `${page} / ${pages}`;
  $('prev-page').disabled = page <= 1;
  $('next-page').disabled = page >= pages;
  $('empty').hidden = count > 0;
  renderEmpty(query, filter);
  renderBulk();
  let heads = {
    backups: ['FAYL / TUR', 'HAJM', 'YARATILGAN', 'HOLAT', 'AMALLAR'],
    networks: ['NOMI / ID', 'DRIVER', 'SCOPE', 'AMALLAR'],
    projects: ['LOYIHA / KONTEYNER', 'HOLAT', 'IMAGE', 'PORTLAR', 'AMALLAR'],
    containers: ['NAME / ID', 'STATUS', 'IMAGE', 'PORTS', 'ACTIONS'],
    images: ['REPOSITORY / ID', 'TAG', 'SIZE', 'CREATED', 'ACTIONS'],
    volumes: ['NAME', 'DRIVER', 'HAJM / SCOPE', 'ACTIONS']
  };
  document.querySelector('.list-panel .table-wrap table').className = ['containers', 'projects'].includes(tab)
    ? 'resource-table ' + tab + '-table'
    : '';
  $('thead').innerHTML =
    '<tr>' +
    heads[tab]
      .map(
        (x, i) =>
          '<th>' +
          (tab === 'backups' && i === 0
            ? `<input type="checkbox" id="backup-select-all" aria-label="Sahifadagi barcha fayllarni tanlash" ${items.length && items.every(x => selectedBackups.has(x.name)) ? 'checked' : ''}> `
            : '') +
          x +
          '</th>'
      )
      .join('') +
    '</tr>';
  const button = (id, action, label, danger = false) =>
    `<button class="action icon-action ${danger ? 'danger' : ''}" data-id="${esc(id)}" data-action="${action}" title="${label}" aria-label="${label}">${icon({ start: 'play', stop: 'stop', restart: 'restart', logs: 'logs', terminal: 'terminal', remove: 'trash' }[action])}</button>`;
  $('tbody').innerHTML = items
    .map(x => {
      if (tab === 'backups')
        return `<tr><td><input type="checkbox" data-backup-select="${esc(x.name)}" ${selectedBackups.has(x.name) ? 'checked' : ''}> <strong>${esc(x.name)}</strong><br>${esc(x.type)}</td><td>${readableBytes(x.size)}</td><td>${esc(fmtDate(x.created))}</td><td>${x.downloaded ? 'Yuklab olingan' : 'Faqat serverda'}</td><td><a class="action" href="/api/backups/file/${encodeURIComponent(x.name)}" download>Yuklab olish</a> ${x.type !== 'project' ? `<button class="action" data-backup-restore="${esc(x.name)}">Tiklash</button>` : ''} <button class="action" data-offsite-upload="${esc(x.name)}">Tashqariga yuborish</button> <button class="action danger" data-backup-delete="${esc(x.name)}">O‘chirish</button></td></tr>`;
      if (tab === 'networks')
        return `<tr><td><div class="name-cell"><span class="item-icon">${icon('network')}</span><div><strong>${esc(x.Name)}</strong><br>${esc(x.ID)}</div></div></td><td>${esc(x.Driver)}</td><td>${esc(x.Scope)}</td><td><div class="actions"><button class="action" data-network="${esc(x.ID)}">Tafsilotlar</button><button class="action danger" data-network-remove="${esc(x.ID)}">O‘chirish</button></div></td></tr>`;
      if (tab === 'projects') {
        const running = x.containers.filter(c => c.State === 'running').length,
          problemCount = x.containers.filter(problem).length,
          usage = projectUsage(x),
          open = expandedProjects.has(x.name);
        const childRows = open
          ? x.containers
              .map(c => {
                const on = c.State === 'running';
                return `<tr class="project-child"><td><div class="name-cell"><span class="tree-line">↳</span><div><button class="details-link" data-details="${esc(c.ID)}">${esc(c.Names)}</button><br>${esc(c.ID)}</div></div></td><td><span class="tag ${problem(c) ? 'problem' : on ? '' : 'stopped'}"><i class="dot"></i>${esc(c.Status)}</span></td><td class="image-cell" title="${esc(c.Image)}"><span>${esc(c.Image)}</span></td><td class="ports-cell">${renderPorts(c)}</td><td><div class="actions">${button(c.ID, on ? 'stop' : 'start', on ? 'To‘xtatish' : 'Ishga tushirish')}${button(c.ID, 'restart', 'Qayta ishga tushirish')}${button(c.ID, 'logs', 'Loglar')}${on ? button(c.ID, 'terminal', 'Terminal') : ''}</div></td></tr>`;
              })
              .join('')
          : '';
        return `<tr class="project-row"><td><div class="project-heading"><button type="button" class="favorite ${favoriteProjects.has(x.name) ? 'active' : ''}" data-favorite="${esc(x.name)}" aria-label="${favoriteProjects.has(x.name) ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga qo‘shish'}" title="${favoriteProjects.has(x.name) ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga qo‘shish'}">${favoriteProjects.has(x.name) ? '★' : '☆'}</button><button class="project-expand" data-project="${esc(x.name)}" aria-expanded="${open}">${icon('chevron-down')} <span class="project-icon">${icon('layers')}</span> <strong>${esc(x.name)}</strong></button></div></td><td><span class="tag ${problemCount ? 'problem' : running ? '' : 'stopped'}"><i class="dot"></i>${problemCount ? 'Muammo: ' + problemCount : running === x.containers.length ? 'Hammasi ishlayapti' : running ? 'Qisman ishlayapti' : 'To‘xtagan'} · ${running}/${x.containers.length}</span></td><td colspan="2">${x.containers.length} ta konteyner · CPU ${usage.cpu.toFixed(1)}% · RAM ${readableBytes(usage.ram)}</td><td><div class="actions"><button class="action icon-action" data-project-backup="${esc(x.name)}" title="Backup" aria-label="Backup">${icon('download')}</button><button class="action icon-action" data-compose-edit="${esc(x.name)}" title="YAML" aria-label="YAML">${icon('terminal')}</button><button class="action icon-action" data-project-logs="${esc(x.name)}" title="Loglar" aria-label="Loglar">${icon('logs')}</button><button class="action icon-action" data-project-action="start" data-project="${esc(x.name)}" title="Ishga tushirish" aria-label="Ishga tushirish">${icon('play')}</button><button class="action icon-action" data-project-action="stop" data-project="${esc(x.name)}" title="To‘xtatish" aria-label="To‘xtatish">${icon('stop')}</button><button class="action icon-action" data-project-action="restart" data-project="${esc(x.name)}" title="Qayta ishga tushirish" aria-label="Qayta ishga tushirish">${icon('restart')}</button></div></td></tr>${childRows}`;
      }
      if (tab === 'containers') {
        let on = x.State === 'running',
          id = x.ID;
        return `<tr><td><div class="name-cell"><input type="checkbox" class="container-select" data-select="${esc(id)}" ${selectedContainers.has(id) ? 'checked' : ''} aria-label="Konteynerni tanlash"><span class="item-icon">${icon('box')}</span><div><button class="details-link" data-details="${esc(id)}">${esc(x.Names)}</button><br>${esc(id)}</div></div></td><td><span class="tag ${problem(x) ? 'problem' : on ? '' : 'stopped'}"><i class="dot"></i>${esc(x.Status)}</span></td><td class="image-cell" title="${esc(x.Image)}"><span>${esc(x.Image)}</span>${imageUpdateMarkup(x.ID)}</td><td class="ports-cell">${renderPorts(x)}</td><td><div class="actions">${button(id, on ? 'stop' : 'start', on ? 'To‘xtatish' : 'Ishga tushirish')}${button(id, 'restart', 'Qayta ishga tushirish')}${button(id, 'logs', 'Loglar')}${on ? button(id, 'terminal', 'Terminal') : ''}${button(id, 'remove', 'O‘chirish', true)}</div></td></tr>`;
      }
      if (tab === 'images') {
        let id = x.ID,
          unused = storage.images.some(
            i => i.id.replace(/^sha256:/, '').startsWith(id.replace(/^sha256:/, '')) && i.unused
          );
        return `<tr><td><div class="name-cell">${unused ? `<input type="checkbox" data-storage="${esc(id)}" ${selectedStorage.images.has(id) ? 'checked' : ''} aria-label="Image tanlash">` : ''}<span class="item-icon">${icon('image')}</span><div><strong>${esc(x.Repository)}</strong><br>${esc(id)}</div></div></td><td>${esc(x.Tag)} ${unused ? '<span class="unused">Ishlatilmayapti</span>' : ''} ${x.Repository === '<none>' || x.Tag === '<none>' ? '<span class="unused">Tagsiz</span>' : ''}</td><td>${esc(x.Size)}</td><td>${esc(x.CreatedSince)}</td><td>${button(id, 'remove', 'O‘chirish', true)}</td></tr>`;
      }
      return `<tr><td><div class="name-cell">${x.Unused ? `<input type="checkbox" data-storage="${esc(x.Name)}" ${selectedStorage.volumes.has(x.Name) ? 'checked' : ''} aria-label="Volume tanlash">` : ''}<span class="item-icon">${icon('database')}</span><strong>${esc(x.Name)}</strong></div></td><td>${esc(x.Driver)} ${x.Unused ? '<span class="unused">Ishlatilmayapti</span>' : ''}</td><td>${esc(storage.volumes.find(v => v.name === x.Name)?.size || 'Noma’lum')} · ${esc(x.Scope || 'local')}</td><td><div class="actions"><button class="action" data-volume-browse="${esc(x.Name)}">Fayllar / backup</button>${button(x.Name, 'remove', 'O‘chirish', true)}</div></td></tr>`;
    })
    .join('');
  for (const el of $('tbody').querySelectorAll('.action:not(.icon-action)')) {
    const label = el.textContent.trim(),
      name = {
        'Yuklab olish': 'download',
        'O‘chirish': 'trash',
        Loglar: 'logs',
        'Ishga tushirish': 'play',
        'To‘xtatish': 'stop',
        'Qayta ishga tushirish': 'restart',
        Backup: 'archive',
        Tafsilotlar: 'search',
        'Fayllar / backup': 'archive'
      }[label];
    if (name) {
      el.classList.add('icon-action');
      el.title = label;
      el.setAttribute('aria-label', label);
      el.innerHTML = icon(name);
    }
  }
}
async function projectAction(project, operation) {
  try {
    notify('Amal bajarilmoqda...');
    const result = await api(`/api/projects/${encodeURIComponent(project)}/${operation}`, { method: 'POST' });
    const failed = (result.results || []).filter(x => !x.ok);
    notify(
      failed.length
        ? `${result.count} ta bajarildi, ${failed.length} ta xato: ${failed[0].error}`
        : result.count
          ? `${result.count} ta konteynerda amal bajarildi`
          : 'Mos konteynerlar yo‘q'
    );
    await refresh();
  } catch (e) {
    notify(e.message, 'error');
  }
}
async function action(id, action) {
  if (action === 'remove' && !(await confirmDialog(`${id} o‘chirilsinmi?`, { danger: true }))) return;
  try {
    if (action === 'logs') return showLogs('container', id);
    if (action === 'terminal') return openTerminal(id);
    notify('Amal bajarilmoqda...');
    await api(`/api/${tab === 'projects' ? 'containers' : tab}/${encodeURIComponent(id)}/${action}`, {
      method: 'POST'
    });
    notify('Amal bajarildi', 'success');
    await refresh();
  } catch (e) {
    notify(e.message, 'error');
  }
}
function setFilters() {
  const f = $('filter');
  const options =
    tab === 'backups'
      ? [
          ['all', 'Barchasi'],
          ['volume', 'Volume'],
          ['database', 'Ma’lumotlar bazasi'],
          ['project', 'Loyiha'],
          ['downloaded', 'Yuklab olinganlar'],
          ['server', 'Faqat serverda']
        ]
      : tab === 'networks'
        ? [['all', 'Barcha tarmoqlar']]
        : tab === 'containers' || tab === 'projects'
          ? [
              ['all', 'Barcha holatlar'],
              ['running', 'Ishlayapti'],
              ['stopped', 'Ishlamayapti'],
              ['problem', 'Muammoli']
            ]
          : tab === 'images'
            ? [
                ['all', 'Barcha image’lar'],
                ['unused', 'Ishlatilmayapti'],
                ['tagged', 'Tag mavjud'],
                ['dangling', 'Tag mavjud emas']
              ]
            : [
                ['all', 'Barcha volume’lar'],
                ['unused', 'Ishlatilmayapti'],
                ...[...new Set(data.volumes.map(x => x.Driver).filter(Boolean))].sort().map(x => [x, x])
              ];
  f.innerHTML = options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
}
document.querySelectorAll('.nav').forEach(
  b =>
    (b.onclick = () => {
      tab = b.dataset.tab;
      page = 1;
      $('sort').hidden = tab !== 'projects';
      $('network-create').hidden = tab !== 'networks';
      $('backup-create').hidden = tab !== 'backups';
      setFilters();
      document.querySelectorAll('.nav').forEach(x => x.classList.toggle('active', x === b));
      $('search').value = '';
      render();
    })
);
$('tbody').onclick = async e => {
  if (e.target.closest('[data-image-update]')) return;
  let b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.offsiteUpload) return offsiteUploadDialog(b.dataset.offsiteUpload);
  if (b.dataset.backupRestore) return restoreDialog(b.dataset.backupRestore);
  if (b.dataset.backupDelete) return withLoading(b, () => deleteBackups([b.dataset.backupDelete]));
  if (b.dataset.projectBackup) {
    if (await confirmDialog(`${b.dataset.projectBackup} loyihasi uchun backup olinsinmi?`))
      await withLoading(b, () => startBackup('project', b.dataset.projectBackup));
    return;
  }
  if (b.dataset.volumeBrowse) return browseVolume(b.dataset.volumeBrowse);
  if (b.dataset.composeEdit) return editCompose(b.dataset.composeEdit);
  if (b.dataset.network) return showNetwork(b.dataset.network);
  if (b.dataset.networkRemove) return withLoading(b, () => removeNetwork(b.dataset.networkRemove));
  if (b.dataset.favorite) {
    favoriteProjects.has(b.dataset.favorite)
      ? favoriteProjects.delete(b.dataset.favorite)
      : favoriteProjects.add(b.dataset.favorite);
    try {
      localStorage.setItem('docker-favorites', JSON.stringify([...favoriteProjects]));
    } catch {}
    return render();
  }
  if (b.dataset.openPort) return openPort(b.dataset.openPort);
  if (b.dataset.details) return showDetails(b.dataset.details);
  if (b.dataset.projectLogs) return showLogs('project', b.dataset.projectLogs);
  if (b.dataset.projectAction) return withLoading(b, () => projectAction(b.dataset.project, b.dataset.projectAction));
  if (b.dataset.project) {
    expandedProjects.has(b.dataset.project)
      ? expandedProjects.delete(b.dataset.project)
      : expandedProjects.add(b.dataset.project);
    return render();
  }
  withLoading(b, () => action(b.dataset.id, b.dataset.action));
};
$('tbody').onchange = e => {
  if (e.target.dataset.backupSelect) {
    e.target.checked
      ? selectedBackups.add(e.target.dataset.backupSelect)
      : selectedBackups.delete(e.target.dataset.backupSelect);
    renderBulk();
    syncBackupSelectAll();
    return;
  }
  if (e.target.dataset.storage) {
    const set = selectedStorage[tab];
    e.target.checked ? set.add(e.target.dataset.storage) : set.delete(e.target.dataset.storage);
    renderBulk();
    return;
  }
  if (e.target.dataset.select) {
    e.target.checked
      ? selectedContainers.add(e.target.dataset.select)
      : selectedContainers.delete(e.target.dataset.select);
    renderBulk();
  }
};
$('search').oninput = () => {
  page = 1;
  render();
};
$('filter').onchange = () => {
  page = 1;
  render();
};
$('sort').onchange = () => {
  page = 1;
  render();
};
$('page-size').onchange = () => {
  page = 1;
  render();
};
$('prev-page').onclick = () => {
  page--;
  render();
};
$('next-page').onclick = () => {
  page++;
  render();
};
const theme = $('theme-toggle');
function applyTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.innerHTML = icon(value === 'dark' ? 'sun' : 'moon');
  theme.setAttribute('aria-label', value === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim');
}
let storedTheme;
try {
  storedTheme = localStorage.getItem('docker-theme');
} catch {}
applyTheme(storedTheme || 'light');
theme.onclick = () => {
  let value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(value);
  try {
    localStorage.setItem('docker-theme', value);
  } catch {}
};
$('refresh').onclick = $('reload').onclick = () => Promise.all([refresh(), refreshStats(), refreshMonitoring()]);
$('pull-open').onclick = () => {
  $('modal-title').textContent = 'Image yuklash';
  $('modal-body').innerHTML =
    '<p class="modal-help">Docker Hub yoki registry’dan image yuklang. Masalan: nginx:latest</p><input class="modal-input" id="image-name" placeholder="nginx:latest" autofocus><button type="button" class="primary" id="pull">Pull image</button>';
  $('modal').showModal();
  $('pull').onclick = async () => {
    let image = $('image-name').value.trim();
    if (!image) return;
    try {
      loading($('pull'), true);
      await api('/api/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image })
      });
      $('modal').close();
      notify('Image yuklandi', 'success');
      await refresh();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      let b = $('pull');
      if (b) {
        loading(b, false);
      }
    }
  };
};
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (tab === 'overview') document.querySelector('[data-tab="containers"]').click();
    $('search').focus();
  }
});
refresh();
refreshStats();
refreshStorage();

function syncBackupSelectAll() {
  const all = $('backup-select-all');
  if (!all) return;
  const boxes = [...$('tbody').querySelectorAll('[data-backup-select]')],
    count = boxes.filter(x => x.checked).length;
  all.checked = boxes.length > 0 && count === boxes.length;
  all.indeterminate = count > 0 && count < boxes.length;
}
$('thead').onchange = e => {
  if (e.target.id !== 'backup-select-all') return;
  for (const box of $('tbody').querySelectorAll('[data-backup-select]')) {
    box.checked = e.target.checked;
    box.checked ? selectedBackups.add(box.dataset.backupSelect) : selectedBackups.delete(box.dataset.backupSelect);
  }
  syncBackupSelectAll();
  renderBulk();
};
function renderBulk() {
  let bar = $('bulk-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'bulk-bar';
    bar.className = 'bulk-bar';
    document.querySelector('.list-panel .table-wrap').before(bar);
  }
  if (tab === 'backups') {
    bar.hidden = false;
    bar.innerHTML = `<strong>Bo‘sh joy: ${readableBytes(backupInfo.disk.free || 0)} · Bajarilmoqda: ${backupInfo.jobs.filter(j => j.status === 'running').length} ta · Tanlangan: ${selectedBackups.size} ta</strong><button data-backup-bulk="select">Yuklab olinganlarni tanlash</button><button data-backup-bulk="bundle">Tanlanganlarni bitta arxivda yuklab olish</button><button data-backup-bulk="delete">Tanlanganlarni o‘chirish</button><button data-backup-bulk="clear">Bekor qilish</button>`;
    bar.onclick = async e => {
      const op = e.target.dataset.backupBulk;
      if (op === 'select') {
        data.backups.filter(x => x.downloaded).forEach(x => selectedBackups.add(x.name));
        render();
      }
      if (op === 'clear') {
        selectedBackups.clear();
        render();
      }
      if (op === 'bundle') {
        const files = [...selectedBackups];
        if (!files.length) return notify('Fayllarni tanlang');
        if (files.length > 50) return notify('Ko‘pi bilan 50 ta fayl tanlang');
        const a = document.createElement('a');
        a.hidden = true;
        a.download = '';
        a.href = '/api/backups/bundle?files=' + encodeURIComponent(files.join(','));
        document.body.append(a);
        a.click();
        a.remove();
      }
      if (op === 'delete') await withLoading(e.target, () => deleteBackups([...selectedBackups]));
    };
    return;
  }
  if (tab === 'images' || tab === 'volumes') {
    const set = selectedStorage[tab];
    bar.hidden = !set.size;
    bar.innerHTML = `<strong>${set.size} ta ishlatilmayotgan resurs tanlandi</strong><button data-clean="remove">Tanlanganlarni o‘chirish</button><button data-clean="clear">Bekor qilish</button>`;
    bar.onclick = async e => {
      const op = e.target.dataset.clean;
      if (!op) return;
      if (op === 'clear') {
        set.clear();
        return render();
      }
      const items = [...set];
      if (
        !(await confirmDialog(
          `Quyidagi ${items.length} ta ${tab === 'images' ? 'image' : 'volume'} o‘chiriladi:\n\n${items.join('\n')}\n\nDavom etilsinmi?`,
          { danger: true }
        ))
      )
        return;
      loading(e.target, true);
      try {
        const result = await api('/api/storage/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: tab, items })
        });
        const failed = result.results.filter(x => !x.ok);
        notify(
          `${result.results.length - failed.length} ta o‘chirildi${failed.length ? `, ${failed.length} ta xato: ${failed[0].error}` : ''}`
        );
        set.clear();
        await refreshStorage();
        await refresh();
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        loading(e.target, false);
      }
    };
    return;
  }
  bar.hidden = tab !== 'containers' || !selectedContainers.size;
  bar.innerHTML = `<strong>${selectedContainers.size} ta tanlangan</strong><button data-bulk="start">Ishga tushirish</button><button data-bulk="stop">To‘xtatish</button><button data-bulk="restart">Qayta ishga tushirish</button><button data-bulk="clear">Bekor qilish</button>`;
  bar.onclick = async e => {
    const operation = e.target.dataset.bulk;
    if (!operation) return;
    if (operation === 'clear') {
      selectedContainers.clear();
      return render();
    }
    const targets = data.containers.filter(
      c => selectedContainers.has(c.ID) && (operation === 'start' ? c.State !== 'running' : c.State === 'running')
    );
    loading(e.target, true);
    notify('Amal bajarilmoqda...');
    const results = await Promise.allSettled(
      targets.map(c => api(`/api/containers/${encodeURIComponent(c.ID)}/${operation}`, { method: 'POST' }))
    );
    const failed = results.filter(r => r.status === 'rejected');
    notify(
      `${results.length - failed.length} ta bajarildi${failed.length ? `, ${failed.length} ta xato: ${failed[0].reason.message}` : ''}`
    );
    selectedContainers.clear();
    try {
      await refresh();
    } finally {
      loading(e.target, false);
    }
  };
}
async function refreshStats() {
  try {
    latestStats = (await api('/api/stats')).stats;
    renderResources();
    if (tab === 'projects') render();
  } catch (e) {
    $('resource-cpu').textContent = '—';
    $('resource-ram').textContent = '—';
  }
}
function renderResources() {
  const cpu = latestStats.reduce((sum, x) => sum + (parseFloat(x.CPUPerc) || 0), 0),
    ram = latestStats.reduce((sum, x) => sum + bytes(x.MemUsage?.split('/')[0]), 0);
  $('resource-cpu').textContent = cpu.toFixed(1) + '%';
  $('resource-ram').textContent = readableBytes(ram);
}
async function showDetails(id) {
  try {
    const { container: c } = await api(`/api/containers/${encodeURIComponent(id)}/inspect`);
    const stat = latestStats.find(x => x.ID === id || x.ID?.startsWith(id) || id.startsWith(x.ID));
    const ports = Object.entries(c.Ports || {}).flatMap(
      ([internal, bindings]) => bindings?.map(b => ({ internal, ...b })) || []
    );
    const portMarkup =
      ports
        .map(p => {
          const port = Number(p.HostPort);
          return p.internal.endsWith('/tcp') && Number.isInteger(port) && port > 0 && port < 65536
            ? `<a href="http://${location.hostname}:${port}" target="_blank" rel="noopener noreferrer">HTTP ochish :${port} ${icon('external-link')}</a> <small>(${esc(p.internal)})</small>`
            : '';
        })
        .filter(Boolean)
        .join('<br>') || '—';
    $('modal-title').textContent = c.Name.replace(/^\//, '');
    $('modal-body').innerHTML =
      `<div class="details-grid"><span>Holat</span><strong>${esc(c.State.Status)}${c.State.Health ? ' · ' + esc(c.State.Health.Status) : ''}</strong><span>Image</span><strong>${esc(c.Image)}</strong><span>Yaratilgan</span><strong>${esc(fmtDate(c.Created))}</strong><span>Portlar</span><div>${portMarkup}</div><span>Tarmoqlar</span><div>${esc(c.Networks.join(', ') || '—')}</div><span>Volume / mount</span><div>${c.Mounts.map(m => esc((m.Name || m.Source) + ' → ' + m.Destination)).join('<br>') || '—'}</div><span>CPU</span><strong>${esc(stat?.CPUPerc || '—')}</strong><span>RAM</span><strong>${esc(stat?.MemUsage || '—')}</strong><span>Tarmoq</span><strong>${esc(stat?.NetIO || '—')}</strong><span>Disk</span><strong>${esc(stat?.BlockIO || '—')}</strong></div>`;
    renderContainerResources(id, c.Resources);
    if (!$('modal').open) $('modal').showModal();
  } catch (e) {
    notify(e.message, 'error');
  }
}
let logTimer = null,
  logText = '';
async function showLogs(kind, id) {
  clearInterval(logTimer);
  $('modal-title').textContent = kind === 'project' ? 'Loyiha loglari' : 'Konteyner loglari';
  $('modal-body').innerHTML =
    `<div class="log-controls"><input id="log-search" class="modal-input" placeholder="Log ichidan qidirish..."><button type="button" class="outline" id="log-refresh">${icon('refresh')} Yangilash</button><button type="button" class="outline" id="log-copy">Nusxalash</button><label><input type="checkbox" id="log-auto"> Avtomatik</label></div><pre id="log-output" class="logs">Yuklanmoqda...</pre>`;
  if (!$('modal').open) $('modal').showModal();
  const draw = () => {
    const q = $('log-search').value.toLowerCase();
    $('log-output').innerHTML =
      logText
        .split('\n')
        .filter(line => line.toLowerCase().includes(q))
        .map(
          line =>
            `<span class="${/\b(error|fatal|exception|failed)\b/i.test(line) ? 'log-error' : /\b(warn|warning)\b/i.test(line) ? 'log-warning' : ''}">${esc(line)}</span>`
        )
        .join('\n') || 'Loglar topilmadi.';
  };
  const load = async () => {
    try {
      const d = await api(`/api/${kind === 'project' ? 'projects' : 'containers'}/${encodeURIComponent(id)}/logs`);
      logText = kind === 'project' ? d.entries.map(x => `${x.time || ''} [${x.name}] ${x.text}`).join('\n') : d.output;
      draw();
    } catch (e) {
      notify(e.message, 'error');
    }
  };
  $('log-search').oninput = draw;
  $('log-refresh').onclick = load;
  $('log-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('log-output').textContent);
      notify('Loglar nusxalandi');
    } catch {
      notify('Nusxalash amalga oshmadi');
    }
  };
  $('log-auto').onchange = e => {
    clearInterval(logTimer);
    if (e.target.checked) logTimer = setInterval(load, 5000);
  };
  await load();
}
$('modal').addEventListener('close', () => {
  clearInterval(logTimer);
  closeTerminal();
});

async function refreshStorage() {
  try {
    storage = await api('/api/storage');
    render();
  } catch (e) {
    notify('Disk ma’lumotlari olinmadi: ' + e.message, 'error');
  }
}

let terminalSocket = null,
  terminalInstance = null,
  terminalResize = null;
function closeTerminal() {
  if (terminalResize) {
    window.removeEventListener('resize', terminalResize);
    terminalResize = null;
  }
  if (terminalSocket) {
    terminalSocket.close();
    terminalSocket = null;
  }
  if (terminalInstance) {
    terminalInstance.dispose();
    terminalInstance = null;
  }
}
function openTerminal(id) {
  closeTerminal();
  clearInterval(logTimer);
  const hostMode = id === null,
    c = data.containers.find(x => x.ID === id);
  $('modal-title').textContent = hostMode ? 'Server terminali' : `Terminal · ${c?.Names || id}`;
  $('modal-body').innerHTML =
    '<p class="modal-help">Konteyner ichidagi shell. Oynani yopish sessiyani tugatadi.</p><div id="terminal-screen" class="terminal-screen"></div>';
  if (!$('modal').open) $('modal').showModal();
  try {
    const term = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        scrollback: 3000,
        theme: { background: '#101c2e', foreground: '#e4efff', cursor: '#a7cbff' }
      }),
      fit = new FitAddon.FitAddon();
    terminalInstance = term;
    term.loadAddon(fit);
    term.open($('terminal-screen'));
    fit.fit();
    term.focus();
    const socket = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${hostMode ? '/api/host-terminal' : '/api/terminal/' + encodeURIComponent(id)}`
    );
    terminalSocket = socket;
    const resize = () => {
      if (terminalInstance !== term) return;
      fit.fit();
      if (socket.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
    };
    terminalResize = resize;
    window.addEventListener('resize', resize);
    socket.onopen = resize;
    socket.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.type === 'data') term.write(m.data);
      if (m.type === 'exit') term.write(`\r\n[Terminal tugadi: ${m.exitCode}]`);
    };
    term.onData(value => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'input', data: value }));
    });
    socket.onerror = () => term.write('\r\n[Terminalga ulanib bo‘lmadi]');
    socket.onclose = async e => {
      if (e.code === 4403 && hostMode && terminalInstance === term) {
        try {
          await requestSudo();
          if (terminalInstance === term) openTerminal(null);
        } catch {}
        return;
      }
      if (terminalInstance === term) term.write('\r\n[Ulanish yopildi]');
    };
  } catch (e) {
    closeTerminal();
    notify('Terminal xatosi: ' + e.message);
  }
}

let monitorData = { history: [], events: [] },
  knownEventIds = null,
  monitorBusy = false;
let lastSeenEvent = '';
try {
  lastSeenEvent = localStorage.getItem('docker-last-seen-event') || '';
} catch {}
function updateMonitorTargets() {
  const select = $('monitor-target'),
    selected = select.value;
  select.innerHTML =
    '<option value="all">Barcha konteynerlar</option>' +
    data.containers.map(c => `<option value="${esc(c.ID)}">${esc(c.Names)}</option>`).join('');
  select.value = [...select.options].some(o => o.value === selected) ? selected : 'all';
}
function graph(canvasId, values, color, format) {
  const canvas = $(canvasId),
    ctx = canvas.getContext('2d'),
    ratio = window.devicePixelRatio || 1,
    width = canvas.clientWidth || 350,
    height = canvas.clientHeight || 150;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const dark = document.documentElement.dataset.theme === 'dark';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'right';
  const max = Math.max(1, ...values.map(v => v.value)) * 1.15,
    left = 64,
    right = 12,
    top = 12,
    bottom = 25,
    w = Math.max(1, width - left - right),
    h = height - top - bottom;
  ctx.strokeStyle = dark ? '#33465d' : '#e8eef5';
  ctx.fillStyle = dark ? '#aabed4' : '#778ba1';
  for (let i = 0; i <= 3; i++) {
    let y = top + (h * i) / 3;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();
    ctx.fillText(format(max * (1 - i / 3)), left - 8, y + 4);
  }
  if (!values.length) return;
  ctx.textAlign = 'left';
  ctx.fillText(fmtDate(values[0].time).slice(-5), left, height - 5);
  ctx.textAlign = 'right';
  ctx.fillText(fmtDate(values[values.length - 1].time).slice(-5), width - right, height - 5);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  values.forEach((p, i) => {
    const x = left + (values.length === 1 ? 0 : (i * w) / (values.length - 1)),
      y = top + h - (p.value / max) * h;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
  if (values.length === 1) {
    ctx.beginPath();
    ctx.arc(left, top + h - (values[0].value / max) * h, 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}
function drawMonitoring() {
  updateMonitorTargets();
  const target = $('monitor-target').value,
    points = monitorData.history
      .map(p => {
        let rows = Object.entries(p.containers).filter(
          ([id]) => target === 'all' || id === target || id.startsWith(target) || target.startsWith(id)
        );
        return {
          time: p.time,
          cpu: rows.reduce((n, [, v]) => n + v.cpu, 0),
          ram: rows.reduce((n, [, v]) => n + v.ram, 0),
          present: rows.length > 0
        };
      })
      .filter(p => target === 'all' || p.present);
  const latest = points.at(-1);
  const last = latest?.present ? latest : null;
  updateContainerGauges(last);
  $('chart-cpu-value').textContent = last ? last.cpu.toFixed(1) + '%' : '—';
  $('chart-ram-value').textContent = last ? readableBytes(last.ram) : '—';
  graph(
    'chart-cpu',
    points.map(p => ({ time: p.time, value: p.cpu })),
    '#347def',
    v => v.toFixed(1) + '%'
  );
  graph(
    'chart-ram',
    points.map(p => ({ time: p.time, value: p.ram })),
    '#27b891',
    readableBytes
  );
  $('monitor-note').textContent = monitorData.lastError
    ? 'Ma’lumot olishda xato: ' + monitorData.lastError
    : points.length
      ? `${points.length} ta o‘lchov · tarix dastur ishlagan vaqt davomida saqlanadi`
      : 'Ma’lumotlar yig‘ilmoqda...';
}
function eventMessage(e) {
  return e.type === 'unhealthy' ? `${e.name}: health check xatosi` : `${e.name}: konteyner to‘xtadi`;
}
function updateNotificationCount() {
  if (typeof alertUnread === 'undefined') return;
  $('notification-count').textContent = alertUnread > 99 ? '99+' : String(alertUnread);
  $('notification-count').hidden = !alertUnread;
}
async function refreshMonitoring() {
  if (monitorBusy) return;
  monitorBusy = true;
  try {
    const d = await api('/api/monitoring');
    const fresh = knownEventIds === null ? [] : d.events.filter(e => !knownEventIds.has(e.id));
    knownEventIds = new Set(d.events.map(e => e.id));
    monitorData = d;
    renderOverview();
    updateNotificationCount();
    drawMonitoring();
    for (const e of fresh) {
      notify(eventMessage(e));
      if ('Notification' in window && Notification.permission === 'granted')
        new Notification('Docker Dashboard', { body: eventMessage(e), tag: e.id });
    }
  } catch (e) {
    $('monitor-note').textContent = 'Monitoring ma’lumotlari olinmadi: ' + e.message;
  } finally {
    monitorBusy = false;
  }
}
$('monitor-target').onchange = drawMonitoring;
window.addEventListener('resize', drawMonitoring);
$('notifications-open').onclick = () => {
  const events = [...monitorData.events].reverse();
  if (events.length) {
    lastSeenEvent = events[0].id;
    try {
      localStorage.setItem('docker-last-seen-event', lastSeenEvent);
    } catch {}
  }
  updateNotificationCount();
  $('modal-title').textContent = 'Bildirishnomalar';
  $('modal-body').innerHTML =
    `<div class="notification-intro"><p class="modal-help">Konteyner to‘xtashi va health check xatolari shu yerda ko‘rinadi.</p><button type="button" class="outline" id="notifications-enable">Brauzer xabarlarini yoqish</button></div><div class="notification-list">${events.length ? events.map(e => `<div class="notification-item"><span class="notification-symbol">!</span><div><strong>${esc(eventMessage(e))}</strong><small>${esc(fmtDate(e.time))}</small></div></div>`).join('') : '<p class="modal-help">Hozircha bildirishnomalar yo‘q.</p>'}</div>`;
  if (!$('modal').open) $('modal').showModal();
  $('notifications-enable').onclick = async () => {
    if (!('Notification' in window)) {
      notify('Brauzer bildirishnomalarni qo‘llamaydi');
      return;
    }
    const permission = await Notification.requestPermission();
    notify(
      permission === 'granted'
        ? 'Brauzer xabarlari yoqildi'
        : permission === 'denied'
          ? 'Brauzer xabarlariga ruxsat berilmadi'
          : 'Ruxsat berilmadi'
    );
  };
};
refreshMonitoring();

const defaultSettings = { interval: 15, language: 'uz', theme: storedTheme === 'dark' ? 'dark' : 'light' };
let settings = { ...defaultSettings };
try {
  const saved = JSON.parse(localStorage.getItem('docker-settings') || '{}');
  if ([5, 10, 15, 30, 60].includes(saved.interval)) settings.interval = saved.interval;
  if (['light', 'dark', 'system'].includes(saved.theme)) settings.theme = saved.theme;
  if (['uz', 'en'].includes(saved.language)) settings.language = saved.language;
} catch {}
let refreshTimers = [];
function setRefreshTimers() {
  refreshTimers.forEach(clearInterval);
  refreshTimers = [
    setInterval(refresh, settings.interval * 1000),
    setInterval(refreshStats, settings.interval * 1000),
    setInterval(refreshMonitoring, settings.interval * 1000),
    setInterval(pollAlertStatus, settings.interval * 1000),
    setInterval(() => {
      if (!document.hidden && tab === 'alerts' && alertTab !== 'settings') loadAlertsPage();
    }, settings.interval * 1000),
    setInterval(() => {
      if (document.hidden) return;
      if (tab === 'server') loadHost();
      else if (tab === 'overview')
        api('/api/host/summary')
          .then(renderHost)
          .catch(() => {});
    }, settings.interval * 1000)
  ];
}
function useDefaultTheme() {
  applyTheme(
    settings.theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : settings.theme
  );
}
const dictionary = {
  'Server resurslari va holati.': 'Server resources and status.',
  'Serverni ko‘rish': 'View server',
  'Server tarixi': 'Server history',
  '1 soat': '1 hour',
  '24 soat': '24 hours',
  '7 kun': '7 days',
  Disklar: 'Disks',
  'Ulash nuqtasi': 'Mount point',
  Qurilma: 'Device',
  'Fayl tizimi': 'Filesystem',
  'Ishlatilgan / jami': 'Used / total',
  Foiz: 'Percent',
  Inodlar: 'Inodes',
  Jarayonlar: 'Processes',
  Foydalanuvchi: 'User',
  Konteyner: 'Container',
  Buyruq: 'Command',
  'Tinglayotgan portlar': 'Listening ports',
  'Faqat ochiq': 'Public only',
  Protokol: 'Protocol',
  Manzil: 'Address',
  'Jarayon / PID': 'Process / PID',
  Ochiq: 'Public',
  Ichki: 'Local',
  'Avtomatik (5 soniya)': 'Automatic (5 seconds)',
  'O‘qish': 'Read',
  Yozish: 'Write',
  'Ishlash vaqti': 'Uptime',
  Harorat: 'Temperature',
  Yadro: 'Cores',
  Yuklama: 'Load',
  Tarmoq: 'Network',
  Xotira: 'Memory',
  'Server ma’lumotlari olinmadi': 'Could not load server data',
  'Hisob menyusi': 'Account menu',
  'Mavzuni almashtirish': 'Toggle theme',
  'Audit jurnali': 'Audit log',
  Chiqish: 'Log out',
  'Docker muhiti': 'Docker context',
  'Faol konteynerlar sarfi': 'Running container usage',
  Umumiy: 'Overview',
  'Docker muhiti va resurslar holati.': 'Docker environment and resource status.',
  'So‘nggi hodisalar': 'Recent events',
  'Hozircha hodisalar yo‘q': 'No events yet',
  'Backup fayllari': 'Backup files',
  'Yuklab olinmagan hajm': 'Not downloaded',
  'Bo‘sh disk joyi': 'Free disk space',
  'Backuplarni ko‘rish': 'View backups',
  'Menyuni ochish': 'Open menu',
  Tasdiqlash: 'Confirm',
  Yopish: 'Close',
  'Hech narsa topilmadi': 'Nothing found',
  'Qidiruv yoki filtrni o‘zgartiring.': 'Change the search or filter.',
  'Hozircha loyihalar yo‘q': 'No projects yet',
  'Hozircha konteynerlar yo‘q': 'No containers yet',
  'Hozircha image’lar yo‘q': 'No images yet',
  'Hozircha tarmoqlar yo‘q': 'No networks yet',
  'Hozircha volume’lar yo‘q': 'No volumes yet',
  'Hozircha backuplar yo‘q': 'No backups yet',
  'Yangi resurs qo‘shing.': 'Add a new resource.',
  'Mahalliy muhit': 'Local environment',
  Mahalliy: 'Local',
  BOSHQARUV: 'MANAGEMENT',
  Loyihalar: 'Projects',
  'Ishchi muhit': 'Workspace',
  'Docker ishlayapti': 'Docker is running',
  'Docker ulanmagan': 'Docker unavailable',
  KONTEYNERLAR: 'CONTAINERS',
  ISHLAYAPTI: 'RUNNING',
  'TO‘XTAGAN': 'STOPPED',
  'Jami konteynerlar': 'Total containers',
  'Faol konteynerlar': 'Running containers',
  'Faol bo‘lmaganlar': 'Not running',
  'Mahalliy image’lar': 'Local images',
  'Image yuklash': 'Pull image',
  Resurslar: 'Resources',
  'Resurslar tarixi': 'Resource history',
  'CPU va RAM sarfi · har 15 soniyada': 'CPU and memory usage · every 15 seconds',
  'Barcha konteynerlar': 'All containers',
  'Faol konteynerlar mavjud emas': 'No running containers',
  'Tarmoq va disk — konteyner tafsilotlarida': 'Network and disk usage in container details',
  Yangilash: 'Refresh',
  Konteynerlar: 'Containers',
  'Compose loyihalar': 'Compose projects',
  'Image’lar': 'Images',
  'Volume’lar': 'Volumes',
  'Barcha konteynerlaringizni bir joyda boshqaring.': 'Manage all your containers in one place.',
  'Docker Compose loyihalari va ularning konteynerlarini boshqaring.':
    'Manage Docker Compose projects and their containers.',
  'Docker image’laringizni ko‘ring va boshqaring.': 'View and manage Docker images.',
  'Docker volume’laringizni ko‘ring va boshqaring.': 'View and manage Docker volumes.',
  'Konteynerlarni ko‘ring va boshqaring.': 'View and manage containers.',
  'Loyihani ochib, konteynerlarini ko‘ring.': 'Expand a project to view its containers.',
  'Mahalliy image’lar ro‘yxati.': 'List of local images.',
  'Mahalliy volume’lar ro‘yxati.': 'List of local volumes.',
  'Barcha holatlar': 'All states',
  Ishlayapti: 'Running',
  Ishlamayapti: 'Not running',
  Muammoli: 'Unhealthy',
  'Barcha image’lar': 'All images',
  Ishlatilmayapti: 'Unused',
  'Tag mavjud': 'Tagged',
  'Tag mavjud emas': 'Untagged',
  'Barcha volume’lar': 'All volumes',
  'Nom bo‘yicha': 'By name',
  'CPU bo‘yicha': 'By CPU',
  'RAM bo‘yicha': 'By memory',
  'Hech narsa topilmadi': 'Nothing found',
  'Qidiruvni o‘zgartiring yoki yangi resurs qo‘shing.': 'Change the search or add a resource.',
  'Har sahifada': 'Per page',
  'Mahalliy Docker muhiti': 'Local Docker environment',
  'Resurslaringizni bir joydan kuzating va boshqaring.': 'Monitor and manage resources in one place.',
  'Docker Engine uchun boshqaruv paneli': 'Docker Engine management dashboard',
  'Ishga tushirish': 'Start',
  'To‘xtatish': 'Stop',
  'Qayta ishga tushirish': 'Restart',
  Loglar: 'Logs',
  'O‘chirish': 'Delete',
  'Port ochish': 'Open port',
  'Port ko‘rsatilmagan': 'No published port',
  'Host tarmoq': 'Host network',
  Tagsiz: 'Untagged',
  'Noma’lum': 'Unknown',
  'Hammasi ishlayapti': 'All running',
  'Qisman ishlayapti': 'Partially running',
  'To‘xtagan': 'Stopped',
  Muammo: 'Problem',
  'ta konteyner': 'containers',
  'ta element': 'items',
  'ta o‘lchov': 'samples',
  'tarix dastur ishlagan vaqt davomida saqlanadi': 'history is kept while the application is running',
  'Ma’lumotlar yig‘ilmoqda...': 'Collecting data...',
  Sozlamalar: 'Settings',
  'Yangilanish oralig‘i': 'Refresh interval',
  Til: 'Language',
  'Standart mavzu': 'Default theme',
  'Yorug‘': 'Light',
  'Qorong‘i': 'Dark',
  'Tizim bo‘yicha': 'System',
  Saqlash: 'Save',
  'Bekor qilish': 'Cancel',
  soniya: 'seconds',
  'Sozlamalar saqlandi': 'Settings saved',
  Bildirishnomalar: 'Notifications',
  'Brauzer xabarlarini yoqish': 'Enable browser notifications',
  'Hozircha bildirishnomalar yo‘q.': 'No notifications yet.',
  'Konteyner to‘xtashi va health check xatolari shu yerda ko‘rinadi.':
    'Container stops and health check failures appear here.',
  'Sevimlilarga qo‘shish': 'Add to favorites',
  'Sevimlilardan olib tashlash': 'Remove from favorites',
  'Qidirish...': 'Search...',
  Qidirish: 'Search',
  'Panel yangilanishi; grafik namunalari har 15 soniyada olinadi.':
    'Panel refresh; chart samples are collected every 15 seconds.',
  'Yangilanish vaqti': 'Refresh interval',
  'Barcha driverlar': 'All drivers'
};
const originals = new WeakMap();
let translating = false;
function translateText(value) {
  let out = value;
  for (const [from, to] of Object.entries(dictionary).sort((a, b) => b[0].length - a[0].length)) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}
function applyLanguage() {
  if (translating) return;
  translating = true;
  try {
    document.documentElement.lang = settings.language;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (
        !parent ||
        parent.closest(
          'script,style,pre,.terminal-screen,.details-link,.project-expand,.details-grid,.notification-item,.logs'
        )
      )
        continue;
      const value = node.nodeValue;
      if (!value.trim()) continue;
      let original = originals.get(node);
      if (original === undefined) {
        original = value;
        originals.set(node, original);
      }
      const translated = settings.language === 'en' ? translateText(original) : original;
      if (node.nodeValue !== translated) node.nodeValue = translated;
    }
    for (const el of document.querySelectorAll(
      'input[placeholder],input[aria-label],button[title],button[aria-label],select[aria-label]'
    )) {
      if (el.closest('.terminal-screen')) continue;
      for (const attr of ['placeholder', 'title', 'aria-label'])
        if (el.hasAttribute(attr)) {
          let key = 'original' + attr.replace(/(^|-)([a-z])/g, (_, a, b) => b.toUpperCase());
          if (!el.dataset[key]) el.dataset[key] = el.getAttribute(attr);
          let value = el.dataset[key];
          el.setAttribute(attr, settings.language === 'en' ? translateText(value) : value);
        }
    }
  } finally {
    translating = false;
  }
}
let languageObserver = new MutationObserver(() => {
  languageObserver.disconnect();
  applyLanguage();
  languageObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
});
$('settings-open').onclick = () => {
  $('modal-title').textContent = 'Sozlamalar';
  $('modal-body').innerHTML =
    `<div class="settings-form"><label>Yangilanish oralig‘i <select id="setting-interval">${[5, 10, 15, 30, 60].map(n => `<option value="${n}" ${settings.interval === n ? 'selected' : ''}>${n} soniya</option>`).join('')}</select><small>Panel yangilanishi; grafik namunalari har 15 soniyada olinadi.</small></label><label>Til <select id="setting-language"><option value="uz" ${settings.language === 'uz' ? 'selected' : ''}>O‘zbekcha</option><option value="en" ${settings.language === 'en' ? 'selected' : ''}>English</option></select></label><label>Standart mavzu <select id="setting-theme"><option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Yorug‘</option><option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Qorong‘i</option><option value="system" ${settings.theme === 'system' ? 'selected' : ''}>Tizim bo‘yicha</option></select></label><h3>Sessiyalar</h3><div id="session-list"></div><button type="button" class="outline" id="revoke-others">Boshqa sessiyalarni yopish</button><button type="button" class="primary" id="settings-save">Saqlash</button></div>`;
  if (!$('modal').open) $('modal').showModal();
  loadSessions();
  $('revoke-others').onclick = async () => {
    if (await confirmDialog('Boshqa sessiyalar yopilsinmi?', { danger: true })) {
      await api('/api/auth/sessions/revoke-others', { method: 'POST' });
      loadSessions();
    }
  };
  $('settings-save').onclick = () => {
    settings = {
      interval: Number($('setting-interval').value),
      language: $('setting-language').value,
      theme: $('setting-theme').value
    };
    try {
      localStorage.setItem('docker-settings', JSON.stringify(settings));
      localStorage.setItem(
        'docker-theme',
        settings.theme === 'system'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : settings.theme
      );
    } catch {}
    setRefreshTimers();
    useDefaultTheme();
    applyLanguage();
    drawMonitoring();
    $('modal').close();
    notify(settings.language === 'en' ? 'Settings saved' : 'Sozlamalar saqlandi');
  };
  applyLanguage();
};
useDefaultTheme();
setRefreshTimers();
applyLanguage();
languageObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
function openForm(title, html, submit) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML =
    `<div class="settings-form">${html}<button type="button" class="primary" id="v2-submit">Ishga tushirish</button></div>`;
  if (!$('modal').open) $('modal').showModal();
  $('v2-submit').onclick = async () => {
    let button = $('v2-submit');
    try {
      loading(button, true);
      await submit();
      $('modal').close();
      notify('Amal bajarildi', 'success');
      await refresh();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      loading(button, false);
    }
  };
}
function getLines(id) {
  return $(id)
    .value.split('\n')
    .map(x => x.trim())
    .filter(Boolean);
}
$('container-open').onclick = () =>
  openForm(
    'Yangi konteyner',
    `<label>Nomi<input id="v2-name" class="modal-input" placeholder="my-app"></label><label>Image<input id="v2-image" class="modal-input" placeholder="nginx:latest"></label><label>Portlar (har qatorda: 8080:80)<textarea id="v2-ports" rows="2"></textarea></label><label>Volume’lar (har qatorda: nom:/yo‘l)<textarea id="v2-volumes" rows="2"></textarea></label><label>Environment (har qatorda: NOM=qiymat)<textarea id="v2-env" rows="2"></textarea></label><label>Tarmoq <select id="v2-network"><option value="">Standart</option>${data.networks.map(n => `<option value="${esc(n.Name)}">${esc(n.Name)}</option>`).join('')}</select></label>`,
    async () => {
      await api('/api/v2/containers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: $('v2-name').value.trim(),
          image: $('v2-image').value.trim(),
          ports: getLines('v2-ports'),
          volumes: getLines('v2-volumes'),
          env: getLines('v2-env'),
          network: $('v2-network').value
        })
      });
    }
  );
$('compose-open').onclick = () =>
  openForm(
    'Compose loyiha yaratish',
    `<p class="modal-help">Compose YAML faylini kiriting yoki kompyuterdan tanlang. Fayl serverda saqlanadi va loyiha ishga tushiriladi.</p><label>Loyiha nomi<input id="compose-name" class="modal-input" placeholder="my-project"></label><label>YAML fayl<input type="file" id="compose-file" accept=".yaml,.yml,text/yaml"></label><label>compose.yaml<textarea id="compose-yaml" rows="12" placeholder="services:"></textarea></label>`,
    async () => {
      await api('/api/v2/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: $('compose-name').value.trim(), yaml: $('compose-yaml').value })
      });
    }
  );
const originalComposeOpen = $('compose-open').onclick;
$('compose-open').onclick = () => {
  originalComposeOpen();
  $('compose-file').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 200000) return notify('Fayl juda katta');
    $('compose-yaml').value = await file.text();
  };
};
$('network-create').onclick = () =>
  openForm(
    'Yangi tarmoq',
    `<label>Nomi<input id="network-name" class="modal-input" placeholder="my-network"></label><label>Turi<select id="network-type"><option value="bridge">Bridge</option><option value="internal">Internal</option></select></label>`,
    async () => {
      await api('/api/v2/networks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: $('network-name').value.trim(), type: $('network-type').value })
      });
    }
  );
async function showNetwork(id) {
  try {
    const { network: n } = await api(`/api/v2/networks/${encodeURIComponent(id)}/inspect`);
    $('modal-title').textContent = `Tarmoq · ${n.Name}`;
    const attached = Object.entries(n.Containers || {});
    $('modal-body').innerHTML =
      `<p class="modal-help">Driver: ${esc(n.Driver)} · Scope: ${esc(n.Scope)} · ${n.Internal ? 'Internal' : 'External'}</p><div class="network-list">${attached.length ? attached.map(([cid, c]) => `<div><strong>${esc(c.Name)}</strong> <span>${esc(c.IPv4Address || '')}</span> <button type="button" class="action" data-disconnect="${esc(cid)}">Uzish</button></div>`).join('') : 'Ulangan konteynerlar yo‘q'}</div><label class="network-connect">Konteynerni ulash<select id="network-container">${data.containers.map(c => `<option value="${esc(c.ID)}">${esc(c.Names)}</option>`).join('')}</select></label><button type="button" class="primary" id="network-connect">Ulash</button>`;
    if (!$('modal').open) $('modal').showModal();
    $('network-connect').onclick = () => networkAction(id, 'connect', $('network-container').value);
    $('modal-body').onclick = e => {
      let b = e.target.closest('[data-disconnect]');
      if (b) networkAction(id, 'disconnect', b.dataset.disconnect);
    };
  } catch (e) {
    notify(e.message, 'error');
  }
}
async function networkAction(id, action, container) {
  try {
    await api(`/api/v2/networks/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ container })
    });
    await refresh();
    await showNetwork(id);
    notify('Amal bajarildi', 'success');
  } catch (e) {
    notify(e.message, 'error');
  }
}
async function removeNetwork(id) {
  if (!(await confirmDialog('Tarmoq o‘chirilsinmi?', { danger: true }))) return;
  try {
    await api(`/api/v2/networks/${encodeURIComponent(id)}/remove`, { method: 'POST' });
    notify('Tarmoq o‘chirildi', 'success');
    await refresh();
  } catch (e) {
    notify(e.message, 'error');
  }
}

async function editCompose(name) {
  try {
    const { yaml } = await api(`/api/v2/compose/${encodeURIComponent(name)}`);
    openForm(
      `Compose · ${name}`,
      `<p class="modal-help">O‘zgarishlar tekshirilib, loyiha qayta qo‘llanadi.</p><label>compose.yaml<textarea id="compose-edit-yaml" rows="15">${esc(yaml)}</textarea></label>`,
      async () => {
        await api(`/api/v2/compose/${encodeURIComponent(name)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ yaml: $('compose-edit-yaml').value })
        });
      }
    );
  } catch (e) {
    notify(e.message, 'error');
  }
}

async function browseVolume(name) {
  try {
    const result = await api(`/api/v2/volumes/${encodeURIComponent(name)}/browse`);
    $('modal-title').textContent = `Volume · ${name}`;
    $('modal-body').innerHTML =
      `${result.mountpoint ? `<button type="button" class="outline" id="volume-files">Fayl menejerida ochish</button>` : ''}<p class="modal-help">Fayllar 3 darajagacha ko‘rsatiladi (ko‘pi bilan 1000 ta).</p><pre class="logs">${esc(result.entries.join('\n') || 'Bo‘sh')}</pre><a class="primary download-link" href="/api/v2/volumes/${encodeURIComponent(name)}/backup" download>Backup yuklash (.tar.gz)</a><div class="restore-area"><label>Bo‘sh volume’ga tiklash (.tar.gz, 100 MB gacha)<input type="file" id="restore-file" accept=".tar.gz,.tgz,application/gzip"></label><button type="button" class="outline" id="restore-button">Backup tiklash</button></div>`;
    if (!$('modal').open) $('modal').showModal();
    if (result.mountpoint)
      $('volume-files').onclick = () => {
        $('modal').close();
        openFiles(result.mountpoint);
      };
    $('restore-button').onclick = async () => {
      let file = $('restore-file').files[0];
      if (!file) return notify('Backup faylini tanlang');
      if (file.size > 100 * 1024 * 1024) return notify('Fayl 100 MB dan katta');
      if (!(await confirmDialog(`${name} volume’ga backup tiklansinmi? Faqat bo‘sh volume qabul qilinadi.`))) return;
      try {
        let result = await api(`/api/v2/volumes/${encodeURIComponent(name)}/restore`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/gzip' },
          body: file
        });
        notify(result.output);
        await browseVolume(name);
      } catch (e) {
        notify(e.message, 'error');
      }
    };
  } catch (e) {
    notify(e.message, 'error');
  }
}

$('context-open').onclick = async () => {
  try {
    const d = await api('/api/v2/contexts');
    $('modal-title').textContent = 'Docker muhiti';
    $('modal-body').innerHTML =
      `<p class="modal-help">Barcha ochiq oynalar uchun Docker muhiti o‘zgaradi. Context oldindan Docker CLI’da sozlangan bo‘lishi kerak.</p><div class="settings-form"><label>Muhit<select id="context-select">${d.contexts.map(c => `<option value="${esc(c.Name)}" ${c.Name === d.selected ? 'selected' : ''}>${esc(c.Name)} · ${esc(c.DockerEndpoint || '')}</option>`).join('')}</select></label><button type="button" class="primary" id="context-apply">Muhitni almashtirish</button></div>`;
    if (!$('modal').open) $('modal').showModal();
    $('context-apply').onclick = async () => {
      const name = $('context-select').value;
      if (name === d.selected) return $('modal').close();
      if (!(await confirmDialog(`Barcha ochiq oynalar Docker muhitini ${name} ga almashtirsinmi?`))) return;
      try {
        await api('/api/v2/contexts/select', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name })
        });
        selectedContainers.clear();
        expandedProjects.clear();
        $('modal').close();
        notify('Docker muhiti almashtirildi', 'success');
        await Promise.all([refresh(), refreshStats(), refreshStorage(), refreshMonitoring()]);
      } catch (e) {
        notify(e.message, 'error');
      }
    };
  } catch (e) {
    notify(e.message, 'error');
  }
};

async function loadBackups(draw = true) {
  const [result, scheduleResult] = await Promise.all([api('/api/backups'), api('/api/backups/schedules')]);
  backupSchedules = scheduleResult.schedules;
  for (const j of result.jobs) {
    if (knownJobs.get(j.id) === 'running' && j.status !== 'running')
      notify(
        j.operation === 'restore'
          ? j.status === 'done'
            ? 'Tiklash tugadi'
            : `Tiklash xatosi: ${j.error}`
          : j.status === 'done'
            ? `Backup tayyor: ${j.file}`
            : `Backup xatosi: ${j.error}`
      );
    knownJobs.set(j.id, j.status);
  }
  backupInfo = result;
  data.backups = result.files;
  if (result.jobs.some(j => j.status === 'running')) {
    if (!backupTimer) backupTimer = setInterval(() => loadBackups().catch(e => notify(e.message)), 3000);
  } else if (backupTimer) {
    clearInterval(backupTimer);
    backupTimer = null;
  }
  if (draw) render();
}
async function startBackup(type, target) {
  try {
    await api('/api/backups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, target })
    });
    notify('Backup boshlandi');
    if ((await currentUserPromise).role === 'admin') await loadBackups();
  } catch (e) {
    notify(e.message, 'error');
  }
}
async function deleteBackups(names) {
  if (!names.length) return notify('Fayllarni tanlang');
  const missing = names.some(n => !data.backups.find(x => x.name === n)?.downloaded);
  if (
    !(await confirmDialog(
      `${names.length} ta backup o‘chirilsinmi?${missing ? ' Diqqat: tanlovda hali yuklab olinmagan fayllar bor!' : ''}`,
      { danger: true }
    ))
  )
    return;
  for (const name of names)
    try {
      await api('/api/backups/file/' + encodeURIComponent(name), { method: 'DELETE' });
      selectedBackups.delete(name);
    } catch (e) {
      notify(e.message, 'error');
    }
  await loadBackups();
}
$('backup-create').onclick = async () => {
  try {
    const targets = await api('/api/backups/targets');
    $('modal-title').textContent = 'Backup olish';
    $('modal-body').innerHTML =
      `<div class="settings-form"><p class="modal-help">Ma’lumotlar bazasi dump’i izchil olinadi; ishlab turgan bazaning volume nusxasi izchil bo‘lmasligi mumkin.</p><label>Turi<select id="backup-type"><option value="volume">Volume</option><option value="database">Ma’lumotlar bazasi</option><option value="project">Loyiha</option></select></label><label>Manba<select id="backup-target"></select></label><button type="button" class="primary" id="backup-start">Backup olish</button></div>`;
    if (!$('modal').open) $('modal').showModal();
    const fill = () => {
      const type = $('backup-type').value,
        items = type === 'volume' ? targets.volumes : type === 'database' ? targets.databases : targets.projects;
      $('backup-target').innerHTML = items
        .map(x =>
          typeof x === 'string'
            ? `<option value="${esc(x)}">${esc(x)}</option>`
            : `<option value="${esc(x.id)}">${esc(x.name)} · ${esc(x.engine)}</option>`
        )
        .join('');
    };
    $('backup-type').onchange = fill;
    fill();
    $('backup-start').onclick = async () => {
      const target = $('backup-target').value;
      if (!target) return notify('Manbani tanlang');
      const type = $('backup-type').value;
      await withLoading($('backup-start'), () => startBackup(type, target));
      $('modal').close();
    };
  } catch (e) {
    notify(e.message, 'error');
  }
};
$('logout').onclick = async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } finally {
    location.href = '/login';
  }
};
$('audit-open').onclick = async () => {
  try {
    const d = await api('/api/audit');
    $('modal-title').textContent = 'Audit jurnali';
    $('modal-body').innerHTML =
      `<div class="notification-list">${d.entries.map(e => `<div class="notification-item"><div><strong>${esc(e.action)}</strong><small>${esc(fmtDate(e.time))} · ${esc(e.ip)}</small><small>${esc(JSON.stringify(Object.fromEntries(Object.entries(e).filter(([k]) => !['action', 'time', 'ip'].includes(k)))))}</small></div></div>`).join('') || 'Hodisalar yo‘q'}</div>`;
    if (!$('modal').open) $('modal').showModal();
  } catch (e) {
    notify(e.message, 'error');
  }
};

function renderOverview() {
  const events = [...monitorData.events].slice(-5).reverse();
  $('overview-events').innerHTML = events.length
    ? events
        .map(
          e =>
            `<div class="overview-event"><strong>${esc(eventMessage(e))}</strong><small>${esc(fmtDate(e.time))}</small></div>`
        )
        .join('')
    : '<p>Hozircha hodisalar yo‘q</p>';
  $('overview-backups').innerHTML =
    `<p>Backup fayllari: <strong>${data.backups.length}</strong></p><p>Yuklab olinmagan hajm: <strong>${readableBytes(data.backups.filter(x => !x.downloaded).reduce((n, x) => n + x.size, 0))}</strong></p><p>Bo‘sh disk joyi: <strong>${backupInfo.disk.free == null ? '—' : readableBytes(backupInfo.disk.free)}</strong></p><p>Keyingi jadval: <strong>${esc(backupDate(backupSchedules.filter(s => s.nextRun).sort((a, b) => a.nextRun.localeCompare(b.nextRun))[0]?.nextRun))}</strong></p><p>Oxirgi jadval natijasi: <strong>${esc(backupLastResult())}</strong></p>`;
}
function renderEmpty(query, filter) {
  const labels = {
      projects: 'Hozircha loyihalar yo‘q',
      containers: 'Hozircha konteynerlar yo‘q',
      images: 'Hozircha image’lar yo‘q',
      networks: 'Hozircha tarmoqlar yo‘q',
      volumes: 'Hozircha volume’lar yo‘q',
      backups: 'Hozircha backuplar yo‘q'
    },
    actions = {
      projects: ['＋ Compose', 'compose-open'],
      containers: ['＋ Konteyner', 'container-open'],
      images: ['Image yuklash', 'pull-open'],
      networks: ['＋ Tarmoq', 'network-create'],
      backups: ['＋ Backup olish', 'backup-create']
    },
    filtered = !!query || filter !== 'all';
  $('empty-title').textContent = filtered ? 'Hech narsa topilmadi' : labels[tab];
  $('empty-desc').textContent = filtered ? 'Qidiruv yoki filtrni o‘zgartiring.' : 'Yangi resurs qo‘shing.';
  const action = actions[tab];
  $('empty-action').hidden = filtered || !action;
  if (action) {
    $('empty-action').textContent = action[0];
    $('empty-action').onclick = () => $(action[1]).click();
  }
}
$('overview-backups-open').onclick = () => document.querySelector('[data-tab="backups"]').click();
const menu = $('menu-open'),
  sidebar = $('sidebar'),
  overlay = $('drawer-overlay');
function closeDrawer() {
  sidebar.classList.remove('open');
  overlay.hidden = true;
  menu.setAttribute('aria-expanded', 'false');
  menu.focus();
}
menu.onclick = () => {
  sidebar.classList.add('open');
  overlay.hidden = false;
  menu.setAttribute('aria-expanded', 'true');
  sidebar.querySelector('.nav').focus();
};
overlay.onclick = closeDrawer;
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && sidebar.classList.contains('open')) closeDrawer();
});
sidebar.querySelectorAll('.nav').forEach(b =>
  b.addEventListener('click', () => {
    if (sidebar.classList.contains('open')) closeDrawer();
  })
);
$('confirm-modal').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    $('confirm-modal').close('confirm');
  }
});

const accountTrigger = $('account-open'),
  accountDropdown = $('account-dropdown');
function closeAccountMenu(returnFocus = false) {
  accountDropdown.hidden = true;
  accountTrigger.setAttribute('aria-expanded', 'false');
  if (returnFocus) accountTrigger.focus();
}
accountTrigger.insertAdjacentHTML('beforeend', `<span class="mobile-more">${icon('more')}</span>`);
accountTrigger.onclick = () => {
  const opening = accountDropdown.hidden;
  accountDropdown.hidden = !opening;
  accountTrigger.setAttribute('aria-expanded', String(opening));
  if (opening) accountDropdown.querySelector('button').focus();
};
accountDropdown.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const target = button.dataset.menuAction;
  closeAccountMenu();
  if (target) $(target).click();
});
document.addEventListener('click', e => {
  if (!e.target.closest('.account-menu') && !accountDropdown.hidden) closeAccountMenu();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !accountDropdown.hidden) {
    e.preventDefault();
    closeAccountMenu(true);
  }
});

let hostRange = '1h',
  hostProcesses = [],
  hostPorts = [],
  hostPoints = [],
  hostBusy = false,
  processBusy = false;
const percent = n => (Number.isFinite(n) ? n.toFixed(1) + '%' : '—');
const bar = n =>
  `<div class="host-bar"><i class="${n >= 90 ? 'red' : n >= 80 ? 'amber' : ''} width-${Math.round(Math.max(0, Math.min(100, n || 0)))}"></i></div>`;
const duration = n => `${Math.floor(n / 86400)} kun ${Math.floor((n % 86400) / 3600)} soat`;
function hostGraph(id, points, keys, labels, format) {
  const values = points.map(p => ({ time: p.time, value: p[keys[0]] || 0 }));
  graph(id, values, '#347def', format);
  const canvas = $(id),
    ctx = canvas.getContext('2d'),
    width = canvas.clientWidth || 350,
    height = canvas.clientHeight || 150,
    left = 64,
    right = 12,
    top = 12,
    bottom = 25,
    w = width - left - right,
    h = height - top - bottom,
    max = Math.max(1, ...points.flatMap(p => keys.map(k => p[k] || 0))) * 1.15;
  graph(
    id,
    points.map(p => ({ time: p.time, value: Math.max(...keys.map(k => p[k] || 0)) })),
    'transparent',
    format
  );
  keys.forEach((key, j) => {
    ctx.strokeStyle = ['#347def', '#e39928'][j];
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = left + (points.length === 1 ? 0 : (i * w) / (points.length - 1)),
        y = top + h - ((p[key] || 0) / max) * h;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  });
  canvas.title = labels.join(' / ');
  canvas.onmousemove = e => {
    if (!points.length) return;
    const rect = canvas.getBoundingClientRect(),
      i = Math.max(
        0,
        Math.min(points.length - 1, Math.round(((e.clientX - rect.left - left) / w) * (points.length - 1)))
      ),
      p = points[i];
    canvas.title = fmtDate(p.time) + ' · ' + keys.map((k, j) => labels[j] + ': ' + format(p[k] || 0)).join(' · ');
  };
}
function drawHostHistory() {
  if (tab !== 'server') return;
  hostGraph('host-cpu', hostPoints, ['cpu'], ['CPU'], percent);
  hostGraph('host-mem', hostPoints, ['mem'], ['RAM'], percent);
  hostGraph('host-net', hostPoints, ['rx', 'tx'], ['RX', 'TX'], n => readableBytes(Math.round(n)) + '/s');
  hostGraph('host-io', hostPoints, ['read', 'write'], ['O‘qish', 'Yozish'], n => readableBytes(Math.round(n)) + '/s');
}
let gaugeHostSummary = null;
let gaugeRules = {};
const gaugeRuleDefaults = { cpu: 90, ram: 90, disk: 90, temperature: 80, load: 1 };
let gaugeNetworkPoints = [];
const gaugeInstances = new Map();

function setGauge(parent, key, options) {
  let instance = gaugeInstances.get(key);
  if (!instance) {
    const element = document.createElement('div');
    element.className = 'gauge-card';
    parent.appendChild(element);
    instance = gauge(element, options);
    gaugeInstances.set(key, instance);
  }
  instance.update(options.value, options);
}

function gaugeZones(rule, max) {
  const setting = gaugeRules[rule] || {};
  const threshold =
    setting.enabled !== false && Number(setting.threshold ?? gaugeRuleDefaults[rule]) * (rule === 'load' ? max : 1);
  if (!(threshold > 0 && threshold <= max)) return undefined;
  return [threshold * 0.8, threshold];
}

function roundedGaugeMax(value) {
  if (!(value > 0)) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / magnitude) * magnitude;
}

function updateContainerGauges(last) {
  const parent = $('container-gauges');
  const cpuMax = Math.max(100, (gaugeHostSummary?.cpu?.count || 1) * 100);
  const ramMax = gaugeHostSummary?.memory?.total || 1;
  setGauge(parent, 'container-cpu', { label: 'Konteyner CPU', value: last?.cpu, max: cpuMax, unit: '%' });
  setGauge(parent, 'container-ram', {
    label: 'Konteyner RAM',
    value: gaugeHostSummary?.memory?.total && last ? last.ram / 1073741824 : null,
    max: ramMax / 1073741824,
    format: value => readableBytes(value * 1073741824),
    extra:
      gaugeHostSummary?.memory?.total && last
        ? `${readableBytes(last.ram)} / ${readableBytes(ramMax)} (server RAM)`
        : ''
  });
}

function renderHost(s) {
  if (!s) return;
  gaugeHostSummary = s;
  if (!gaugeInstances.has('overview-cpu')) $('overview-server-data').replaceChildren();
  const m = s.memory;
  const root = s.disks.find(d => d.mount === '/');
  const cpu = s.cpu;
  const ramPercent = m.total ? (m.used / m.total) * 100 : null;
  const network =
    Number.isFinite(s.network.rx) && Number.isFinite(s.network.tx) ? (s.network.rx + s.network.tx) / 1048576 : null;
  const recent = gaugeNetworkPoints.filter(
    p => (typeof p.time === 'number' ? p.time : Date.parse(p.time)) >= Date.now() - 3600000
  );
  const networkMax = roundedGaugeMax(Math.max(network || 0, ...recent.map(p => ((p.rx || 0) + (p.tx || 0)) / 1048576)));
  const common = [
    {
      key: 'cpu',
      label: 'CPU',
      value: cpu.percent,
      max: 100,
      unit: '%',
      extra: `${cpu.count} yadro · ${cpu.model}`,
      zones: gaugeZones('cpu', 100)
    },
    {
      key: 'ram',
      label: 'RAM',
      value: ramPercent,
      max: 100,
      unit: '%',
      extra: `${readableBytes(m.used)} / ${readableBytes(m.total)}`,
      zones: gaugeZones('ram', 100)
    },
    {
      key: 'disk',
      label: 'Disk',
      value: root?.percent,
      max: 100,
      unit: '%',
      extra: root ? `${readableBytes(root.used)} / ${readableBytes(root.total)}` : '',
      zones: gaugeZones('disk', 100)
    },
    {
      key: 'temperature',
      label: 'Harorat',
      value: s.temperature.max,
      max: 100,
      unit: ' °C',
      zones: gaugeZones('temperature', 100)
    }
  ];
  for (const options of common) {
    if (options.key === 'temperature' && options.value == null && !gaugeInstances.has('host-temperature')) continue;
    setGauge($('host-cards'), 'host-' + options.key, options);
    setGauge($('overview-server-data'), 'overview-' + options.key, options);
  }
  setGauge($('host-cards'), 'host-load', {
    label: 'Yuklama (1 daq.)',
    value: s.load[0],
    max: cpu.count || 1,
    extra: `${cpu.count} yadro`,
    zones: gaugeZones('load', cpu.count || 1)
  });
  setGauge($('host-cards'), 'host-network', {
    label: 'Tarmoq',
    value: network,
    max: networkMax,
    unit: ' MiB/s',
    extra: `↓ ${readableBytes(Math.round(s.network.rx))}/s · ↑ ${readableBytes(Math.round(s.network.tx))}/s`
  });
  let uptime = $('host-uptime');
  if (!uptime) {
    uptime = document.createElement('div');
    uptime.id = 'host-uptime';
    uptime.className = 'stat';
    $('host-cards').appendChild(uptime);
  }
  uptime.textContent = `Ishlash vaqti: ${duration(s.uptime)} · ${s.distro} · ${s.kernel} · ${s.hostname}`;
  $('host-disks').innerHTML = s.disks
    .map(
      d =>
        `<tr><td>${esc(d.mount)}</td><td>${esc(d.device)}</td><td>${esc(d.fs)}</td><td>${readableBytes(d.used)} / ${readableBytes(d.total)}</td><td>${percent(d.percent)} ${bar(d.percent)}</td><td>${percent(d.inodes)}</td></tr>`
    )
    .join('');
  drawMonitoring();
}

adminOnly(() => api('/api/alerts/settings'))
  .then(settings => {
    if (!settings) return;
    gaugeRules = settings.rules || {};
    if (gaugeHostSummary) renderHost(gaugeHostSummary);
  })
  .catch(() => {});

function renderHostProcesses() {
  const q = $('host-search').value.toLowerCase();
  $('host-processes').innerHTML = hostProcesses
    .filter(p => JSON.stringify(p).toLowerCase().includes(q))
    .map(
      p =>
        `<tr><td>${p.pid}</td><td>${esc(p.name)}</td><td>${esc(p.user)}</td><td>${percent(p.cpu)}</td><td>${readableBytes(p.rss)}</td><td>${p.container ? `<button class="details-link" data-host-container="${esc(p.container)}">${esc(p.container)}</button>` : '—'}</td><td class="host-command" title="${esc(p.cmd)}">${esc(p.cmd || '—')}</td><td><button class="action danger" data-host-signal="${p.pid}" title="Jarayonni to‘xtatish">${icon('stop')}</button></td></tr>`
    )
    .join('');
}
function renderHostPorts() {
  $('host-ports').innerHTML = hostPorts
    .filter(p => !$('host-public').checked || p.scope === 'public')
    .map(
      p =>
        `<tr><td>${esc(p.proto)}</td><td>${esc(p.address)}</td><td>${p.port}</td><td>${esc(p.process || '—')}${p.pid ? ' / ' + p.pid : ''}</td><td><span class="tag ${p.scope === 'public' ? 'problem' : 'stopped'}">${p.scope === 'public' ? 'Ochiq' : 'Ichki'}</span></td></tr>`
    )
    .join('');
}
async function loadHostProcesses() {
  if (processBusy || tab !== 'server' || document.hidden) return;
  processBusy = true;
  try {
    hostProcesses = (await api('/api/host/processes?limit=60&sort=' + $('host-sort').value)).processes;
    renderHostProcesses();
  } catch (e) {
    $('host-error').hidden = false;
    $('host-error').textContent = 'Server ma’lumotlari olinmadi: ' + e.message;
  } finally {
    processBusy = false;
  }
}
async function loadHost() {
  if (hostBusy || tab !== 'server' || document.hidden) return;
  hostBusy = true;
  try {
    const [s, h, p, networkHistory] = await Promise.all([
      api('/api/host/summary'),
      api('/api/host/history?range=' + hostRange),
      api('/api/host/ports'),
      api('/api/host/history?range=1h')
    ]);
    gaugeNetworkPoints = networkHistory.points;
    renderHost(s);
    hostPoints = h.points;
    hostPorts = p.ports;
    drawHostHistory();
    renderHostPorts();
    $('host-error').hidden = true;
    loadHostProcesses();
  } catch (e) {
    $('host-error').hidden = false;
    $('host-error').textContent = 'Server ma’lumotlari olinmadi: ' + e.message;
  } finally {
    hostBusy = false;
  }
}
$('overview-server-open').onclick = () => document.querySelector('[data-tab="server"]').click();
document.querySelector('[data-tab="server"]').addEventListener('click', loadHost);
$('host-range').onclick = e => {
  const range = e.target.dataset.range;
  if (range) {
    hostRange = range;
    loadHost();
  }
};
$('host-search').oninput = renderHostProcesses;
$('host-sort').onchange = loadHostProcesses;
$('host-public').onchange = renderHostPorts;
$('host-processes').onclick = async e => {
  const pid = e.target.closest('[data-host-signal]')?.dataset.hostSignal;
  if (pid) {
    if (!(await confirmDialog(`${pid} jarayoniga TERM signali yuborilsinmi?`, { danger: true }))) return;
    try {
      await api('/api/host/processes/' + pid + '/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signal: 'TERM' })
      });
      if (await confirmDialog('Agar jarayon to‘xtamagan bo‘lsa, KILL yuborilsinmi?', { danger: true }))
        await api('/api/host/processes/' + pid + '/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ signal: 'KILL' })
        });
      loadHostProcesses();
    } catch (e) {
      notify(e.message, 'error');
    }
    return;
  }
  const id = e.target.dataset.hostContainer;
  if (!id) return;
  document.querySelector('[data-tab="containers"]').click();
  $('search').value = id;
  render();
};
setInterval(() => {
  if ($('host-auto').checked) loadHostProcesses();
}, 5000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && tab === 'server') loadHost();
});
window.addEventListener('resize', drawHostHistory);
api('/api/host/summary')
  .then(renderHost)
  .catch(() => {});

Object.assign(dictionary, {
  Xizmatlar: 'Services',
  Taymerlar: 'Timers',
  'Server terminali': 'Server terminal',
  'Sudo rejimi': 'Sudo mode',
  Sessiyalar: 'Sessions',
  'Joriy sessiya': 'Current session',
  Chiqarish: 'Revoke',
  'Boshqa sessiyalarni yopish': 'Revoke other sessions',
  '2FA tasdig‘i': '2FA verification',
  'Kirishda ishlatilgan kodni qayta ishlatib bo‘lmaydi; keyingi kodni kuting.':
    'A login code cannot be reused; wait for the next code.',
  Hammasi: 'All',
  Xato: 'Failed',
  'O‘chirilgan': 'Disabled',
  Holat: 'Status',
  'Avtomatik ishga tushirish': 'Autostart',
  Amallar: 'Actions',
  'Nomi va tavsif': 'Name and description',
  'Keyingi ishga tushish': 'Next run',
  'Oxirgi ishga tushish': 'Last run',
  Daraja: 'Priority',
  'Vaqt oralig‘i': 'Time range',
  'Xato va yuqori': 'Error and above',
  'Ogohlantirish va yuqori': 'Warning and above',
  Jonli: 'Live',
  Nusxalash: 'Copy',
  'Yuklab olish (.txt)': 'Download (.txt)',
  'Jarayonni to‘xtatish': 'Stop process',
  'Boshqa sessiyalar yopilsinmi?': 'Revoke other sessions?',
  'Xizmatni boshqarish': 'Manage service',
  'Tasdiqlash ma’lumoti noto‘g‘ri': 'Verification failed',
  Parol: 'Password'
});
let sudoUntil = 0,
  sudoPromise = null,
  authInfo = { totp: true };
function updateSudo() {
  const seconds = Math.max(0, Math.ceil((sudoUntil - Date.now()) / 1000));
  $('sudo-pill').hidden = !seconds;
  if (seconds)
    $('sudo-pill').textContent =
      (settings.language === 'en' ? 'Sudo mode: ' : 'Sudo rejimi: ') +
      Math.floor(seconds / 60) +
      ':' +
      String(seconds % 60).padStart(2, '0');
}
currentUserPromise
  .then(x => {
    authInfo = x;
    sudoUntil = x.sudoUntil;
    updateSudo();
  })
  .catch(() => {});
setInterval(updateSudo, 1000);
function requestSudo() {
  if (sudoPromise) return sudoPromise;
  sudoPromise = new Promise((resolve, reject) => {
    const dialog = $('sudo-modal'),
      row = $('sudo-digits'),
      password = $('sudo-password'),
      error = $('sudo-error');
    let done = false,
      submitting = false;
    row.innerHTML = Array.from(
      { length: 6 },
      () => '<input inputmode="numeric" autocomplete="one-time-code" aria-label="Raqam">'
    ).join('');
    const digits = [...row.children];
    row.hidden = !authInfo.totp;
    password.hidden = authInfo.totp;
    password.value = '';
    error.hidden = true;
    $('sudo-hint').hidden = !authInfo.totp;
    const clear = () => digits.forEach(x => (x.value = ''));
    async function submit() {
      if (submitting || (authInfo.totp && digits.some(x => !x.value))) return;
      submitting = true;
      try {
        const response = await fetch('/api/auth/sudo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            authInfo.totp ? { code: digits.map(x => x.value).join('') } : { password: password.value }
          )
        });
        const data = await response.json();
        if (!response.ok) {
          error.textContent = data.error;
          error.hidden = false;
          clear();
          row.classList.remove('shake');
          void row.offsetWidth;
          row.classList.add('shake');
          digits[0].focus();
          return;
        }
        sudoUntil = data.sudoUntil;
        updateSudo();
        done = true;
        dialog.close();
        resolve();
      } catch (e) {
        error.textContent = e.message;
        error.hidden = false;
      } finally {
        submitting = false;
      }
    }
    digits.forEach((el, i) => {
      el.oninput = () => {
        let v = el.value.replace(/\D/g, '');
        if (v.length === 6) digits.forEach((d, n) => (d.value = v[n]));
        else {
          el.value = v.slice(-1);
          if (el.value && i < 5) digits[i + 1].focus();
        }
        if (digits.every(d => d.value)) submit();
      };
      el.onpaste = e => {
        const v = e.clipboardData.getData('text').replace(/\D/g, '');
        if (v.length === 6) {
          e.preventDefault();
          digits.forEach((d, n) => (d.value = v[n]));
          submit();
        }
      };
      el.onkeydown = e => {
        if (e.key === 'Backspace' && !el.value && i) {
          e.preventDefault();
          digits[i - 1].value = '';
          digits[i - 1].focus();
        }
      };
    });
    $('sudo-form').onsubmit = e => {
      e.preventDefault();
      submit();
    };
    $('sudo-cancel').onclick = () => dialog.close();
    dialog.addEventListener(
      'close',
      () => {
        if (!done) reject(Error('Tasdiqlash bekor qilindi'));
      },
      { once: true }
    );
    dialog.showModal();
    (authInfo.totp ? digits[0] : password).focus();
  }).finally(() => {
    sudoPromise = null;
  });
  return sudoPromise;
}
async function loadSessions() {
  try {
    const { sessions } = await api('/api/auth/sessions');
    if (!$('session-list')) return;
    $('session-list').innerHTML = sessions
      .map(
        s =>
          `<div class="session-row">${esc(s.ip)} · ${esc(s.userAgent)}<br>${esc(fmtDate(s.created))} · ${s.current ? 'Joriy sessiya' : `<button type="button" class="action" data-revoke="${s.id}">Chiqarish</button>`}</div>`
      )
      .join('');
    $('session-list').onclick = async e => {
      const id = e.target.dataset.revoke;
      if (id && (await confirmDialog('Sessiya yopilsinmi?', { danger: true }))) {
        await api('/api/auth/sessions/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id })
        });
        loadSessions();
      }
    };
  } catch (e) {
    notify(e.message, 'error');
  }
}
$('host-terminal-open').onclick = () => openTerminal(null);
let services = [],
  journalRows = [],
  journalCursor = '',
  journalBusy = false,
  journalUnitPending = '';
async function fetchServices() {
  try {
    services = (await api('/api/host/services')).services;
    $('nav-failed').textContent = services.filter(x => x.active === 'failed').length;
  } catch (e) {
    notify(e.message, 'error');
  }
}
function serviceRows() {
  const q = $('service-search').value.toLowerCase(),
    filter = $('service-filter').value;
  $('service-rows').innerHTML = services
    .filter(
      s =>
        (s.unit + ' ' + s.description).toLowerCase().includes(q) &&
        (filter === 'all' ||
          (filter === 'active'
            ? s.active === 'active'
            : filter === 'failed'
              ? s.active === 'failed'
              : s.enabled === 'disabled'))
    )
    .map(
      s =>
        `<tr data-unit="${esc(s.unit)}"><td><strong>${esc(s.unit)}</strong><br>${esc(s.description)}</td><td><span class="tag ${s.active === 'failed' ? 'problem' : s.active === 'active' ? '' : 'stopped'}">${esc(s.active)}</span></td><td>${esc(s.enabled || '—')}</td><td>${[
          ['start', 'play', 'Ishga tushirish'],
          ['stop', 'stop', 'To‘xtatish'],
          ['restart', 'restart', 'Qayta ishga tushirish'],
          ['logs', 'logs', 'Loglar']
        ]
          .map(
            ([a, i, l]) =>
              `<button class="action icon-action" data-service-action="${a}" title="${l}">${icon(i)}</button>`
          )
          .join('')}</td></tr>`
    )
    .join('');
}
async function serviceDetail(unit) {
  try {
    const d = await api('/api/host/services/' + encodeURIComponent(unit)),
      s = d.service;
    $('modal-title').textContent = unit;
    $('modal-body').innerHTML =
      `<div class="details-grid">${['Description', 'LoadState', 'ActiveState', 'SubState', 'UnitFileState', 'MainPID', 'ExecMainStartTimestamp', 'MemoryCurrent', 'CPUUsageNSec', 'TasksCurrent', 'FragmentPath', 'Restart', 'NRestarts'].map(k => `<div><strong>${esc(k)}</strong>: ${esc(s[k] || '—')}</div>`).join('')}</div><div>${['enable', 'disable', 'reload'].map(a => `<button type="button" class="action" data-detail-action="${a}">${a}</button>`).join(' ')}</div><pre class="logs">${esc(d.logs.map(x => x.message).join('\n'))}</pre>`;
    if (!$('modal').open) $('modal').showModal();
    $('modal-body').onclick = async e => {
      const a = e.target.dataset.detailAction;
      if (a) await serviceAction(unit, a);
    };
  } catch (e) {
    notify(e.message, 'error');
  }
}
async function serviceAction(unit, action) {
  if (!(await confirmDialog(`${unit}: ${action}?`, { danger: action === 'stop' || action === 'disable' }))) return;
  try {
    await api('/api/host/services/' + encodeURIComponent(unit) + '/' + action, { method: 'POST' });
    await fetchServices();
    if (tab === 'services' && $('service-rows')) serviceRows();
    notify('Amal bajarildi', 'success');
  } catch (e) {
    notify(e.message, 'error');
  }
}
async function showServices() {
  await fetchServices();
  if (tab !== 'services') return;
  $('manage-page').innerHTML =
    `<div class="monitor-panel"><button class="action" id="services-segment">Xizmatlar</button> <button class="action" id="timers-segment">Taymerlar</button> <button class="action" id="cron-segment">Cron</button><div id="service-content"><input class="filter" id="service-search" placeholder="Qidirish..."><select class="filter" id="service-filter"><option value="all">Hammasi</option><option value="active">Ishlayapti</option><option value="failed">Xato</option><option value="disabled">O‘chirilgan</option></select><div class="table-wrap"><table><thead><tr><th>Nomi va tavsif</th><th>Holat</th><th>Avtomatik ishga tushirish</th><th>Amallar</th></tr></thead><tbody id="service-rows"></tbody></table></div></div></div>`;
  serviceRows();
  $('cron-segment').onclick = showCron;
  resetCronView();
  $('service-search').oninput = serviceRows;
  $('service-filter').onchange = serviceRows;
  $('services-segment').onclick = showServices;
  $('timers-segment').onclick = async () => {
    try {
      const { timers } = await api('/api/host/timers');
      $('service-content').innerHTML =
        `<div class="table-wrap"><table><thead><tr><th>Nomi va tavsif</th><th>Keyingi ishga tushish</th><th>Oxirgi ishga tushish</th></tr></thead><tbody>${timers
          .map(t => {
            const when = v => (v && /^\d{4}-\d\d-\d\dT/.test(v) ? fmtDate(v) : v || '—');
            return `<tr><td>${esc(t.unit)}</td><td>${esc(when(t.next))}</td><td>${esc(when(t.last))}</td></tr>`;
          })
          .join('')}</tbody></table></div>`;
    } catch (e) {
      notify(e.message, 'error');
    }
  };
  $('service-rows').onclick = e => {
    const row = e.target.closest('[data-unit]');
    if (!row) return;
    const action = e.target.closest('[data-service-action]')?.dataset.serviceAction;
    if (action === 'logs') {
      journalUnitPending = row.dataset.unit;
      document.querySelector('[data-tab="journal"]').click();
    } else if (action) serviceAction(row.dataset.unit, action);
    else serviceDetail(row.dataset.unit);
  };
}
function journalText() {
  return journalRows.map(x => `${fmtDate(x.time)} ${x.unit} [${x.priority}] ${x.message}`).join('\n');
}
async function loadJournal(append = false) {
  if (journalBusy || tab !== 'journal') return;
  journalBusy = true;
  try {
    const params = new URLSearchParams({
      unit: $('journal-unit').value,
      priority: $('journal-priority').value,
      since: $('journal-since').value,
      q: $('journal-q').value,
      limit: '200'
    });
    if (append && journalCursor) params.set('after', journalCursor);
    const d = await api('/api/host/journal?' + params);
    journalCursor = d.cursor || '';
    journalRows = (append ? [...journalRows, ...d.entries] : d.entries).slice(-1000);
    $('journal-list').innerHTML = journalRows
      .map(
        x =>
          `<div class="journal-line priority-${x.priority}">${esc(fmtDate(x.time))} ${esc(x.unit)} [${esc(x.priority)}] ${esc(x.message)}</div>`
      )
      .join('');
  } catch (e) {
    notify(e.message, 'error');
  } finally {
    journalBusy = false;
  }
}
async function showJournal() {
  await fetchServices();
  if (tab !== 'journal') return;
  journalRows = [];
  journalCursor = '';
  $('manage-page').innerHTML =
    `<section class="monitor-panel"><select class="filter" id="journal-unit"><option value="">Hammasi</option>${services.map(s => `<option value="${esc(s.unit)}">${esc(s.unit)}</option>`).join('')}</select> <select class="filter" id="journal-priority"><option value="">Daraja: Hammasi</option><option value="3">Xato va yuqori</option><option value="4">Ogohlantirish va yuqori</option></select> <select class="filter" id="journal-since"><option value="15m">15 daqiqa</option><option value="1h">1 soat</option><option value="6h">6 soat</option><option value="24h">24 soat</option><option value="7d">7 kun</option></select> <input id="journal-q" class="filter" placeholder="Qidirish..."><label><input type="checkbox" id="journal-live"> Jonli</label> <button class="action" id="journal-copy">Nusxalash</button> <button class="action" id="journal-download">Yuklab olish (.txt)</button><div id="journal-list" class="journal-list"></div></section>`;
  for (const id of ['journal-unit', 'journal-priority', 'journal-since']) $(id).onchange = () => loadJournal(false);
  $('journal-q').onchange = () => loadJournal(false);
  if (journalUnitPending) {
    $('journal-unit').value = journalUnitPending;
    journalUnitPending = '';
  }
  $('journal-copy').onclick = () => navigator.clipboard.writeText(journalText()).catch(e => notify(e.message, 'error'));
  $('journal-download').onclick = () => {
    const u = URL.createObjectURL(new Blob([journalText()], { type: 'text/plain' })),
      a = document.createElement('a');
    a.href = u;
    a.download = 'journal.txt';
    a.click();
    URL.revokeObjectURL(u);
  };
  loadJournal(false);
}
document.querySelector('[data-tab="services"]').addEventListener('click', showServices);
document.querySelector('[data-tab="journal"]').addEventListener('click', showJournal);
setInterval(() => {
  if (tab === 'journal' && $('journal-live')?.checked && !document.hidden) loadJournal(true);
}, 3000);
fetchServices();

Object.assign(dictionary, {
  Yuqori: 'High',
  'O‘rta': 'Medium',
  Past: 'Low',
  Yaxshi: 'Good',
  Xavfsizlik: 'Security',
  'SSH kirishlar': 'SSH logins',
  Firewall: 'Firewall',
  Fail2ban: 'Fail2ban',
  Foydalanuvchilar: 'Users',
  Yangilanishlar: 'Updates',
  'O‘rnatilmagan': 'Not installed',
  Bloklash: 'Ban',
  'Blokdan chiqarish': 'Unban',
  'Qoida qo‘shish': 'Add rule',
  'Kalit qo‘shish': 'Add key',
  Muvaffaqiyatsiz: 'Failed',
  Muvaffaqiyatli: 'Accepted',
  'Xavfsizlik yangilanishlari': 'Security updates',
  'Qayta yuklash kerak': 'Reboot required',
  'Ro‘yxatni yangilash': 'Refresh list',
  'Hammasini yangilash': 'Upgrade all',
  Kirishlar: 'Logins',
  Manba: 'Source',
  Izoh: 'Comment',
  Port: 'Port',
  Protokol: 'Protocol',
  Ruxsat: 'Allow',
  'Rad etish': 'Deny',
  Cheklash: 'Limit',
  Ball: 'Score',
  'Faol emas': 'Inactive',
  Faol: 'Active',
  'Oxirgi kirish': 'Last login',
  Kalitlar: 'Keys',
  Yoqish: 'Enable',
  'O‘chirish': 'Delete',
  'O‘chirish vaqti': 'Disable',
  'Qo‘shish': 'Add',
  'Yetti kun': 'Seven days',
  'Bir kun': 'One day'
});
let securityTab = 'overview',
  securityDays = '1';
const severityLabels = { high: 'Yuqori', medium: 'O‘rta', low: 'Past', ok: 'Yaxshi' };
const securityLabels = {
  overview: 'Holat',
  ssh: 'SSH kirishlar',
  firewall: 'Firewall',
  fail2ban: 'Fail2ban',
  users: 'Foydalanuvchilar',
  updates: 'Yangilanishlar'
};
function securityTable(head, rows) {
  return `<div class="table-wrap"><table><thead><tr>${head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function securityButton(label, action, attrs = '') {
  return `<button type="button" class="action" data-security-action="${action}" ${attrs}>${label}</button>`;
}
async function loadSecurity() {
  try {
    const d = await api('/api/security/' + securityTab + (securityTab === 'ssh' ? '?days=' + securityDays : ''));
    if (tab !== 'security') return;
    const pane = $('security-page');
    let content = '';
    if (securityTab === 'overview') {
      const high = d.findings.filter(x => x.severity === 'high').length;
      $('nav-security').textContent = high;
      content =
        `<div class="security-score">${d.score}<small> / 100</small></div>` +
        d.findings
          .map(
            f =>
              `<button type="button" class="security-finding" data-security-tab="${esc(f.tab)}"><span class="security-severity severity-${esc(f.severity)}">${esc(severityLabels[f.severity] || f.severity)}</span><span class="security-finding-text"><strong>${esc(f.title)}</strong> · ${esc(f.detail)}</span>${icon('chevron-right')}</button>`
          )
          .join('');
    }
    if (securityTab === 'ssh') {
      const max = Math.max(1, ...d.histogram.map(x => x.count));
      content =
        `<div class="host-cards"><div class="stat">Muvaffaqiyatsiz <strong>${d.totals.failed}</strong></div><div class="stat">Muvaffaqiyatli <strong>${d.totals.accepted}</strong></div></div><select id="security-days" class="filter"><option value="1" ${securityDays === '1' ? 'selected' : ''}>Bir kun</option><option value="7" ${securityDays === '7' ? 'selected' : ''}>Yetti kun</option></select><div class="security-chart">${d.histogram.map(x => `<i title="${esc(fmtDate(x.time))}: ${x.count}" class="height-${Math.round(Math.max(2, Math.min(100, (x.count / max) * 100)))}"></i>`).join('')}</div><h2>IP</h2>` +
        securityTable(
          ['IP', 'Muvaffaqiyatsiz', 'Foydalanuvchilar', 'Vaqt', 'Amallar'],
          d.attackers.map(
            x =>
              `<tr><td>${esc(x.ip)}</td><td>${x.count}</td><td>${esc(x.users.join(', '))}</td><td>${esc(fmtDate(x.last))}</td><td>${securityButton('Bloklash', 'block', `data-ip="${esc(x.ip)}"`)}</td></tr>`
          )
        ) +
        `<h2>Kirishlar</h2>` +
        securityTable(
          ['Vaqt', 'Foydalanuvchi', 'IP', 'Usul'],
          d.logins.map(
            x =>
              `<tr><td>${esc(fmtDate(x.time))}</td><td>${esc(x.user)}</td><td>${esc(x.ip)}</td><td>${esc(x.method)}</td></tr>`
          )
        );
    }
    if (securityTab === 'firewall') {
      content = !d.installed
        ? 'O‘rnatilmagan'
        : `<p>${d.active ? 'Faol' : 'Faol emas'} · ${esc(d.defaults.incoming)} / ${esc(d.defaults.outgoing)} · SSH ${d.ssh.port}</p>${securityButton(d.active ? 'O‘chirish' : 'Yoqish', d.active ? 'disable' : 'enable')}` +
          securityTable(
            ['#', 'Port', 'Amal', 'Manba', 'Izoh', 'Amallar'],
            d.rules.map(
              x =>
                `<tr><td>${x.num}</td><td>${esc(x.to)}</td><td>${esc(x.action)}</td><td>${esc(x.from)}</td><td>${esc(x.comment)}</td><td>${securityButton('O‘chirish', 'delete-rule', `data-num="${x.num}"`)}</td></tr>`
            )
          ) +
          `<h2>Qoida qo‘shish</h2><form id="security-rule" class="settings-form"><label>Ruxsat<select name="action"><option value="allow">Ruxsat</option><option value="deny">Rad etish</option><option value="limit">Cheklash</option></select></label><label>Port<input class="modal-input" name="port" required></label><label>Protokol<select name="proto"><option value="tcp">TCP</option><option value="udp">UDP</option><option value="any">Any</option></select></label><label>Manba<input class="modal-input" name="from" value="any" required></label><label>Izoh<input class="modal-input" name="comment" maxlength="60"></label><button class="primary">Qo‘shish</button></form>`;
    }
    if (securityTab === 'fail2ban') {
      content = !d.installed
        ? 'O‘rnatilmagan'
        : d.jails
            .map(
              j =>
                `<div class="stat"><h2>${esc(j.name)}</h2><p>${j.currentlyFailed} / ${j.totalFailed} · ${j.currentlyBanned} / ${j.totalBanned}</p>${j.banned.map(ip => `<p>${esc(ip)} ${securityButton('Blokdan chiqarish', 'unban', `data-jail="${esc(j.name)}" data-ip="${esc(ip)}"`)}</p>`).join('')}</div>`
            )
            .join('') +
          `<form id="security-ban" class="settings-form"><label>Jail<select name="jail">${d.jails.map(j => `<option>${esc(j.name)}</option>`).join('')}</select></label><label>IP<input name="ip" class="modal-input" required></label><button class="primary">Bloklash</button></form>`;
    }
    if (securityTab === 'users') {
      content =
        d.users
          .map(
            u =>
              `<details class="session-row"><summary>${u.online ? '🟢 ' : ''}<strong>${esc(u.name)}</strong> ${u.sudo ? '<span class="tag">sudo</span>' : ''} · ${esc(u.lastLogin || '—')}</summary><p>${esc(u.home)} · ${esc(u.shell)} · ${esc(u.groups.join(', '))}</p><h3>Kalitlar</h3>${u.keys.map(k => `<p>${esc(k.type)} · ${esc(k.fingerprint)} · ${esc(k.comment)} ${securityButton('O‘chirish', 'delete-key', `data-user="${esc(u.name)}" data-fingerprint="${esc(k.fingerprint)}"`)}</p>`).join('')}<form class="settings-form security-key" data-user="${esc(u.name)}"><label>Kalit qo‘shish<textarea name="key" required></textarea></label><button class="primary">Qo‘shish</button></form></details>`
          )
          .join('') +
        securityTable(
          ['Foydalanuvchi', 'Manba', 'Vaqt'],
          d.logins.map(x => `<tr><td>${esc(x.user)}</td><td>${esc(x.from)}</td><td>${esc(fmtDate(x.time))}</td></tr>`)
        );
    }
    if (securityTab === 'updates') {
      content = !d.installed
        ? 'O‘rnatilmagan'
        : `<p>${d.packages.length} · Xavfsizlik yangilanishlari: ${d.packages.filter(x => x.security).length}</p>${d.reboot ? '<p class="error">Qayta yuklash kerak</p>' : ''}${d.manager === 'apt' ? securityButton('Ro‘yxatni yangilash', 'refresh-updates') + ' ' + securityButton('Hammasini yangilash', 'upgrade') : ''}` +
          securityTable(
            ['Nomi', 'Yangi', 'Oldingi', 'Manba'],
            d.packages.map(
              x =>
                `<tr><td>${esc(x.name)}</td><td>${esc(x.version)}</td><td>${esc(x.oldVersion)}</td><td>${esc(x.suite)}</td></tr>`
            )
          );
    }
    pane.innerHTML = `<div class="security-tabs">${Object.entries(securityLabels)
      .map(
        ([key, label]) =>
          `<button class="action ${key === securityTab ? 'active' : ''}" data-security-tab="${key}">${label}</button>`
      )
      .join('')}</div><section class="monitor-panel">${content}</section>`;
    const days = $('security-days');
    if (days)
      days.onchange = () => {
        securityDays = days.value;
        loadSecurity();
      };
    pane.querySelectorAll('form').forEach(
      form =>
        (form.onsubmit = async e => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form));
          if (!(await confirmDialog('Amal bajarilsinmi?'))) return;
          try {
            let url,
              body = values;
            if (form.id === 'security-rule') url = '/api/security/firewall/rules';
            else if (form.id === 'security-ban') url = '/api/security/fail2ban/ban';
            else url = '/api/security/users/' + encodeURIComponent(form.dataset.user) + '/keys';
            await api(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body)
            });
            loadSecurity();
          } catch (e) {
            notify(e.message, 'error');
          }
        })
    );
  } catch (e) {
    notify(e.message, 'error');
  }
}
$('security-page').onclick = async e => {
  const segment = e.target.closest('[data-security-tab]');
  if (segment) {
    if (segment.dataset.securityTab === 'ports') {
      document.querySelector('[data-tab="server"]').click();
      $('host-ports').closest('section').scrollIntoView({ block: 'start' });
      return;
    }
    securityTab = segment.dataset.securityTab;
    return loadSecurity();
  }
  const b = e.target.closest('[data-security-action]');
  if (!b) return;
  const a = b.dataset.securityAction;
  try {
    if (a === 'block') {
      const f = await api('/api/security/fail2ban');
      const jail = f.jails.find(x => x.name === 'sshd');
      if (!jail) {
        securityTab = 'firewall';
        await loadSecurity();
        notify('SSH jail topilmadi; firewall qoidasini qo‘shing');
        return;
      }
      if (await confirmDialog(`${b.dataset.ip} bloklansinmi?`))
        await api('/api/security/fail2ban/ban', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jail: jail.name, ip: b.dataset.ip })
        });
      return;
    }
    if (
      !(await confirmDialog('Amal bajarilsinmi?', {
        danger: ['delete-rule', 'delete-key', 'disable', 'upgrade'].includes(a)
      }))
    )
      return;
    let url,
      method = 'POST',
      body;
    if (a === 'enable' || a === 'disable') url = '/api/security/firewall/' + a;
    else if (a === 'delete-rule') {
      method = 'DELETE';
      url = '/api/security/firewall/rules/' + b.dataset.num;
    } else if (a === 'unban') {
      url = '/api/security/fail2ban/unban';
      body = { ip: b.dataset.ip, jail: b.dataset.jail };
    } else if (a === 'delete-key') {
      method = 'DELETE';
      url =
        '/api/security/users/' +
        encodeURIComponent(b.dataset.user) +
        '/keys/' +
        encodeURIComponent(b.dataset.fingerprint);
    } else if (a === 'refresh-updates') {
      await api('/api/security/updates?refresh=1');
      return loadSecurity();
    } else if (a === 'upgrade') {
      const j = await api('/api/security/updates/upgrade', { method: 'POST' });
      $('modal-title').textContent = 'Yangilanishlar';
      $('modal-body').innerHTML = '<pre class="journal-list" id="security-job"></pre>';
      $('modal').showModal();
      const poll = async () => {
        const result = await api('/api/security/jobs/' + j.id);
        if ($('security-job')) $('security-job').textContent = result.output + '\n' + result.status;
        if (result.status === 'running' && $('modal').open) setTimeout(poll, 2000);
      };
      poll().catch(e => notify(e.message, 'error'));
      return;
    }
    await api(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    loadSecurity();
  } catch (e) {
    notify(e.message, 'error');
  }
};
document.querySelector('[data-tab="security"]').addEventListener('click', loadSecurity);
adminOnly(() => api('/api/security/overview'))
  .then(d => {
    if (!d) return;
    $('nav-security').textContent = d.findings.filter(x => x.severity === 'high').length;
  })
  .catch(() => {});

// Alerts and uptime monitors
let alertTab = 'events',
  alertFilter = '',
  alertSettings = null,
  alertStatus = null,
  alertUnread = 0,
  alertMonitors = [];
const alertRules = {
  Server: { cpu: ['CPU', 90], ram: ['RAM', 90], disk: ['Disk', 90], temperature: ['Harorat', 80], load: ['Load', 1] },
  Konteynerlar: { containers: ['Konteyner holati'], restartLoop: ['Qayta ishga tushish'] },
  Xizmatlar: { systemd: ['Xizmat holati'] },
  SSH: { sshFailed: ['SSH xatolari', 10], sshLogin: ['SSH kirish'] },
  Panel: { panelLogin: ['Yangi IP'], panelFailed: ['Kirish xatolari', 5] },
  Backup: { backup: ['Backup xatosi'], offsite_failed: ['Tashqi backup xatosi'] },
  Monitorlar: { uptime: ['Monitor holati'], ssl: ['SSL'] },
  Yangilanishlar: { image_update: ['Image yangilanishi'], updates: ['Yangilanishlar'], reboot: ['Qayta yuklash'] }
};
Object.assign(dictionary, {
  Ogohlantirishlar: 'Alerts',
  Hodisalar: 'Events',
  Monitorlar: 'Monitors',
  'Hammasini o‘qilgan deb belgilash': 'Mark all as read',
  'Hammasini ko‘rish': 'View all',
  Kritik: 'Critical',
  Ogohlantirish: 'Warning',
  'Ma’lumot': 'Info',
  'Hal bo‘ldi': 'Resolved',
  'Hozircha hodisalar yo‘q.': 'No events yet.',
  'Monitor qo‘shish': 'Add monitor',
  'Hozir tekshirish': 'Check now',
  Tahrirlash: 'Edit',
  'Ishlamayotgan monitorlar': 'Monitors down',
  Ishlayapti: 'Up',
  Ishlamayapti: 'Down',
  'Noma’lum': 'Unknown',
  'Chatni aniqlash': 'Find chats',
  'Sinov xabari': 'Test message',
  'Sokin vaqt': 'Quiet hours',
  Qoida: 'Rule',
  Chegara: 'Threshold',
  'Kalit so‘z': 'Keyword',
  'Kutilgan status': 'Expected status',
  Yoqilgan: 'Enabled',
  Usul: 'Method',
  'Interval (soniya)': 'Interval (seconds)',
  'Timeout (soniya)': 'Timeout (seconds)',
  'Hozircha monitorlar yo‘q.': 'No monitors yet.',
  'Bot token': 'Bot token',
  'Chat ID': 'Chat ID'
});
function alertItem(a) {
  return `<div class="alert-item"><div><span class="alert-pill ${esc(a.severity)}">${{ critical: 'Kritik', warning: 'Ogohlantirish', info: 'Ma’lumot' }[a.severity] || 'Ma’lumot'}</span> ${a.resolved ? '<span class="alert-pill resolved">Hal bo‘ldi</span>' : ''} <small>${esc(fmtDate(a.time))}</small></div><strong>${esc(a.title)}</strong>${a.detail ? `<div>${esc(a.detail)}</div>` : ''}</div>`;
}
async function pollAlertStatus() {
  if ((await currentUserPromise.catch(() => ({}))).role !== 'admin') return;
  try {
    const [status, history] = await Promise.all([api('/api/alerts/status'), api('/api/alerts?limit=1')]);
    alertStatus = status;
    alertUnread = history.unread;
    $('nav-alerts').textContent = alertUnread > 99 ? '99+' : alertUnread;
    $('nav-alerts').classList.toggle('alert-critical', status.active.critical > 0);
    $('notification-count').textContent = alertUnread > 99 ? '99+' : alertUnread;
    $('notification-count').hidden = !alertUnread;
    $('overview-alerts-data').innerHTML =
      `<p>Kritik: <strong>${status.active.critical}</strong> · Ogohlantirish: <strong>${status.active.warning}</strong></p><p>Ishlamayotgan monitorlar: <strong>${status.monitorsDown}</strong></p>`;
  } catch (e) {
    console.error(e);
  }
}
function alertShell(body) {
  return `<div class="security-tabs alert-tabs"><button class="${alertTab === 'events' ? 'active' : ''}" data-alert-tab="events">Hodisalar</button><button class="${alertTab === 'monitors' ? 'active' : ''}" data-alert-tab="monitors">Monitorlar</button><button class="${alertTab === 'settings' ? 'active' : ''}" data-alert-tab="settings">Sozlamalar</button></div><div class="monitor-panel alert-content">${body}</div>`;
}
async function loadAlertsPage() {
  const selected = alertTab;
  try {
    let body = '';
    if (selected === 'events') {
      const d = await api('/api/alerts?limit=200' + (alertFilter ? '&severity=' + alertFilter : ''));
      body = `<div class="alert-toolbar"><select id="alert-filter" class="filter"><option value="">Hammasi</option>${[
        ['critical', 'Kritik'],
        ['warning', 'Ogohlantirish'],
        ['info', 'Ma’lumot']
      ]
        .map(([v, l]) => `<option value="${v}" ${alertFilter === v ? 'selected' : ''}>${l}</option>`)
        .join(
          ''
        )}</select><button class="outline" data-alert-action="read">Hammasini o‘qilgan deb belgilash</button></div>${d.alerts.length ? d.alerts.map(alertItem).join('') : '<p>Hozircha hodisalar yo‘q.</p>'}`;
    } else if (selected === 'monitors') {
      const d = await api('/api/monitors');
      alertMonitors = d.monitors;
      body = `<div class="alert-toolbar"><h2>Monitorlar</h2><button class="primary" data-alert-action="add">＋ Monitor qo‘shish</button></div>${
        alertMonitors.length
          ? alertMonitors
              .map(m => {
                const checks = m.checks || [],
                  max = Math.max(1, ...checks.map(c => c.ms || 0)),
                  last = checks.at(-1),
                  state = !m.enabled ? 'disabled' : m.state;
                return `<article class="uptime-card"><div><span class="status-dot ${esc(state)}"></span> <strong>${esc(m.name)}</strong> <small>${state === 'up' ? 'Ishlayapti' : state === 'down' ? 'Ishlamayapti' : state === 'disabled' ? 'O‘chirilgan' : 'Noma’lum'}</small><br><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.url)}</a></div><div>Oxirgi javob: ${last ? Math.round(last.ms) + ' ms' : '—'} · 24 soat: ${m.uptime24 == null ? '—' : m.uptime24.toFixed(1) + '%'} · 7 kun: ${m.uptime7 == null ? '—' : m.uptime7.toFixed(1) + '%'}</div><svg class="uptime-spark" viewBox="0 0 180 30" role="img" aria-label="Oxirgi 60 tekshiruv">${checks
                  .map((c, i) => {
                    const h = Math.max(2, Math.round(((c.ms || 0) / max) * 28));
                    return `<rect x="${i * 3}" y="${30 - h}" width="2" height="${h}" fill="${c.ok ? '#16a34a' : '#dc2626'}"><title>${Math.round(c.ms || 0)} ms</title></rect>`;
                  })
                  .join(
                    ''
                  )}</svg>${m.url.startsWith('https:') && m.certificate ? `<span class="alert-pill ${m.certificate.daysLeft < 3 ? 'critical' : m.certificate.daysLeft < 14 ? 'warning' : 'resolved'}">SSL: ${Math.round(m.certificate.daysLeft)} kun</span>` : ''}<div class="uptime-actions"><button class="outline" data-monitor-check="${m.id}">Hozir tekshirish</button><button class="outline" data-monitor-edit="${m.id}">Tahrirlash</button><button class="outline" data-monitor-delete="${m.id}">O‘chirish</button></div></article>`;
              })
              .join('')
          : '<p>Hozircha monitorlar yo‘q.</p>'
      }`;
    } else {
      alertSettings = await api('/api/alerts/settings');
      const t = alertSettings.telegram,
        q = alertSettings.quietHours;
      body = `<h2>Telegram</h2><div class="settings-form"><label>Bot token<input id="alert-token" class="modal-input" value="${esc(t.botToken)}" autocomplete="off"></label><label>Chat ID<input id="alert-chat" class="modal-input" value="${esc(t.chatId)}"></label><div><button class="outline" data-alert-action="chats">Chatni aniqlash</button> <button class="outline" data-alert-action="test">Sinov xabari</button></div><small>Chatni aniqlash va sinov uchun avval token va chat sozlamalarini saqlang.</small><div id="alert-chats"></div><label class="switch"><input id="alert-enabled" type="checkbox" ${t.enabled ? 'checked' : ''}><span class="switch-track"></span><span>Yoqilgan</span></label><p>Oxirgi yuborish: ${esc(t.lastSent || '—')}</p>${t.lastError ? `<p class="error">${esc(t.lastError)}</p>` : ''}</div><ol><li>@BotFather’da /newbot → token</li><li>Botingizga /start yozing</li><li>Chatni aniqlash</li></ol>${channelFields(alertSettings)}<h2>Qoidalar</h2>${Object.entries(
        alertRules
      )
        .map(
          ([group, rules]) =>
            `<fieldset class="alert-rules"><legend>${group}</legend>${Object.entries(rules)
              .map(([key, [label, threshold]]) => {
                const v = alertSettings.rules[key] || {},
                  enabled = v.enabled ?? key !== 'sshLogin';
                return `<div class="alert-rule-row"><label class="switch"><input type="checkbox" data-rule-enabled="${key}" ${enabled ? 'checked' : ''}><span class="switch-track"></span><span>${label}</span></label>${threshold !== undefined ? `<label class="alert-threshold">Chegara <input type="number" min="0" max="100000" step="any" data-rule-threshold="${key}" value="${v.threshold ?? threshold}"></label>` : ''}${ruleChannels(key, v)}</div>`;
              })
              .join('')}</fieldset>`
        )
        .join(
          ''
        )}<h2>Sokin vaqt</h2><div class="alert-toolbar"><label class="switch"><input id="quiet-enabled" type="checkbox" ${q.enabled ? 'checked' : ''}><span class="switch-track"></span><span>Yoqilgan</span></label><input type="time" id="quiet-from" value="${esc(q.from)}"><input type="time" id="quiet-to" value="${esc(q.to)}"></div><button class="primary" data-alert-action="save">Saqlash</button>`;
    }
    if (tab !== 'alerts' || selected !== alertTab) return;
    $('alerts-page').innerHTML = alertShell(body);
    const filter = $('alert-filter');
    if (filter)
      filter.onchange = () => {
        alertFilter = filter.value;
        loadAlertsPage();
      };
  } catch (e) {
    notify(e.message, 'error');
  }
}
function monitorForm(m = {}) {
  $('modal-title').textContent = m.id ? 'Monitorni tahrirlash' : 'Monitor qo‘shish';
  $('modal-body').innerHTML =
    `<div class="settings-form"><label>Nomi<input class="modal-input" id="mon-name" required value="${esc(m.name || '')}"></label><label>URL<input class="modal-input" id="mon-url" type="url" required value="${esc(m.url || '')}"></label><label>Usul<select id="mon-method"><option ${m.method !== 'HEAD' ? 'selected' : ''}>GET</option><option ${m.method === 'HEAD' ? 'selected' : ''}>HEAD</option></select></label><label>Interval (soniya)<input id="mon-interval" type="number" min="30" max="3600" value="${m.interval || 60}"></label><label>Timeout (soniya)<input id="mon-timeout" type="number" min="1" max="30" value="${m.timeout || 10}"></label><label>Kutilgan status<input id="mon-status" value="${esc(m.expectStatus || '200-399')}"></label><label>Kalit so‘z<input id="mon-keyword" value="${esc(m.keyword || '')}"></label><label><input id="mon-enabled" type="checkbox" ${m.enabled !== false ? 'checked' : ''}> Yoqilgan</label><button type="button" class="primary" id="mon-save">Saqlash</button></div>`;
  if (!$('modal').open) $('modal').showModal();
  $('mon-save').onclick = async () => {
    try {
      const body = {
        name: $('mon-name').value,
        url: $('mon-url').value,
        method: $('mon-method').value,
        interval: Number($('mon-interval').value),
        timeout: Number($('mon-timeout').value),
        expectStatus: $('mon-status').value,
        keyword: $('mon-keyword').value,
        enabled: $('mon-enabled').checked
      };
      await api('/api/monitors' + (m.id ? '/' + m.id : ''), {
        method: m.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      $('modal').close();
      await loadAlertsPage();
      notify('Saqlandi', 'success');
    } catch (e) {
      notify(e.message, 'error');
    }
  };
}
$('alerts-page').onclick = async e => {
  const segment = e.target.closest('[data-alert-tab]');
  if (segment) {
    alertTab = segment.dataset.alertTab;
    return loadAlertsPage();
  }
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.monitorCheck) {
      await api('/api/monitors/' + b.dataset.monitorCheck + '/check', { method: 'POST' });
      await loadAlertsPage();
      return;
    }
    if (b.dataset.monitorEdit) return monitorForm(alertMonitors.find(m => m.id === b.dataset.monitorEdit));
    if (b.dataset.monitorDelete) {
      if (await confirmDialog('Monitor o‘chirilsinmi?', { danger: true })) {
        await api('/api/monitors/' + b.dataset.monitorDelete, { method: 'DELETE' });
        await loadAlertsPage();
      }
      return;
    }
    if (b.dataset.channelTest) {
      try {
        await api('/api/alerts/test/' + b.dataset.channelTest, { method: 'POST' });
        notify('Sinov xabari yuborildi', 'success');
      } finally {
        await loadAlertsPage();
      }
      return;
    }
    const a = b.dataset.alertAction;
    if (a === 'add') return monitorForm();
    if (a === 'read') {
      await api('/api/alerts/read', { method: 'POST' });
      await pollAlertStatus();
      return loadAlertsPage();
    }
    if (a === 'chats') {
      const d = await api('/api/alerts/telegram/chats');
      $('alert-chats').innerHTML = d.chats.length
        ? d.chats
            .map(
              c =>
                `<button type="button" class="outline" data-chat-id="${esc(c.id)}">${esc(c.title || c.username || c.id)} · ${esc(c.id)}</button>`
            )
            .join('')
        : 'Chat topilmadi';
      return;
    }
    if (b.dataset.chatId) {
      $('alert-chat').value = b.dataset.chatId;
      return;
    }
    if (a === 'test') {
      await api('/api/alerts/test', { method: 'POST' });
      notify('Sinov xabari yuborildi', 'success');
      return;
    }
    if (a === 'save') {
      const rules = structuredClone(alertSettings.rules);
      document.querySelectorAll('[data-rule-enabled]').forEach(el => {
        const key = el.dataset.ruleEnabled;
        rules[key] = {
          ...rules[key],
          enabled: el.checked,
          channels: [...document.querySelectorAll(`[data-rule-channel="${key}"]:checked`)].map(x => x.value)
        };
        const input = document.querySelector(`[data-rule-threshold="${key}"]`);
        if (input) rules[key].threshold = Number(input.value);
      });
      await api('/api/alerts/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...channelValues(),
          telegram: {
            enabled: $('alert-enabled').checked,
            botToken: $('alert-token').value,
            chatId: $('alert-chat').value
          },
          rules,
          quietHours: { enabled: $('quiet-enabled').checked, from: $('quiet-from').value, to: $('quiet-to').value }
        })
      });
      gaugeRules = rules;
      if (gaugeHostSummary) renderHost(gaugeHostSummary);
      notify('Saqlandi', 'success');
      await loadAlertsPage();
    }
  } catch (err) {
    notify(err.message, 'error');
  }
};
document.querySelector('[data-tab="alerts"]').addEventListener('click', loadAlertsPage);
$('overview-alerts').onclick = () => document.querySelector('[data-tab="alerts"]').click();
$('overview-alerts').onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('overview-alerts').click();
  }
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    pollAlertStatus();
    if (tab === 'alerts' && alertTab !== 'settings') loadAlertsPage();
  }
});
$('notifications-open').onclick = async () => {
  try {
    const d = await api('/api/alerts?limit=10'),
      events = [...monitorData.events]
        .reverse()
        .map(e => ({ time: e.time, title: eventMessage(e), detail: '', severity: 'warning' })),
      items = [...d.alerts, ...events].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 10);
    $('modal-title').textContent = 'Bildirishnomalar';
    $('modal-body').innerHTML =
      `<div class="notification-list">${items.length ? items.map(alertItem).join('') : '<p>Hozircha hodisalar yo‘q.</p>'}</div><button type="button" class="outline" id="alerts-see-all">Hammasini ko‘rish</button><button type="button" class="outline" id="notifications-enable">Brauzer xabarlarini yoqish</button>`;
    if (!$('modal').open) $('modal').showModal();
    $('alerts-see-all').onclick = () => {
      $('modal').close();
      document.querySelector('[data-tab="alerts"]').click();
    };
    $('notifications-enable').onclick = async () => {
      if (!('Notification' in window)) return notify('Brauzer bildirishnomalarni qo‘llamaydi');
      const permission = await Notification.requestPermission();
      notify(permission === 'granted' ? 'Brauzer xabarlari yoqildi' : 'Ruxsat berilmadi');
    };
  } catch (e) {
    notify(e.message, 'error');
  }
};
pollAlertStatus();

// Scheduled backups share the existing backup list and sudo-enabled API helper.
const backupDays = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function backupDate(value) {
  return fmtDate(value);
}
function compatibleDatabases(file, databases) {
  return file.engine ? databases.filter(d => d.engine === file.engine) : databases;
}
function backupStatus(value) {
  return { running: 'Bajarilmoqda', done: 'Muvaffaqiyatli', error: 'Xato' }[value] || '—';
}
function backupLastResult() {
  const s = backupSchedules.filter(x => x.lastRun).sort((a, b) => b.lastRun.localeCompare(a.lastRun))[0];
  return s ? `${s.name} · ${backupStatus(s.lastStatus)} · ${backupDate(s.lastRun)}` : '—';
}
function backupFrequency(s) {
  if (s.frequency === 'hourly') return `Har ${s.everyHours} soatda (:${s.time.slice(3)})`;
  if (s.frequency === 'daily') return `Har kuni ${s.time}`;
  if (s.frequency === 'weekly') return `Har ${backupDays[s.weekday].toLowerCase()} ${s.time}`;
  return `Har oyning ${s.monthday}-kuni ${s.time}`;
}
function schedulePayload(s) {
  return {
    name: s.name,
    type: s.type,
    target: s.target,
    frequency: s.frequency,
    ...(s.frequency === 'hourly' ? { everyHours: s.everyHours } : {}),
    time: s.time,
    weekday: s.weekday,
    monthday: s.monthday,
    keepLast: s.keepLast,
    enabled: s.enabled,
    ...(s.offsite ? { offsite: s.offsite } : {})
  };
}
function renderBackupPage() {
  $('backup-tabs').innerHTML = [
    ['files', 'Fayllar'],
    ['schedules', 'Jadvallar'],
    ['offsite', 'Tashqi saqlash'],
    ['settings', 'Sozlamalar']
  ]
    .map(
      ([id, label]) =>
        `<button type="button" data-backup-tab="${id}" class="${backupTab === id ? 'active' : ''}">${label}</button>`
    )
    .join('');
  const content = $('backup-content');
  if (backupTab === 'files') {
    content.innerHTML = backupInfo.jobs.length
      ? `<div class="backup-jobs"><h2>Jarayonlar</h2>${backupInfo.jobs.map(j => `<div class="session-row"><strong>${j.operation === 'restore' ? 'Tiklash' : 'Backup'} · ${esc(j.target)}</strong> · ${backupStatus(j.status)} ${j.error ? '· ' + esc(j.error) : ''} ${j.operation === 'restore' ? `<button class="action" data-backup-job="${esc(j.id)}">Loglar</button>` : ''}</div>`).join('')}</div>`
      : '';
  } else if (backupTab === 'schedules') {
    content.innerHTML = `<div class="backup-section"><div class="alert-toolbar"><h2>Jadvallar</h2><button class="primary" data-schedule-add>＋ Jadval qo‘shish</button></div><div class="table-wrap"><table class="backup-schedules-table"><thead><tr><th>Nomi</th><th>Manba</th><th>Jadval</th><th>Saqlanadi</th><th>Keyingi ishga tushish</th><th>Oxirgi holat</th><th>Amallar</th></tr></thead><tbody>${backupSchedules.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.type)} · ${esc(s.target)}</td><td>${esc(backupFrequency(s))}</td><td>${s.keepLast} ta</td><td>${esc(backupDate(s.nextRun))}</td><td>${esc(backupStatus(s.lastStatus))}${s.lastError ? `<br>${esc(s.lastError)}` : ''}</td><td><div class="actions"><label class="backup-switch"><input type="checkbox" data-schedule-toggle="${esc(s.id)}" ${s.enabled ? 'checked' : ''}><span>${s.enabled ? 'Yoqilgan' : 'O‘chirilgan'}</span></label><button class="action icon-action" data-schedule-run="${esc(s.id)}" title="Hozir ishga tushirish" aria-label="Hozir ishga tushirish">${icon('play')}</button><button class="action icon-action" data-schedule-edit="${esc(s.id)}" title="Tahrirlash" aria-label="Tahrirlash">${icon('edit')}</button><button class="action icon-action danger" data-schedule-delete="${esc(s.id)}" title="O‘chirish" aria-label="O‘chirish">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table>${backupSchedules.length ? '' : '<p>Hozircha jadvallar yo‘q.</p>'}</div></div>`;
  } else if (backupTab === 'offsite') {
    renderOffsite();
  } else if (backupSettings && !$('backup-settings-form')) {
    const v = backupSettings;
    content.innerHTML = `<div class="backup-section"><h2>Saqlash sozlamalari</h2><div class="settings-form" id="backup-settings-form"><label>Yuklab olinganlarni necha kundan keyin o‘chirish<input class="modal-input" id="backup-days" type="number" min="0" max="36500" step="1" value="${v.deleteDownloadedAfterDays}"><small>Yuklab olingan kundan hisoblanadi. 0 — avtomatik o‘chirish o‘chiq.</small></label><label>Backuplarning eng katta umumiy hajmi (GB)<input class="modal-input" id="backup-max" type="number" min="0" max="1000000" step="any" value="${v.maxTotalGB}"><small>Chegaradan oshsa, avval eski yuklab olingan fayllar o‘chiriladi. 0 — chegara yo‘q.</small></label><label class="backup-check"><input id="backup-undownloaded" type="checkbox" ${v.allowDeleteNotDownloaded ? 'checked' : ''}> Yuklab olinmagan fayllarni ham o‘chirishga ruxsat berish</label><small>Faqat hajm chegarasi oshganda qo‘llanadi. Yuklab olinmagan fayllar yo‘qolishi mumkin.</small><label class="backup-check"><input id="backup-summary" type="checkbox" ${v.dailySummary ? 'checked' : ''}> Kunlik backup hisoboti</label><small>Kunlik natija ogohlantirish sifatida yuboriladi. Har bir manbaning so‘nggi 24 soatdagi yagona nusxasi avtomatik o‘chirilmaydi.</small><button type="button" class="primary" id="backup-settings-save">Saqlash</button></div></div>`;
  }
}
$('backup-tabs').onclick = async e => {
  const b = e.target.closest('[data-backup-tab]');
  if (!b) return;
  backupTab = b.dataset.backupTab;
  $('backup-content').innerHTML = '';
  try {
    if (backupTab === 'settings') backupSettings = await api('/api/backups/settings');
    else if (backupTab === 'schedules') backupSchedules = (await api('/api/backups/schedules')).schedules;
    else if (backupTab === 'offsite') await loadOffsite();
    render();
  } catch (err) {
    notify(err.message, 'error');
  }
};
$('backup-content').onchange = async e => {
  const id = e.target.dataset.scheduleToggle;
  if (!id) return;
  const s = backupSchedules.find(x => x.id === id);
  if (!s) return;
  try {
    await api('/api/backups/schedules/' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...schedulePayload(s), enabled: e.target.checked })
    });
    await loadBackups();
  } catch (err) {
    e.target.checked = s.enabled;
    notify(err.message, 'error');
  }
};
$('backup-content').onclick = async e => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.hasAttribute('data-schedule-add')) return scheduleDialog();
    if (b.dataset.backupJob) return showRestoreLog(b.dataset.backupJob);
    const id = b.dataset.scheduleEdit || b.dataset.scheduleDelete || b.dataset.scheduleRun,
      s = backupSchedules.find(x => x.id === id);
    if (b.dataset.scheduleEdit && s) return scheduleDialog(s);
    if (b.dataset.scheduleDelete && s) {
      if (!(await confirmDialog(`${s.name} jadvali o‘chirilsinmi?`, { danger: true }))) return;
      await api('/api/backups/schedules/' + encodeURIComponent(id), { method: 'DELETE' });
      await loadBackups();
      return;
    }
    if (b.dataset.scheduleRun && s) {
      await api('/api/backups/schedules/' + encodeURIComponent(id) + '/run', { method: 'POST' });
      notify('Backup boshlandi');
      if ((await currentUserPromise).role === 'admin') await loadBackups();
      return;
    }
    if (b.id === 'backup-settings-save') {
      const days = $('backup-days'),
        max = $('backup-max');
      if (!days.reportValidity() || !max.reportValidity() || days.value === '' || max.value === '') return;
      backupSettings = await api('/api/backups/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deleteDownloadedAfterDays: Number(days.value),
          maxTotalGB: Number(max.value),
          allowDeleteNotDownloaded: $('backup-undownloaded').checked,
          dailySummary: $('backup-summary').checked
        })
      });
      notify('Saqlandi', 'success');
    }
  } catch (err) {
    notify(err.message, 'error');
  }
};
async function scheduleDialog(s = {}) {
  try {
    const [targets, offsiteTargets] = await Promise.all([api('/api/backups/targets'), api('/api/offsite/targets')]);
    $('modal-title').textContent = s.id ? 'Jadvalni tahrirlash' : 'Jadval qo‘shish';
    $('modal-body').innerHTML =
      `<div class="settings-form"><label>Nomi<input class="modal-input" id="sch-name" maxlength="100" required value="${esc(s.name || '')}"></label><label>Turi<select id="sch-type"><option value="volume">Volume</option><option value="database">Ma’lumotlar bazasi</option><option value="project">Loyiha</option></select></label><label>Manba<select id="sch-target"></select></label><label>Takrorlanish<select id="sch-frequency"><option value="hourly">Har necha soatda</option><option value="daily">Har kuni</option><option value="weekly">Har hafta</option><option value="monthly">Har oy</option></select></label><label id="sch-hours-label">Soatlar oralig‘i<input class="modal-input" id="sch-hours" type="number" min="1" max="24" step="1" value="${s.everyHours || 1}"></label><label>Vaqt<input class="modal-input" id="sch-time" type="time" required value="${esc(s.time || '03:00')}"><small>Serverning mahalliy vaqti ishlatiladi. Soatlik jadvalda vaqt oralig‘i shu soatga moslanadi.</small></label><label id="sch-weekday-label">Hafta kuni<select id="sch-weekday">${backupDays.map((d, i) => `<option value="${i}" ${i === (s.weekday ?? 1) ? 'selected' : ''}>${d}</option>`).join('')}</select></label><label id="sch-monthday-label">Oy kuni<input class="modal-input" id="sch-monthday" type="number" min="1" max="28" step="1" value="${s.monthday || 1}"></label><label>Saqlanadigan nusxalar soni<input class="modal-input" id="sch-keep" type="number" min="1" max="100" step="1" value="${s.keepLast || 5}"><small>Jadval muvaffaqiyatli tugagach, ortiqcha eski nusxalar yuklab olinmagan bo‘lsa ham o‘chirilishi mumkin.</small></label>${offsiteScheduleFields(offsiteTargets.targets, s.offsite?.targets || [])}<label class="backup-check"><input id="sch-enabled" type="checkbox" ${s.enabled !== false ? 'checked' : ''}> Yoqilgan</label>${s.id ? '<small>Jadval o‘zgartirilsa, uning oxirgi natijasi tozalanadi.</small>' : ''}<button type="button" class="primary" id="sch-save">Saqlash</button></div>`;
    if (!$('modal').open) $('modal').showModal();
    $('sch-type').value = s.type || 'volume';
    $('sch-frequency').value = s.frequency || 'daily';
    const fill = () => {
      const type = $('sch-type').value,
        items = type === 'volume' ? targets.volumes : type === 'database' ? targets.databases : targets.projects;
      let html = items
        .map(x =>
          typeof x === 'string'
            ? `<option value="${esc(x)}">${esc(x)}</option>`
            : `<option value="${esc(x.name)}">${esc(x.name)} · ${esc(x.engine)}</option>`
        )
        .join('');
      if (s.target && s.type === type && !items.some(x => (typeof x === 'string' ? x : x.name) === s.target))
        html += `<option value="${esc(s.target)}">${esc(s.target)}</option>`;
      $('sch-target').innerHTML = html;
      if (s.type === type && s.target) $('sch-target').value = s.target;
    };
    $('sch-type').onchange = fill;
    fill();
    const frequency = () => {
      const f = $('sch-frequency').value;
      $('sch-hours-label').hidden = f !== 'hourly';
      $('sch-weekday-label').hidden = f !== 'weekly';
      $('sch-monthday-label').hidden = f !== 'monthly';
    };
    $('sch-frequency').onchange = frequency;
    frequency();
    $('sch-save').onclick = async () => {
      try {
        const fields = [
          'sch-name',
          'sch-time',
          'sch-keep',
          'sch-monthday',
          ...($('sch-frequency').value === 'hourly' ? ['sch-hours'] : [])
        ];
        if (fields.some(id => !$(id).reportValidity())) return;
        const body = {
          name: $('sch-name').value.trim(),
          type: $('sch-type').value,
          target: $('sch-target').value,
          frequency: $('sch-frequency').value,
          time: $('sch-time').value,
          weekday: Number($('sch-weekday').value),
          monthday: Number($('sch-monthday').value),
          keepLast: Number($('sch-keep').value),
          enabled: $('sch-enabled').checked
        };
        body.offsite = { targets: [...document.querySelectorAll('[data-sch-offsite]:checked')].map(el => el.value) };
        if (!body.name || !body.target) return notify('Manba va nomni kiriting');
        if (body.frequency === 'hourly') body.everyHours = Number($('sch-hours').value);
        await api('/api/backups/schedules' + (s.id ? '/' + encodeURIComponent(s.id) : ''), {
          method: s.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        $('modal').close();
        notify('Saqlandi', 'success');
        await loadBackups();
      } catch (err) {
        notify(err.message, 'error');
      }
    };
  } catch (err) {
    notify(err.message, 'error');
  }
}
async function restoreDialog(name) {
  try {
    const file = data.backups.find(x => x.name === name);
    if (!file || !['volume', 'database'].includes(file.type)) return;
    const targets = await api('/api/backups/targets'),
      databases = compatibleDatabases(file, targets.databases);
    $('modal-title').textContent = 'Backupni tiklash';
    $('modal-body').innerHTML =
      `<div class="settings-form"><p>${esc(name)}</p><p class="error">Diqqat: tiklash ma’lumotlarni o‘zgartiradi yoki almashtiradi. ${file.type === 'volume' ? 'Yangi yoki mavjud bo‘sh volume tanlang.' : 'Bir xil turdagi ishlayotgan ma’lumotlar bazasini tanlang; moslik serverda tekshiriladi.'}</p>${file.type === 'volume' ? `<label>Volume nomi<input class="modal-input" id="restore-target" list="restore-volumes" maxlength="128" required><datalist id="restore-volumes">${targets.volumes.map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist></label>` : databases.length ? `<label>Ma’lumotlar bazasi<select id="restore-target">${databases.map(d => `<option value="${esc(d.name)}">${esc(d.name)} · ${esc(d.engine)}</option>`).join('')}</select></label>` : '<p>Mos ishlayotgan ma’lumotlar bazasi konteyneri yo‘q.</p>'}<label>Tasdiqlash uchun nomini yozing<input class="modal-input" id="restore-confirm" autocomplete="off" required></label><button type="button" class="primary" id="restore-start" ${file.type === 'database' && !databases.length ? 'disabled' : ''}>Tiklash</button></div>`;
    if (!$('modal').open) $('modal').showModal();
    $('restore-start').onclick = async () => {
      const target = $('restore-target').value,
        confirm = $('restore-confirm').value;
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(target) || confirm !== target)
        return notify('Nomni to‘g‘ri kiriting va tasdiqlang', 'error');
      try {
        await withLoading($('restore-start'), async () => {
          const { job } = await api('/api/backups/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ file: name, target, confirm })
          });
          await loadBackups();
          showRestoreLog(job.id);
        });
      } catch (err) {
        notify(err.message, 'error');
      }
    };
  } catch (err) {
    notify(err.message, 'error');
  }
}
function showRestoreLog(id) {
  $('modal-title').textContent = 'Tiklash jarayoni';
  $('modal-body').innerHTML =
    '<p id="restore-status"></p><pre class="journal-list" id="restore-log" aria-live="polite"></pre>';
  if (!$('modal').open) $('modal').showModal();
  const poll = async () => {
    if (!$('modal').open || !$('restore-log')) return;
    try {
      const result = await api('/api/backups');
      if (!$('restore-log')) return;
      const job = result.jobs.find(j => j.id === id);
      if (!job) {
        $('restore-status').textContent = 'Jarayon topilmadi';
        return;
      }
      $('restore-status').textContent = backupStatus(job.status);
      $('restore-log').textContent = job.log || '';
      if (job.status === 'running') setTimeout(poll, 2000);
    } catch (err) {
      notify(err.message, 'error');
    }
  };
  poll();
}
Object.assign(dictionary, {
  Fayllar: 'Files',
  Jadvallar: 'Schedules',
  'Jadval qo‘shish': 'Add schedule',
  'Jadvalni tahrirlash': 'Edit schedule',
  'Hozircha jadvallar yo‘q.': 'No schedules yet.',
  'Saqlash sozlamalari': 'Retention settings',
  'Tanlanganlarni bitta arxivda yuklab olish': 'Download selected in one archive',
  'Ko‘pi bilan 50 ta fayl tanlang': 'Select at most 50 files',
  Tiklash: 'Restore',
  'Backupni tiklash': 'Restore backup',
  'Tiklash jarayoni': 'Restore job',
  'Tiklash tugadi': 'Restore complete',
  'Tiklash xatosi:': 'Restore error:',
  Jarayonlar: 'Jobs',
  'Jarayon topilmadi': 'Job not found',
  'Keyingi jadval:': 'Next scheduled run:',
  'Oxirgi jadval natijasi:': 'Last scheduled result:',
  'Keyingi ishga tushish': 'Next run',
  'Oxirgi holat': 'Last status',
  Saqlanadi: 'Keep',
  Jadval: 'Schedule',
  'Har kuni': 'Every day',
  'Har necha soatda': 'Every few hours',
  'Har hafta': 'Every week',
  'Har oy': 'Every month',
  'Har ': 'Every ',
  soatda: 'hours',
  '-kuni': '',
  Takrorlanish: 'Frequency',
  'Soatlar oralig‘i': 'Hour interval',
  'Hafta kuni': 'Weekday',
  'Oy kuni': 'Day of month',
  'Saqlanadigan nusxalar soni': 'Number of copies to keep',
  'Hozir ishga tushirish': 'Run now',
  Tahrirlash: 'Edit',
  Muvaffaqiyatli: 'Successful',
  Bajarilmoqda: 'Running',
  Xato: 'Error',
  Yoqilgan: 'Enabled',
  Yakshanba: 'Sunday',
  Dushanba: 'Monday',
  Seshanba: 'Tuesday',
  Chorshanba: 'Wednesday',
  Payshanba: 'Thursday',
  Juma: 'Friday',
  Shanba: 'Saturday',
  'Yuklab olinganlarni necha kundan keyin o‘chirish': 'Delete downloads after days',
  'Yuklab olingan kundan hisoblanadi. 0 — avtomatik o‘chirish o‘chiq.':
    'Counted from download. 0 disables automatic deletion.',
  'Backuplarning eng katta umumiy hajmi (GB)': 'Maximum total backup size (GB)',
  'Chegaradan oshsa, avval eski yuklab olingan fayllar o‘chiriladi. 0 — chegara yo‘q.':
    'When exceeded, old downloaded files are deleted first. 0 disables the limit.',
  'Yuklab olinmagan fayllarni ham o‘chirishga ruxsat berish': 'Allow deletion of files not downloaded',
  'Faqat hajm chegarasi oshganda qo‘llanadi. Yuklab olinmagan fayllar yo‘qolishi mumkin.':
    'Only applies when the size limit is exceeded. Files not downloaded may be lost.',
  'Kunlik backup hisoboti': 'Daily backup report',
  'Kunlik natija ogohlantirish sifatida yuboriladi. Har bir manbaning so‘nggi 24 soatdagi yagona nusxasi avtomatik o‘chirilmaydi.':
    'The daily result is sent as an alert. The only copy from the last 24 hours for each source is protected from automatic deletion.',
  'Jadval muvaffaqiyatli tugagach, ortiqcha eski nusxalar yuklab olinmagan bo‘lsa ham o‘chirilishi mumkin.':
    'After a successful scheduled backup, excess old copies may be deleted even if not downloaded.',
  'Jadval o‘zgartirilsa, uning oxirgi natijasi tozalanadi.': 'Editing the schedule clears its last result.',
  'Serverning mahalliy vaqti ishlatiladi. Soatlik jadvalda vaqt oralig‘i shu soatga moslanadi.':
    'The server local time is used. Hourly intervals are aligned to this hour.',
  'Diqqat: tiklash ma’lumotlarni o‘zgartiradi yoki almashtiradi.': 'Warning: restoration modifies or replaces data.',
  'Yangi yoki mavjud bo‘sh volume tanlang.': 'Choose a new or existing empty volume.',
  'Bir xil turdagi ishlayotgan ma’lumotlar bazasini tanlang; moslik serverda tekshiriladi.':
    'Choose a running database of the same engine; the server checks compatibility.',
  'Volume nomi': 'Volume name',
  'Tasdiqlash uchun nomini yozing': 'Type the name to confirm',
  'Nomni to‘g‘ri kiriting va tasdiqlang': 'Enter and confirm the correct name',
  'Manba va nomni kiriting': 'Enter a source and name',
  Nomi: 'Name',
  Manba: 'Source',
  Vaqt: 'Time'
});

Object.assign(dictionary, {
  'Sahifadagi barcha fayllarni tanlash': 'Select all files on this page',
  'Mos ishlayotgan ma’lumotlar bazasi konteyneri yo‘q.': 'No compatible database container is running.',
  'Har oyning': 'Every month on day',
  yakshanba: 'Sunday',
  dushanba: 'Monday',
  seshanba: 'Tuesday',
  chorshanba: 'Wednesday',
  payshanba: 'Thursday',
  juma: 'Friday',
  shanba: 'Saturday'
});

Object.assign(dictionary, {
  Qoidalar: 'Rules',
  'Chatni aniqlash va sinov uchun avval token va chat sozlamalarini saqlang.':
    'Save the token and chat settings before finding chats or sending a test.',
  'Botingizga /start yozing': 'Send /start to your bot',
  'Chat topilmadi': 'No chats found',
  'Sinov xabari yuborildi': 'Test message sent',
  'Monitorni tahrirlash': 'Edit monitor',
  'Monitor o‘chirilsinmi?': 'Delete monitor?',
  'Server resurslari va holati.': 'Server resources and status.',
  'Avtomatik (5 soniya)': 'Automatic (5 seconds)',
  'Faqat ochiq': 'Public only',
  'Nomi va tavsif': 'Name and description',
  'Avtomatik ishga tushirish': 'Start automatically',
  'Oxirgi ishga tushish': 'Last run',
  Taymerlar: 'Timers',
  versiya: 'version'
});
