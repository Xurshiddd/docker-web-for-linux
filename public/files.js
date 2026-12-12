'use strict';

const filesState = { path: '/', entries: [], hidden: false, sort: 'name', sequence: 0 };
const filesPage = $('files-page');
const filesUrl = (op, path) => `/api/files/${op}?path=${encodeURIComponent(path)}`;
const filesJoin = (dir, name) => (dir === '/' ? '/' : dir + '/') + name;

async function openFiles(path = '/') {
  if (tab !== 'files') document.querySelector('[data-tab="files"]').click();
  await loadFiles(path);
}

async function loadFiles(path = filesState.path) {
  const sequence = ++filesState.sequence;
  filesPage.innerHTML =
    '<div class="monitor-panel"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div>';
  try {
    const result = await api(filesUrl('list', path));
    if (sequence !== filesState.sequence) return;
    filesState.path = path;
    filesState.entries = result.entries;
    filesState.truncated = result.truncated;
    renderFiles();
  } catch (error) {
    if (sequence !== filesState.sequence) return;
    filesPage.innerHTML = `<div class="monitor-panel"><p class="error">${esc(error.message)}</p><button type="button" class="outline" data-files-action="reload">Qayta urinish</button></div>`;
  }
}

function renderFiles() {
  const parts = filesState.path.split('/').filter(Boolean);
  const crumbs = ['/', ...parts.map((_, i) => '/' + parts.slice(0, i + 1).join('/'))];
  const entries = filesState.entries
    .map((entry, index) => ({ ...entry, index }))
    .filter(entry => filesState.hidden || !entry.name.startsWith('.'));
  entries.sort((a, b) => {
    const key = filesState.sort;
    if (key === 'size' || key === 'mtime') return b[key] - a[key] || a.name.localeCompare(b.name);
    return String(a[key]).localeCompare(String(b[key])) || a.name.localeCompare(b.name);
  });
  filesPage.innerHTML = `<div class="monitor-panel files-panel">
    <div class="files-toolbar"><button type="button" class="outline" data-files-action="up" ${filesState.path === '/' ? 'disabled' : ''}>Yuqoriga</button>
    <nav class="files-crumbs" aria-label="Fayl manzili">${crumbs.map((p, i) => `<button type="button" class="action" data-files-crumb="${i}">${esc(i ? parts[i - 1] : '/')}</button>`).join(' / ')}</nav></div>
    <form id="files-path-form" class="files-toolbar"><label class="files-path">Manzil <input class="modal-input" name="path" value="${esc(filesState.path)}" required></label><button class="outline">Ochish</button></form>
    <div class="files-toolbar"><button type="button" class="outline" data-files-action="mkdir">Yangi katalog</button><label class="outline files-upload-label">Fayl yuklash<input id="files-upload" type="file" multiple></label><button type="button" class="outline" data-files-action="hidden">${filesState.hidden ? 'Yashirinlarni yashirish' : 'Yashirinlarni ko‘rsatish'}</button><label>Saralash <select id="files-sort" class="filter"><option value="name">Nom</option><option value="type">Tur</option><option value="size">Hajm</option><option value="mtime">Sana</option></select></label><button type="button" class="outline" data-files-action="reload">Yangilash</button></div>
    <div id="files-drop" class="files-drop">Fayllarni yuklash uchun shu yerga tashlang</div><div id="files-progress" aria-live="polite"></div>
    ${filesState.truncated ? '<p class="error">Katalog juda katta: faqat dastlabki 2000 ta element ko‘rsatilgan.</p>' : ''}
    <div class="table-wrap"><table class="files-table"><thead><tr><th>Nomi / turi</th><th>Hajm</th><th>Huquqlar</th><th>Egasi:guruhi</th><th>O‘zgargan sana</th><th>Amallar</th></tr></thead><tbody>${entries.map(entry => `<tr><td><button type="button" class="details-link files-name" data-files-action="open" data-index="${entry.index}">${esc(entry.name)}</button><br><small>${esc(entry.type === 'directory' ? 'Katalog' : entry.type === 'symlink' ? 'Symlink → ' + entry.target : entry.type === 'file' ? 'Fayl' : 'Boshqa')}</small></td><td>${esc(readableBytes(entry.size))}</td><td>${esc(entry.permissions)} (${esc(entry.mode)})</td><td>${esc(entry.owner)}:${esc(entry.group)}</td><td>${esc(fmtDate(new Date(entry.mtime * 1000).toISOString()))}</td><td><div class="actions">${['file', 'directory'].includes(entry.type) ? `<a class="action" href="${esc(filesUrl(entry.type === 'directory' ? 'archive' : 'download', filesJoin(filesState.path, entry.name)))}" download>Yuklab olish</a>` : ''}<details class="files-more"><summary class="action">Yana</summary><div class="files-menu"><button type="button" class="action" data-files-action="rename" data-index="${entry.index}">Nomini o‘zgartirish</button><button type="button" class="action" data-files-action="copy" data-index="${entry.index}">Nusxalash</button><button type="button" class="action" data-files-action="chmod" data-index="${entry.index}">Huquqlar</button><button type="button" class="action" data-files-action="chown" data-index="${entry.index}">Ega / guruh</button></div></details><button type="button" class="action danger" data-files-action="delete" data-index="${entry.index}">O‘chirish</button></div></td></tr>`).join('')}</tbody></table>${entries.length ? '' : '<p>Bu katalogda element yo‘q.</p>'}</div></div>`;
  $('files-sort').value = filesState.sort;
}

function filesDialog(title, html, onSubmit) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
  $('files-dialog-submit').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await onSubmit();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
}

async function filesPost(op, body) {
  return api('/api/files/' + op, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function filesEditor(path) {
  const result = await api(filesUrl('read', path));
  filesDialog(
    'Matn muharriri',
    `<p class="files-name">${esc(path)}</p><textarea id="files-editor" class="modal-input files-editor" aria-label="Fayl matni"></textarea><button type="button" class="primary" id="files-dialog-submit">Saqlash</button>`,
    async () => {
      try {
        await filesPost('save', {
          path,
          content: $('files-editor').value,
          version: { mtimeNs: result.mtimeNs, size: result.size }
        });
        $('modal').close();
        notify('Fayl saqlandi', 'success');
        await loadFiles();
      } catch (error) {
        if (error.message.includes('tashqaridan o‘zgargan')) {
          notify('Fayl tashqaridan o‘zgargan. Matningizni nusxalab oling va faylni qayta oching.', 'error');
          return;
        }
        throw error;
      }
    }
  );
  $('files-editor').value = result.content;
}

async function filesAction(action, entry) {
  const path = entry ? filesJoin(filesState.path, entry.name) : filesState.path;
  if (action === 'reload') return loadFiles();
  if (action === 'up') return loadFiles(filesState.path.slice(0, filesState.path.lastIndexOf('/')) || '/');
  if (action === 'hidden') {
    filesState.hidden = !filesState.hidden;
    return renderFiles();
  }
  if (action === 'open') {
    if (entry.type === 'directory') return loadFiles(path);
    if (entry.type === 'file') return filesEditor(path);
    return notify('Bu turdagi elementni ochib bo‘lmaydi');
  }
  if (action === 'delete') {
    const count = entry.type === 'directory' ? (await api(filesUrl('count', path))).count : null;
    if (
      !(await confirmDialog(
        `${path} o‘chirilsinmi?${count === null ? '' : `\nKatalog ichida ${count} ta bevosita element bor; barcha ichki fayllar ham o‘chiriladi.`}`,
        { danger: true }
      ))
    )
      return;
    await filesPost('delete', { path });
    notify('O‘chirildi', 'success');
    return loadFiles();
  }
  const fields =
    action === 'mkdir'
      ? '<label>Katalog nomi<input id="files-value" class="modal-input" required></label>'
      : action === 'rename' || action === 'copy'
        ? `<label>Yangi mutlaq yo‘l<input id="files-value" class="modal-input" value="${esc(path)}" required></label>`
        : action === 'chmod'
          ? `<label>Oktal huquqlar<input id="files-value" class="modal-input" value="${esc(entry.mode)}" inputmode="numeric" required></label>`
          : '<label>UID<input id="files-uid" class="modal-input" type="number" min="0" required></label><label>GID<input id="files-gid" class="modal-input" type="number" min="0" required></label>';
  const titles = {
    mkdir: 'Yangi katalog',
    rename: 'Nomini o‘zgartirish',
    copy: 'Nusxalash',
    chmod: 'Huquqlarni o‘zgartirish',
    chown: 'Egasi va guruhini o‘zgartirish'
  };
  filesDialog(
    titles[action],
    `<p class="files-name">${esc(path)}</p>${fields}<button type="button" class="primary" id="files-dialog-submit">Tasdiqlash</button>`,
    async () => {
      let body = { path };
      if (action === 'mkdir') {
        const name = $('files-value').value;
        if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\0'))
          throw Error('Katalog nomi noto‘g‘ri');
        body.path = filesJoin(path, name);
      } else if (action === 'rename' || action === 'copy') body.target = $('files-value').value;
      else if (action === 'chmod') body.mode = $('files-value').value;
      else {
        if (!$('files-uid').value || !$('files-gid').value) throw Error('UID va GID kiriting');
        body.uid = Number($('files-uid').value);
        body.gid = Number($('files-gid').value);
      }
      await filesPost(action, body);
      $('modal').close();
      notify('Amal bajarildi', 'success');
      await loadFiles();
    }
  );
}

function filesUploadRequest(file, path, progress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', filesUrl('upload', path));
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) progress.value = (event.loaded / event.total) * 100;
    };
    xhr.onerror = () => reject(Error('Yuklashda tarmoq xatosi'));
    xhr.onabort = () => reject(Error('Yuklash bekor qilindi'));
    xhr.onload = () => {
      let result = {};
      try {
        result = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 403 && result.sudo) return resolve(false);
      if (xhr.status < 200 || xhr.status >= 300) return reject(Error(result.error || 'Yuklash bajarilmadi'));
      resolve(true);
    };
    xhr.send(file);
  });
}

async function filesUpload(list) {
  const directory = filesState.path;
  const files = [...list];
  if (!files.length) return;
  if (
    !(await confirmDialog(
      `${files.length} ta fayl ${directory} katalogiga yuklansinmi? Bir xil nomli fayllar almashtiriladi.`
    ))
  )
    return;
  const area = $('files-progress');
  for (const file of files) {
    const row = document.createElement('div');
    row.className = 'files-progress-row';
    row.innerHTML = `<span>${esc(file.name)}</span><progress max="100" value="0"></progress><span>Yuklanmoqda...</span>`;
    area.append(row);
    const progress = row.querySelector('progress');
    try {
      let done = await filesUploadRequest(file, filesJoin(directory, file.name), progress);
      if (!done) {
        await requestSudo();
        done = await filesUploadRequest(file, filesJoin(directory, file.name), progress);
      }
      if (!done) throw Error('Sudo tasdig‘i talab qilinadi');
      row.lastElementChild.textContent = 'Yuklandi';
    } catch (error) {
      row.lastElementChild.textContent = error.message;
      notify(`${file.name}: ${error.message}`, 'error');
    }
  }
  if (tab === 'files' && filesState.path === directory) {
    const result = await api(filesUrl('list', directory));
    filesState.entries = result.entries;
    filesState.truncated = result.truncated;
    const statuses = area.cloneNode(true);
    renderFiles();
    $('files-progress').replaceWith(statuses);
  }
}

filesPage.addEventListener('click', event => {
  const crumb = event.target.closest('[data-files-crumb]');
  if (crumb) {
    const index = Number(crumb.dataset.filesCrumb);
    const parts = filesState.path.split('/').filter(Boolean);
    loadFiles(index ? '/' + parts.slice(0, index).join('/') : '/');
    return;
  }
  const button = event.target.closest('[data-files-action]');
  if (!button) return;
  const entry = button.dataset.index === undefined ? null : filesState.entries[Number(button.dataset.index)];
  Promise.resolve(filesAction(button.dataset.filesAction, entry)).catch(error => notify(error.message, 'error'));
});
filesPage.addEventListener('submit', event => {
  if (event.target.id !== 'files-path-form') return;
  event.preventDefault();
  loadFiles(event.target.elements.path.value);
});
filesPage.addEventListener('change', event => {
  if (event.target.id === 'files-sort') {
    filesState.sort = event.target.value;
    renderFiles();
  }
  if (event.target.id === 'files-upload')
    filesUpload(event.target.files).catch(error => notify(error.message, 'error'));
});
filesPage.addEventListener('dragover', event => {
  if (!event.target.closest('#files-drop')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
filesPage.addEventListener('drop', event => {
  if (!event.target.closest('#files-drop')) return;
  event.preventDefault();
  filesUpload(event.dataTransfer.files).catch(error => notify(error.message, 'error'));
});
document.querySelector('[data-tab="files"]').addEventListener('click', () => loadFiles());

if (typeof document !== 'undefined' && document.addEventListener)
  document.addEventListener('click', event => {
    for (const menu of document.querySelectorAll('.files-more[open]')) {
      if (!menu.contains(event.target) || event.target.closest('.files-menu button')) menu.open = false;
    }
  });
