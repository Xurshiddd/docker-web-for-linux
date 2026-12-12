'use strict';

let imageUpdates = { items: [] };

function imageUpdateMarkup(id) {
  const item = imageUpdates.items.find(row => row.id.startsWith(id) || id.startsWith(row.id));
  if (!item) return '';
  const labels = {
    update: 'Yangilanish bor',
    current: 'Joriy',
    uncheckable: 'Tekshirib bo‘lmaydi',
    error: 'Tekshirishda xato'
  };
  const action =
    item.status === 'update'
      ? `<br><button type="button" class="action" data-image-update="${esc(item.id)}">${item.compose ? 'Yangilash' : 'Image’ni tortish'}</button>`
      : '';
  // Only states that need attention get a visible badge; the rest stay quiet.
  if (item.status === 'current' || (item.status === 'uncheckable' && !item.stale)) return '';
  const label = item.stale ? 'Qayta yaratish kerak' : labels[item.status] || '';
  return `<br><small class="tag problem" title="${esc(item.reason || '')}">${esc(label)}</small>${action}`;
}

async function loadImageUpdates(redraw = true) {
  if ((await currentUserPromise.catch(() => ({}))).role !== 'admin') return;
  imageUpdates = await api('/api/image-updates');
  const count = imageUpdates.items.filter(item => item.status === 'update').length;
  $('image-update-overview').textContent =
    `${count} ta konteynerda yangilanish bor${imageUpdates.checkedAt ? ' · ' + fmtDate(imageUpdates.checkedAt) : ' · hali tekshirilmagan'}`;
  if (redraw && tab === 'containers') render();
}

$('image-update-check').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api('/api/image-updates/check', { method: 'POST' });
    await loadImageUpdates();
  } catch (error) {
    notify(error.message, 'error');
  } finally {
    button.disabled = false;
  }
};

$('tbody').addEventListener(
  'click',
  async event => {
    const button = event.target.closest('[data-image-update]');
    if (!button) return;
    event.stopImmediatePropagation();
    const item = imageUpdates.items.find(row => row.id === button.dataset.imageUpdate);
    if (!item) return;
    const message = item.compose
      ? `${item.name} xizmati image’i yangilanib, konteyner qayta yaratiladi. Davom etilsinmi?`
      : `${item.image} tortilsinmi? Konteynerni keyin qo‘lda qayta yaratish kerak.`;
    if (!(await confirmDialog(message, { danger: true }))) return;
    try {
      const job = await api('/api/image-updates/containers/' + encodeURIComponent(item.id), { method: 'POST' });
      $('modal-title').textContent = 'Image yangilash jarayoni';
      $('modal-body').innerHTML = '<pre class="logs" id="image-update-log">Jarayon boshlandi...</pre>';
      if (!$('modal').open) $('modal').showModal();
      const poll = async () => {
        const result = await api('/api/image-updates/jobs/' + job.id);
        const output = $('image-update-log');
        if (output)
          output.textContent =
            result.output +
            '\n' +
            (result.status === 'done' ? 'Bajarildi' : result.status === 'error' ? 'Xato' : 'Bajarilmoqda...');
        if (result.status === 'running' && output)
          setTimeout(() => poll().catch(error => notify(error.message, 'error')), 1500);
        if (result.status === 'done') await refresh();
      };
      await poll();
    } catch (error) {
      notify(error.message, 'error');
    }
  },
  true
);

loadImageUpdates().catch(() => {});
setInterval(() => {
  if (!document.hidden) loadImageUpdates().catch(() => {});
}, 60000);
