'use strict';

function renderContainerResources(id, resources) {
  const r = resources;
  const MiB = 1048576;
  // Inputs are in MiB; the API works in bytes. -1 (unlimited swap) is kept as is.
  const toMiB = bytes => (bytes > 0 ? Math.round(bytes / MiB) : bytes);
  const toBytes = mib => (mib > 0 ? Math.round(mib * MiB) : mib);
  const options = [
    ['no', 'Qayta ishga tushirmaslik'],
    ['always', 'Doimo'],
    ['unless-stopped', 'Qo‘lda to‘xtatilmaguncha'],
    ['on-failure', 'Xatoda']
  ];
  const section = document.createElement('section');
  section.className = 'container-resources';
  section.innerHTML = `<h3>Resurslar</h3>
    ${r.compose ? '<p class="error">Compose konteyneri qayta yaratilganda Compose faylidagi qiymatlar qaytadi.</p>' : ''}
    <div class="settings-form">
      <label>CPU chegarasi (0 — cheklanmagan)<input class="modal-input" id="resource-cpus" type="number" min="0" max="100000" step="0.000000001" value="${esc(r.cpus)}"></label>
      <label>Xotira chegarasi, MiB (0 — cheklanmagan)<input class="modal-input" id="resource-memory" type="number" min="0" step="1" value="${esc(toMiB(r.memory))}"></label>
      <label>Xotira va swap jami, MiB (0 — standart, -1 — cheklanmagan)<input class="modal-input" id="resource-swap" type="number" min="-1" step="1" value="${esc(toMiB(r.memorySwap))}"></label>
      <label>Qayta ishga tushirish siyosati<select id="resource-restart">${options.map(([value, label]) => `<option value="${esc(value)}" ${r.restart === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></label>
      <label id="resource-retries-label">Xatoda urinishlar soni (0 — cheklanmagan)<input class="modal-input" id="resource-retries" type="number" min="0" max="100000" step="1" value="${esc(r.retries)}"></label>
      <button type="button" class="primary" id="resource-save">Resurslarni saqlash</button>
    </div>`;
  $('modal-body').appendChild(section);
  const restart = $('resource-restart');
  const toggleRetries = () => {
    $('resource-retries-label').hidden = restart.value !== 'on-failure';
  };
  restart.onchange = toggleRetries;
  toggleRetries();
  $('resource-save').onclick = async () => {
    const fields = ['resource-cpus', 'resource-memory', 'resource-swap'];
    if (restart.value === 'on-failure') fields.push('resource-retries');
    if (fields.some(field => !$(field).value || !$(field).reportValidity())) return;
    const values = {
      cpus: Number($('resource-cpus').value),
      memory: toBytes(Number($('resource-memory').value)),
      memorySwap: toBytes(Number($('resource-swap').value)),
      restart: restart.value,
      retries: restart.value === 'on-failure' ? Number($('resource-retries').value) : 0
    };
    const changes = {};
    for (const key of ['cpus', 'memory', 'memorySwap']) {
      const same = key === 'cpus' ? values[key] === r[key] : toMiB(values[key]) === toMiB(r[key]);
      if (!same) changes[key] = values[key];
    }
    if (values.restart !== r.restart || values.retries !== r.retries) {
      changes.restart = values.restart;
      changes.retries = values.retries;
    }
    if (!Object.keys(changes).length) return notify('O‘zgarish yo‘q');
    try {
      await withLoading($('resource-save'), () =>
        api(`/api/containers/${encodeURIComponent(id)}/resources`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(changes)
        })
      );
      notify('Resurslar saqlandi', 'success');
      await showDetails(id);
    } catch (error) {
      notify(error.message, 'error');
    }
  };
}
