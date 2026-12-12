'use strict';
let cronData = null;
function resetCronView() {
  cronData = null;
}
async function showCron() {
  const content = $('service-content');
  content.innerHTML = '<div class="skeleton">Yuklanmoqda...</div>';
  try {
    cronData = await api('/api/cron');
    const jobs = cronData.jobs
      .map((job, i) => {
        const editable = job.source.startsWith('/var/spool/cron/');
        const actions = editable
          ? `<button class="action" data-cron="edit" data-index="${i}">Tahrirlash</button> <button class="action" data-cron="toggle" data-index="${i}">${job.enabled ? 'O‘chirish' : 'Yoqish'}</button> <button class="action" data-cron="run" data-index="${i}">Hozir ishga tushirish</button> <button class="action" data-cron="delete" data-index="${i}">Olib tashlash</button>`
          : 'Faqat o‘qish';
        return `<tr><td>${esc(job.source)}<br>${esc(job.user || '—')}</td><td><code>${esc(job.schedule.replace(/\s+/g, ' '))}</code><br>${esc(job.description)}<br><small title="${esc(job.next.map(fmtDate).join('\n'))}">Keyingi: ${esc(job.next.length ? fmtDate(job.next[0]) : '—')}</small></td><td><code class="cron-command">${esc(job.command)}</code>${job.comment ? `<br><small>${esc(job.comment)}</small>` : ''}</td><td>${job.enabled ? 'Yoqilgan' : 'O‘chirilgan'}</td><td>${actions}</td></tr>`;
      })
      .join('');
    const scripts = cronData.scripts.map(s => `<li>${esc(s.source)}/${esc(s.name)}</li>`).join('');
    content.innerHTML = `<p>Cron xizmati: ${esc(cronData.status)}</p><button class="primary" id="cron-add">Vazifa qo‘shish</button><div class="table-wrap"><table><thead><tr><th>Manba va foydalanuvchi</th><th>Jadval</th><th>Buyruq va izoh</th><th>Holat</th><th>Amallar</th></tr></thead><tbody>${jobs || '<tr><td colspan="5">Vazifalar topilmadi</td></tr>'}</tbody></table></div><details><summary>Davriy katalog skriptlari</summary><ul>${scripts || '<li>Skriptlar topilmadi</li>'}</ul></details>`;
    $('cron-add').onclick = () => cronForm();
    content.onclick = async event => {
      const button = event.target.closest('[data-cron]');
      if (!button) return;
      const job = cronData.jobs[Number(button.dataset.index)];
      const action = button.dataset.cron;
      if (action === 'edit') return cronForm(job);
      if (action === 'delete' && !(await confirmDialog('Vazifa olib tashlansinmi?', { danger: true }))) return;
      try {
        const result = await api('/api/cron', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, user: job.user, index: job.index, line: job.line })
        });
        if (action === 'run') {
          $('modal-title').textContent = 'Buyruq natijasi';
          $('modal-body').innerHTML =
            `<pre class="logs">${esc((result.output || 'Chiqish yo‘q') + '\nChiqish kodi: ' + result.code)}</pre>`;
          $('modal').showModal();
        } else await showCron();
      } catch (error) {
        notify(error.message, 'error');
      }
    };
  } catch (error) {
    content.textContent = error.message;
  }
}
function cronForm(job) {
  $('modal-title').textContent = job ? 'Cron vazifasini tahrirlash' : 'Cron vazifasi qo‘shish';
  $('modal-body').innerHTML =
    `<div class="settings-form"><label>Foydalanuvchi<select id="cron-user">${cronData.users.map(user => `<option value="${esc(user)}" ${user === (job?.user || 'root') ? 'selected' : ''}>${esc(user)}</option>`).join('')}</select></label><label>Rejim<select id="cron-mode"><option value="advanced">Kengaytirilgan</option><option value="minutes">Har N daqiqa</option><option value="daily">Har kuni</option><option value="weekly">Har hafta</option></select></label><label id="cron-schedule-label">Jadval (5 maydon yoki @daily)<input id="cron-schedule" class="modal-input" value="${esc(job?.schedule || '* * * * *')}"></label><label id="cron-number-label" hidden>Har necha daqiqa<input id="cron-number" class="modal-input" type="number" min="1" max="59" value="5"></label><label id="cron-time-label" hidden>Vaqt<input id="cron-time" class="modal-input" type="time" value="09:00"></label><label id="cron-day-label" hidden>Hafta kuni<select id="cron-day"><option value="1">Dushanba</option><option value="2">Seshanba</option><option value="3">Chorshanba</option><option value="4">Payshanba</option><option value="5">Juma</option><option value="6">Shanba</option><option value="0">Yakshanba</option></select></label><label>Buyruq<input id="cron-command" class="modal-input" value="${esc(job?.command || '')}"></label><label><input id="cron-enabled" type="checkbox" ${job?.enabled === false ? '' : 'checked'}> Yoqilgan</label><button type="button" class="primary" id="cron-save">Saqlash</button></div>`;
  $('cron-user').disabled = !!job;
  $('cron-mode').onchange = () => {
    const mode = $('cron-mode').value;
    $('cron-schedule-label').hidden = mode !== 'advanced';
    $('cron-number-label').hidden = mode !== 'minutes';
    $('cron-time-label').hidden = !['daily', 'weekly'].includes(mode);
    $('cron-day-label').hidden = mode !== 'weekly';
  };
  $('cron-save').onclick = async () => {
    const mode = $('cron-mode').value;
    const [hour, minute] = $('cron-time').value.split(':');
    if (['daily', 'weekly'].includes(mode) && (!hour || !minute)) {
      notify('Vaqtni kiriting', 'error');
      return;
    }
    let schedule = $('cron-schedule').value;
    if (mode === 'minutes') schedule = `*/${$('cron-number').value} * * * *`;
    if (mode === 'daily') schedule = `${Number(minute)} ${Number(hour)} * * *`;
    if (mode === 'weekly') schedule = `${Number(minute)} ${Number(hour)} * * ${$('cron-day').value}`;
    try {
      await api('/api/cron', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: job ? 'edit' : 'add',
          user: $('cron-user').value,
          index: job?.index,
          line: job?.line,
          schedule,
          command: $('cron-command').value,
          enabled: $('cron-enabled').checked
        })
      });
      $('modal').close();
      await showCron();
    } catch (error) {
      notify(error.message, 'error');
    }
  };
  if (!$('modal').open) $('modal').showModal();
}
