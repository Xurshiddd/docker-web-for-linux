'use strict';

function certDate(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleDateString('uz-UZ') : '—';
}

function certDays(cert) {
  if (cert.daysLeft === null || !Number.isFinite(cert.daysLeft)) return '—';
  if (cert.notAfter && Date.parse(cert.notAfter) <= Date.now()) {
    return '<span class="alert-pill critical">Muddati o‘tgan</span>';
  }
  const color = cert.daysLeft < 7 ? 'critical' : cert.daysLeft < 14 ? 'warning' : 'resolved';
  return `<span class="alert-pill ${color}">${esc(String(cert.daysLeft))} kun</span>`;
}

function renderCerts(result) {
  nginxPage.innerHTML = `<div class="alert-tabs"><button data-nginx-action="vhosts">Virtual hostlar</button><button class="active" data-nginx-action="certs">Sertifikatlar</button></div><div class="monitor-panel"><div class="alert-toolbar"><h2>Sertifikatlar</h2><button class="outline" data-nginx-action="cert-renew-all">Hammasini yangilash</button><button class="primary" data-nginx-action="cert-issue">Sertifikat olish</button></div><p class="modal-help">Panelda avto-yangilash: ${result.autoRenew ? 'yoqilgan' : 'o‘chirilgan'}. ${result.hostRenewal ? 'Hostda certbot timer yoki cron topildi; yangilashni host boshqaradi.' : 'Hostda certbot timer yoki cron topilmadi.'}</p><div class="table-wrap"><table><thead><tr><th>Nom</th><th>Domenlar</th><th>Tugash sanasi</th><th>Qolgan kunlar</th><th>Emitent</th><th>Vhostlar</th><th>Amallar</th></tr></thead><tbody>${result.certificates.map((cert, i) => `<tr><td>${esc(cert.name)}</td><td>${esc(cert.domains.join(', ') || cert.error || '—')}</td><td>${esc(certDate(cert.notAfter))}</td><td>${certDays(cert)}</td><td>${esc(cert.issuer || '—')}</td><td>${esc(cert.vhosts.map(v => v.name + (v.enabled ? '' : ' (o‘chiq)')).join(', ') || '—')}</td><td><div class="actions"><button class="action" data-nginx-action="cert-renew" data-index="${i}">Yangilash</button><button class="action danger" data-nginx-action="cert-delete" data-index="${i}" ${cert.vhosts.length ? 'disabled title="Sertifikat vhost tomonidan ishlatilmoqda"' : ''}>O‘chirish</button></div></td></tr>`).join('')}</tbody></table>${result.certificates.length ? '' : '<p>Sertifikatlar topilmadi.</p>'}</div></div>`;
  nginxPage.dataset.certEmail = result.email || '';
}

async function certPost(path, body) {
  return api('/api/certs/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function certIssue() {
  nginxDialog(
    'Sertifikat olish',
    `<div class="settings-form"><label>Domenlar (vergul yoki yangi qator bilan)<textarea id="cert-domains" class="modal-input" rows="3" placeholder="example.com, www.example.com"></textarea></label><label>Email<input id="cert-email" class="modal-input" type="email" value="${esc(nginxPage.dataset.certEmail || '')}"></label><label>Vhostga ulash (ixtiyoriy)<select id="cert-vhost"><option value="">Tanlanmagan</option>${nginxFiles.map(file => `<option value="${esc(file.name)}">${esc(file.name)}${file.enabled ? '' : ' (o‘chiq)'}</option>`).join('')}</select></label><label><input id="cert-dry" type="checkbox"> Avval sinov (dry run)</label><p class="modal-help">DNS serverga yo‘naltirilgan va 80-port ochiq bo‘lishi kerak. Vhostga ulash uning konfiguratsiyasini qayta yaratadi.</p><p id="cert-error" class="error" hidden></p><button id="cert-start" class="primary" type="button">Boshlash</button><pre id="cert-log" class="logs" aria-live="polite" hidden></pre><div id="cert-result"></div></div>`
  );
  $('cert-start').onclick = async () => {
    const button = $('cert-start');
    const log = $('cert-log');
    const resultBox = $('cert-result');
    const errorBox = $('cert-error');
    const domains = $('cert-domains')
      .value.split(/[\s,]+/)
      .filter(Boolean);
    const dryRun = $('cert-dry').checked;
    const vhost = $('cert-vhost').value;
    button.disabled = true;
    errorBox.hidden = true;
    resultBox.textContent = '';
    try {
      const body = { domains, email: $('cert-email').value.trim(), dryRun };
      if (vhost) body.vhost = vhost;
      const { job } = await certPost('issue', body);
      log.hidden = false;
      let current = job;
      while (true) {
        log.textContent = current.output || 'Jarayon bajarilmoqda...';
        if (current.status !== 'running') break;
        await new Promise(resolve => setTimeout(resolve, 1500));
        current = (await api('/api/certs/jobs/' + encodeURIComponent(job.id))).job;
      }
      if (current.status !== 'success') throw Error('Sertifikat olishda xato yuz berdi. Logni tekshiring.');
      resultBox.textContent = dryRun ? 'Sinov muvaffaqiyatli yakunlandi.' : 'Sertifikat muvaffaqiyatli olindi.';
      if (!dryRun && domains.length) {
        const monitorButton = document.createElement('button');
        monitorButton.type = 'button';
        monitorButton.className = 'action';
        monitorButton.textContent = 'SSL monitor qo‘shish';
        monitorButton.onclick = async () => {
          monitorButton.disabled = true;
          try {
            await api('/api/monitors', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: ('SSL ' + domains[0]).slice(0, 100),
                url: 'https://' + domains[0],
                method: 'GET',
                interval: 300,
                timeout: 10,
                expectStatus: '200-399',
                keyword: '',
                enabled: true
              })
            });
            monitorButton.textContent = 'SSL monitor qo‘shildi';
          } catch (error) {
            monitorButton.disabled = false;
            errorBox.textContent = error.message;
            errorBox.hidden = false;
          }
        };
        resultBox.append(' ', monitorButton);
      }
      loadNginx();
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      button.disabled = false;
    }
  };
}

async function certAction(action, button) {
  if (action === 'cert-issue') return certIssue();
  const cert = nginxCertificates[Number(button.dataset.index)];
  const all = action === 'cert-renew-all';
  if (!all && !cert) return;
  const deleting = action === 'cert-delete';
  if (deleting && cert.vhosts.length) return;
  const message = all
    ? 'Barcha sertifikatlar yangilansinmi?'
    : `${cert.name}: ${deleting ? 'o‘chirilsinmi' : 'yangilansinmi'}?`;
  if (!(await confirmDialog(message, { danger: deleting }))) return;
  button.disabled = true;
  try {
    const result = await certPost(deleting ? 'delete' : 'renew', all ? { all: true } : { name: cert.name });
    await loadNginx();
    nginxDialog(
      deleting ? 'Sertifikat o‘chirildi' : 'Yangilash natijasi',
      `<pre class="logs">${esc(result.output || 'Amal bajarildi')}</pre>`
    );
  } catch (error) {
    button.disabled = false;
    throw error;
  }
}
