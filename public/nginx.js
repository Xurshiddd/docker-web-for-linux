'use strict';

const nginxPage = $('nginx-page');
const nginxNav = document.querySelector('[data-tab="nginx"]');
let nginxFiles = [];
let nginxTab = 'vhosts';
let nginxCertificates = [];

adminOnly(() => api('/api/nginx/status'))
  .then(result => {
    if (!result) return;
    nginxNav.hidden = result.mode === 'off';
  })
  .catch(() => {});

async function loadNginx() {
  nginxPage.innerHTML = '<div class="monitor-panel">Yuklanmoqda...</div>';
  try {
    nginxFiles = (await api('/api/nginx')).files;
    let certResult;
    try {
      certResult = await api('/api/certs');
      nginxCertificates = certResult.certificates;
    } catch (error) {
      nginxCertificates = [];
      if (nginxTab === 'certs') throw error;
    }
    if (nginxTab === 'certs') {
      renderCerts(certResult);
      return;
    }
    nginxPage.innerHTML = `<div class="alert-tabs"><button class="active" data-nginx-action="vhosts">Virtual hostlar</button><button data-nginx-action="certs">Sertifikatlar</button></div><div class="monitor-panel"><div class="alert-toolbar"><h2>Virtual hostlar</h2><div><button class="outline" data-nginx-action="test">Konfiguratsiyani tekshirish</button> <button class="primary" data-nginx-action="create">Yangi vhost</button></div></div><div class="table-wrap"><table><thead><tr><th>Fayl</th><th>Domenlar</th><th>Portlar</th><th>SSL</th><th>Proxy</th><th>Holat</th><th>Amallar</th></tr></thead><tbody>${nginxFiles
      .map(
        (file, i) =>
          `<tr><td>${esc(file.name)}</td><td>${esc(file.serverNames.join(', '))}</td><td>${esc(file.listens.join(', '))}</td><td>${
            file.ssl
              ? 'Ha' +
                esc(
                  nginxCertificates
                    .filter(cert =>
                      cert.vhosts.some(vhost => vhost.name === file.name && vhost.enabled === file.enabled)
                    )
                    .map(cert => ' · ' + certDate(cert.notAfter))
                    .join('')
                )
              : 'Yo‘q'
          }</td><td>${esc(file.proxies.join(', '))}</td><td>${file.enabled ? 'Yoqilgan' : 'O‘chirilgan'}</td><td><div class="actions"><button class="action" data-nginx-action="edit" data-index="${i}">Ko‘rish / tahrirlash</button><button class="action" data-nginx-action="toggle" data-index="${i}">${file.enabled ? 'O‘chirish' : 'Yoqish'}</button><button class="action danger" data-nginx-action="remove" data-index="${i}">Faylni o‘chirish</button></div></td></tr>`
      )
      .join('')}</tbody></table>${nginxFiles.length ? '' : '<p>Konfiguratsiyalar topilmadi.</p>'}</div></div>`;
  } catch (error) {
    nginxPage.textContent = error.message;
  }
}

function nginxDialog(title, html) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
}

async function nginxChange(body) {
  await api('/api/nginx/change', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  notify('Nginx konfiguratsiyasi yangilandi', 'success');
  await loadNginx();
}

async function nginxEdit(file) {
  const result = await api('/api/nginx/file?name=' + encodeURIComponent(file.name) + '&enabled=' + file.enabled);
  nginxDialog(
    file.name,
    `<div class="nginx-editor"><pre id="nginx-lines" aria-hidden="true"></pre><textarea id="nginx-content" class="modal-input" spellcheck="false" aria-label="Konfiguratsiya">${esc(result.content)}</textarea></div><p class="error" id="nginx-error" hidden></p><button type="button" class="primary" id="nginx-save">Saqlash va qayta yuklash</button>`
  );
  const content = $('nginx-content');
  const numbers = $('nginx-lines');
  const update = () => {
    numbers.textContent = Array.from({ length: content.value.split('\n').length }, (_, i) => i + 1).join('\n');
  };
  content.oninput = update;
  content.onscroll = () => {
    numbers.scrollTop = content.scrollTop;
  };
  update();
  $('nginx-save').onclick = async () => {
    try {
      await nginxChange({ action: 'write', name: file.name, enabled: file.enabled, content: content.value });
      $('modal').close();
    } catch (error) {
      $('nginx-error').hidden = false;
      $('nginx-error').textContent = error.message;
    }
  };
}

function nginxCreate() {
  const containers = data.containers || [];
  nginxDialog(
    'Yangi virtual host',
    `<div class="settings-form"><label>Fayl nomi<input id="nginx-name" class="modal-input" placeholder="example.conf"></label><label>Domenlar (vergul yoki bo‘sh joy bilan)<input id="nginx-domains" class="modal-input" placeholder="example.com www.example.com"></label><label>Maqsad<input id="nginx-upstream" class="modal-input" placeholder="http://app:3000"></label><label>Konteyner tanlash<select id="nginx-container"><option value="">Tanlanmagan</option>${containers.map(c => `<option value="${esc((c.Names || '').split(',')[0].replace(/^\//, ''))}">${esc(c.Names || c.ID)}</option>`).join('')}</select></label><small>Nginx va tanlangan konteyner bir Docker tarmog‘ida bo‘lishi kerak. Maqsad portini kiriting.</small><label>So‘rov hajmi<input id="nginx-body" class="modal-input" value="10m"></label><label><input id="nginx-websocket" type="checkbox"> WebSocket</label><p>Avval HTTP (80) konfiguratsiyasi yaratiladi.</p><p class="error" id="nginx-error" hidden></p><button type="button" class="primary" id="nginx-create-save">Yaratish</button></div>`
  );
  $('nginx-container').onchange = event => {
    if (event.target.value) $('nginx-upstream').value = 'http://' + event.target.value + ':3000';
  };
  $('nginx-create-save').onclick = async () => {
    try {
      await nginxChange({
        action: 'create',
        name: $('nginx-name').value.trim(),
        domains: $('nginx-domains')
          .value.trim()
          .split(/[\s,]+/),
        upstream: $('nginx-upstream').value.trim(),
        bodySize: $('nginx-body').value.trim(),
        websocket: $('nginx-websocket').checked
      });
      $('modal').close();
    } catch (error) {
      $('nginx-error').hidden = false;
      $('nginx-error').textContent = error.message;
    }
  };
}

nginxNav.addEventListener('click', loadNginx);
nginxPage.onclick = async event => {
  const button = event.target.closest('[data-nginx-action]');
  if (!button) return;
  const action = button.dataset.nginxAction;
  const file = nginxFiles[Number(button.dataset.index)];
  try {
    if (action === 'certs' || action === 'vhosts') {
      nginxTab = action;
      return await loadNginx();
    }
    if (action.startsWith('cert-')) return await certAction(action, button);
    if (action === 'create') return nginxCreate();
    if (action === 'test') {
      const result = await api('/api/nginx/test');
      return nginxDialog(
        'Nginx tekshiruvi',
        `<pre class="journal-list">${esc(result.output || 'Tekshiruv muvaffaqiyatli')}</pre>`
      );
    }
    if (action === 'edit') return await nginxEdit(file);
    if (
      (action === 'toggle' || action === 'remove') &&
      (await confirmDialog(`${file.name}: amal bajarilsinmi?`, { danger: action === 'remove' }))
    ) {
      await nginxChange({ action, name: file.name, enabled: file.enabled });
    }
  } catch (error) {
    if (action === 'test') nginxDialog('Nginx tekshiruvi', `<pre class="journal-list">${esc(error.message)}</pre>`);
    else notify(error.message, 'error');
  }
};
