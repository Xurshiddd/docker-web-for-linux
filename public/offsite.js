'use strict';

let offsiteTargets = [];
let offsiteStatus = { queue: [], history: [] };
let offsiteTimer = null;
let offsiteOpenTarget = null;
let offsiteFiles = null;

function offsiteScheduleFields(targets, selected) {
  const missing = selected.filter(id => !targets.some(target => target.id === id));
  const choices = targets.map(
    target =>
      `<label class="backup-check"><input type="checkbox" data-sch-offsite value="${esc(target.id)}" ${selected.includes(target.id) ? 'checked' : ''}> ${esc(target.name)} (${esc(target.type.toUpperCase())})</label>`
  );
  for (const id of missing) {
    choices.push(
      `<label class="backup-check"><input type="checkbox" data-sch-offsite value="${esc(id)}" checked> O‘chirilgan manzil: ${esc(id)}</label>`
    );
  }
  return `<fieldset class="offsite-choices"><legend>Tashqi nusxa</legend>${choices.join('') || '<small>Avval tashqi saqlash manzilini qo‘shing.</small>'}</fieldset>`;
}

function offsiteJobStatus(status) {
  return { waiting: 'Navbatda', running: 'Bajarilmoqda', done: 'Muvaffaqiyatli', error: 'Xato' }[status] || 'Noma’lum';
}

async function loadOffsite() {
  const [targets, status] = await Promise.all([api('/api/offsite/targets'), api('/api/offsite/status')]);
  offsiteTargets = targets.targets;
  offsiteStatus = status;
  if (offsiteOpenTarget && !offsiteTargets.some(target => target.id === offsiteOpenTarget)) {
    offsiteOpenTarget = null;
    offsiteFiles = null;
  }
  const active = status.queue.some(job => job.status === 'waiting' || job.status === 'running');
  if (active && !offsiteTimer) offsiteTimer = setInterval(pollOffsite, 3000);
  if (!active && offsiteTimer) {
    clearInterval(offsiteTimer);
    offsiteTimer = null;
  }
}

async function pollOffsite() {
  try {
    await loadOffsite();
    if (tab === 'backups' && backupTab === 'offsite') renderOffsite();
  } catch (error) {
    clearInterval(offsiteTimer);
    offsiteTimer = null;
    notify(error.message, 'error');
  }
}

function renderOffsite() {
  const targetName = id => offsiteTargets.find(target => target.id === id)?.name || id;
  const rows = offsiteTargets
    .map(target => {
      const last = offsiteStatus.history.find(item => item.target === target.id);
      const result = last ? `${last.ok ? 'Muvaffaqiyatli' : 'Xato'} · ${fmtDate(last.time)}` : 'Hali yuklanmagan';
      return `<tr><td><strong>${esc(target.name)}</strong></td><td>${esc(target.type.toUpperCase())}</td><td>${esc(target.keepLast)} ta</td><td>${esc(result)}</td><td><div class="actions"><button class="action" data-offsite-open="${esc(target.id)}">Fayllar</button><button class="action" data-offsite-test="${esc(target.id)}">Ulanishni tekshirish</button><button class="action icon-action" data-offsite-edit="${esc(target.id)}" title="Tahrirlash" aria-label="Tahrirlash">${icon('edit')}</button><button class="action icon-action danger" data-offsite-delete="${esc(target.id)}" title="O‘chirish" aria-label="O‘chirish">${icon('trash')}</button></div></td></tr>`;
    })
    .join('');
  const jobs = [...offsiteStatus.queue]
    .reverse()
    .map(
      job =>
        `<div class="offsite-job"><strong>${esc({ upload: 'Yuborish', download: 'Serverga yuklab olish', test: 'Ulanishni tekshirish' }[job.operation] || job.operation)} · ${esc(targetName(job.target))}</strong><span>${[job.file, offsiteJobStatus(job.status), fmtDate(job.finished || job.started || job.created)].filter(Boolean).map(esc).join(' · ')}</span>${job.error ? `<span class="offsite-error">${esc(job.error)}</span>` : ''}</div>`
    )
    .join('');
  const target = offsiteTargets.find(item => item.id === offsiteOpenTarget);
  const files = target
    ? `<div class="backup-section"><div class="alert-toolbar"><h2>${esc(target.name)} · Masofadagi fayllar</h2><button class="action" data-offsite-open="${esc(target.id)}">Yangilash</button></div>${offsiteFiles === null ? '<div class="skeleton skeleton-row"></div>' : `<div class="table-wrap"><table><thead><tr><th>Nomi</th><th>Hajm</th><th>Sana</th><th>Amal</th></tr></thead><tbody>${offsiteFiles.map(file => `<tr><td>${esc(file.name)}</td><td>${esc(readableBytes(file.size))}</td><td>${esc(fmtDate(file.modified))}</td><td><button class="action" data-offsite-download="${esc(file.name)}">Serverga yuklab olish</button></td></tr>`).join('')}</tbody></table>${offsiteFiles.length ? '' : '<p>Fayllar yo‘q.</p>'}</div>`}</div>`
    : '';
  $('backup-content').innerHTML =
    `<div class="backup-section"><div class="alert-toolbar"><h2>Tashqi saqlash</h2><button class="primary" data-offsite-add>${icon('plus')} Manzil qo‘shish</button></div><div class="table-wrap"><table><thead><tr><th>Nomi</th><th>Turi</th><th>Saqlanadi</th><th>Oxirgi yuklash</th><th>Amallar</th></tr></thead><tbody>${rows}</tbody></table>${rows ? '' : '<p>Hozircha manzillar yo‘q.</p>'}</div></div>${files}<div class="backup-section"><div class="alert-toolbar"><h2>Navbat va holat</h2><button class="action" data-offsite-refresh>Yangilash</button></div><div aria-live="polite">${jobs || '<p>Hozircha amallar yo‘q.</p>'}</div></div>`;
}

function offsiteTargetDialog(target = {}) {
  const editing = Boolean(target.id);
  $('modal-title').textContent = editing ? 'Manzilni tahrirlash' : 'Manzil qo‘shish';
  $('modal-body').innerHTML =
    `<div class="settings-form"><label>Nomi<input id="off-name" class="modal-input" required maxlength="100" value="${esc(target.name || '')}"></label><label>Turi<select id="off-type" ${editing ? 'disabled' : ''}><option value="s3">S3</option><option value="sftp">SFTP</option></select></label><div id="off-fields"></div><label>Saqlanadigan nusxalar soni<input id="off-keep" class="modal-input" type="number" min="1" max="100" step="1" required value="${esc(target.keepLast || 5)}"></label><button type="button" id="off-save" class="primary">Saqlash</button></div>`;
  $('off-type').value = target.type || 's3';
  const field = (key, label, options = {}) =>
    `<label>${label}${options.textarea ? `<textarea id="off-${key}" rows="5" placeholder="${editing ? 'Bo‘sh qolsa o‘zgartirilmaydi' : ''}"></textarea>` : `<input id="off-${key}" class="modal-input" type="${options.secret ? 'password' : options.number ? 'number' : 'text'}" ${options.number ? 'min="1" max="65535" step="1"' : ''} ${options.required ? 'required' : ''} ${options.secret ? `autocomplete="new-password" placeholder="${editing ? 'Bo‘sh qolsa o‘zgartirilmaydi' : ''}"` : `value="${esc(target[key] ?? options.default ?? '')}"`}>`}</label>`;
  const fill = () => {
    $('off-fields').innerHTML =
      $('off-type').value === 's3'
        ? field('endpoint', 'Endpoint') +
          field('region', 'Region') +
          field('bucket', 'Bucket', { required: true }) +
          field('accessKey', 'Access key', { secret: true }) +
          field('secret', 'Secret', { secret: true }) +
          field('prefix', 'Prefix')
        : field('host', 'Host', { required: true }) +
          field('port', 'Port', { number: true, required: true, default: 22 }) +
          field('user', 'Foydalanuvchi', { required: true }) +
          field('password', 'Parol', { secret: true }) +
          field('privateKey', 'Private key', { textarea: true }) +
          field('path', 'Yo‘l', { required: true });
  };
  $('off-type').onchange = fill;
  fill();
  if (!$('modal').open) $('modal').showModal();
  $('off-save').onclick = async () => {
    try {
      const type = $('off-type').value;
      const keys =
        type === 's3'
          ? ['endpoint', 'region', 'bucket', 'accessKey', 'secret', 'prefix']
          : ['host', 'port', 'user', 'password', 'privateKey', 'path'];
      if (['off-name', 'off-keep', ...keys.map(key => 'off-' + key)].some(id => !$(id).reportValidity())) return;
      const body = { name: $('off-name').value, type, keepLast: Number($('off-keep').value) };
      for (const key of keys) body[key] = key === 'port' ? Number($('off-' + key).value) : $('off-' + key).value;
      await withLoading($('off-save'), () =>
        api('/api/offsite/targets' + (editing ? '/' + encodeURIComponent(target.id) : ''), {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        })
      );
      $('modal').close();
      await loadOffsite();
      renderOffsite();
      notify('Manzil saqlandi', 'success');
    } catch (error) {
      notify(error.message, 'error');
    }
  };
}

async function offsiteUploadDialog(file) {
  try {
    const { targets } = await api('/api/offsite/targets');
    $('modal-title').textContent = 'Tashqariga yuborish';
    $('modal-body').innerHTML =
      `<div class="settings-form"><p>${esc(file)}</p>${targets.length ? `<label>Manzil<select id="off-upload-target">${targets.map(target => `<option value="${esc(target.id)}">${esc(target.name)} (${esc(target.type.toUpperCase())})</option>`).join('')}</select></label><button type="button" class="primary" id="off-upload-start">Yuborish</button>` : '<p>Avval tashqi saqlash manzilini qo‘shing.</p>'}</div>`;
    if (!$('modal').open) $('modal').showModal();
    if (!targets.length) return;
    $('off-upload-start').onclick = async () => {
      try {
        await withLoading($('off-upload-start'), () =>
          api('/api/offsite/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ target: $('off-upload-target').value, file })
          })
        );
        $('modal').close();
        notify('Yuborish navbatga qo‘shildi', 'success');
        await loadOffsite();
      } catch (error) {
        notify(error.message, 'error');
      }
    };
  } catch (error) {
    notify(error.message, 'error');
  }
}

$('backup-content').addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || backupTab !== 'offsite') return;
  try {
    if (button.hasAttribute('data-offsite-add')) return offsiteTargetDialog();
    if (button.dataset.offsiteEdit)
      return offsiteTargetDialog(offsiteTargets.find(target => target.id === button.dataset.offsiteEdit));
    if (button.dataset.offsiteDelete) {
      const target = offsiteTargets.find(item => item.id === button.dataset.offsiteDelete);
      if (!target || !(await confirmDialog(`${target.name} manzili o‘chirilsinmi?`, { danger: true }))) return;
      await api('/api/offsite/targets/' + encodeURIComponent(target.id), { method: 'DELETE' });
      await loadOffsite();
      renderOffsite();
      return;
    }
    if (button.dataset.offsiteOpen) {
      offsiteOpenTarget = button.dataset.offsiteOpen;
      offsiteFiles = null;
      renderOffsite();
      const id = offsiteOpenTarget;
      try {
        const result = await api('/api/offsite/targets/' + encodeURIComponent(id) + '/files');
        if (offsiteOpenTarget === id) offsiteFiles = result.files;
      } catch (error) {
        if (offsiteOpenTarget === id) offsiteFiles = [];
        throw error;
      } finally {
        if (tab === 'backups' && backupTab === 'offsite') renderOffsite();
      }
      return;
    }
    if (button.dataset.offsiteTest) {
      await api('/api/offsite/targets/' + encodeURIComponent(button.dataset.offsiteTest) + '/test', { method: 'POST' });
      notify('Ulanish sinovi navbatga qo‘shildi');
    } else if (button.dataset.offsiteDownload) {
      await api('/api/offsite/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: offsiteOpenTarget, name: button.dataset.offsiteDownload })
      });
      notify('Yuklab olish navbatga qo‘shildi');
    } else if (!button.hasAttribute('data-offsite-refresh')) return;
    await loadOffsite();
    renderOffsite();
  } catch (error) {
    notify(error.message, 'error');
  }
});
