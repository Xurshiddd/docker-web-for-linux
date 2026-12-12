'use strict';

const accountJson = body => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});

function accountDialog(title, html) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
}

async function copyAccountValue(id) {
  const input = $(id);
  try {
    await navigator.clipboard.writeText(input.value);
    notify('Nusxalandi', 'success');
  } catch {
    input.focus();
    input.select();
    notify('Matnni qo‘lda nusxalang');
  }
}

function showInviteLink(link) {
  accountDialog(
    'Taklif havolasi',
    `<div class="settings-form"><p>Havola bir marta ishlatiladi va 24 soat amal qiladi. Uni ishonchli kanal orqali yuboring.</p><label>Taklif havolasi<input id="account-invite-link" readonly value="${esc(link)}"></label><button type="button" class="primary" id="account-copy">Nusxalash</button><button type="button" class="outline" id="account-return">Foydalanuvchilarga qaytish</button></div>`
  );
  $('account-copy').addEventListener('click', () => copyAccountValue('account-invite-link'));
  $('account-return').addEventListener('click', showUsers);
}

async function showUsers() {
  accountDialog('Foydalanuvchilar', '<div class="skeleton skeleton-row"></div>');
  try {
    const result = await api('/api/users');
    const rows = result.users
      .map(
        user =>
          `<div class="session-row" data-user-id="${esc(user.id)}"><strong>${esc(user.username)}</strong> · ${user.disabled ? 'Bloklangan' : 'Faol'} · ${user.totp ? '2FA yoqilgan' : '2FA sozlanmagan'}<label>Rol <select class="filter" data-user-role><option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option><option value="operator" ${user.role === 'operator' ? 'selected' : ''}>Operator</option><option value="viewer" ${user.role === 'viewer' ? 'selected' : ''}>Viewer</option></select></label><div class="account-actions"><button type="button" class="action" data-user-action="role">Rolni saqlash</button><button type="button" class="action" data-user-action="${user.disabled ? 'enable' : 'disable'}">${user.disabled ? 'Blokdan chiqarish' : 'Bloklash'}</button><button type="button" class="action" data-user-action="invite">Taklif havolasi</button><button type="button" class="action" data-user-action="reset-2fa">2FA ni tiklash</button><button type="button" class="action" data-user-action="revoke-sessions">Sessiyalarni tugatish</button><button type="button" class="action danger" data-user-action="delete">O‘chirish</button></div></div>`
      )
      .join('');
    $('modal-body').innerHTML =
      `<div class="settings-form"><form id="account-add"><label>Login<input name="username" required minlength="3" maxlength="64" pattern="[a-zA-Z0-9_.@-]{3,64}"></label><label>Rol<select name="role"><option value="viewer">Viewer</option><option value="operator">Operator</option><option value="admin">Admin</option></select></label><button class="primary" type="submit">Qo‘shish va taklif yaratish</button></form><h3>Hisoblar</h3><div id="account-users">${rows || 'Hisoblar yo‘q'}</div><div id="admin-tokens"></div></div>`;
    initTokens($('admin-tokens'), true);
    $('account-add').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        const result = await api('/api/users', accountJson(Object.fromEntries(new FormData(form))));
        showInviteLink(result.invite);
      } catch (error) {
        notify(error.message, 'error');
        button.disabled = false;
      }
    });
    $('account-users').addEventListener('click', async event => {
      const button = event.target.closest('[data-user-action]');
      if (!button) return;
      const row = button.closest('[data-user-id]');
      const action = button.dataset.userAction;
      if (
        action !== 'invite' &&
        !(await confirmDialog('Hisob uchun amal bajarilsinmi?', {
          danger: ['delete', 'disable', 'reset-2fa'].includes(action)
        }))
      )
        return;
      button.disabled = true;
      try {
        const url = '/api/users/' + encodeURIComponent(row.dataset.userId);
        let result;
        if (action === 'role')
          result = await api(url, {
            ...accountJson({ role: row.querySelector('[data-user-role]').value }),
            method: 'PATCH'
          });
        else if (action === 'enable' || action === 'disable')
          result = await api(url, { ...accountJson({ disabled: action === 'disable' }), method: 'PATCH' });
        else if (action === 'delete') result = await api(url, { method: 'DELETE' });
        else result = await api(url + '/' + action, { method: 'POST' });
        if (result.invite) showInviteLink(result.invite);
        else {
          notify('Amal bajarildi', 'success');
          await showUsers();
        }
      } catch (error) {
        notify(error.message, 'error');
        button.disabled = false;
      }
    });
  } catch (error) {
    $('modal-body').textContent = error.message;
  }
}

async function showProfile() {
  const user = await currentUserPromise;
  accountDialog(
    'Profil',
    `<div class="settings-form"><p><strong>${esc(user.username)}</strong> · ${esc(user.role)}</p><form id="profile-password"><label>Joriy parol<input type="password" name="old" autocomplete="current-password" required></label><label>Yangi parol (kamida 12 belgi)<input type="password" name="new" minlength="12" maxlength="1024" autocomplete="new-password" required></label><label>2FA kodi<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><button type="submit" class="primary">Parolni o‘zgartirish</button></form><h3>Sessiyalar</h3><div id="session-list"></div><button type="button" class="outline" id="profile-revoke">Boshqa sessiyalarni yopish</button><div id="profile-tokens"></div></div>`
  );
  loadSessions();
  initTokens($('profile-tokens'), false);
  $('profile-password').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const response = await fetch('/api/auth/password', accountJson(Object.fromEntries(new FormData(form))));
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Parolni o‘zgartirib bo‘lmadi');
      form.reset();
      notify('Parol o‘zgartirildi, boshqa sessiyalar yopildi', 'success');
      loadSessions();
    } catch (error) {
      notify(error.message, 'error');
    }
  });
  $('profile-revoke').addEventListener('click', async () => {
    if (!(await confirmDialog('Boshqa sessiyalar yopilsinmi?', { danger: true }))) return;
    try {
      await api('/api/auth/sessions/revoke-others', { method: 'POST' });
      loadSessions();
    } catch (error) {
      notify(error.message, 'error');
    }
  });
}

async function showAudit() {
  accountDialog(
    'Audit jurnali',
    '<div class="settings-form"><form id="audit-filter"><label>Foydalanuvchi<input name="username" maxlength="64" placeholder="Barcha foydalanuvchilar"></label><button type="submit" class="outline">Filtrlash</button></form><div id="audit-results" class="notification-list"></div></div>'
  );
  const load = async username => {
    try {
      const result = await api('/api/audit?username=' + encodeURIComponent(username));
      $('audit-results').innerHTML =
        result.entries
          .map(
            entry =>
              `<div class="notification-item"><div><strong>${esc(entry.action)}</strong><small>${esc(fmtDate(entry.time))} · ${esc(entry.actor || entry.username || '—')} · ${esc(entry.ip)}</small><small>${esc(JSON.stringify(Object.fromEntries(Object.entries(entry).filter(([key]) => !['action', 'time', 'ip', 'username', 'actor'].includes(key)))))}</small></div></div>`
          )
          .join('') || 'Hodisalar yo‘q';
    } catch (error) {
      notify(error.message, 'error');
    }
  };
  $('audit-filter').addEventListener('submit', event => {
    event.preventDefault();
    load(event.currentTarget.elements.username.value.trim());
  });
  load('');
}

$('modal-close').addEventListener('click', () => $('modal').close());
$('profile-open').addEventListener('click', () => showProfile().catch(error => notify(error.message, 'error')));
$('users-open').addEventListener('click', showUsers);
$('audit-open').onclick = showAudit;
currentUserPromise
  .then(user => {
    document.body.dataset.role = user.role;
    $('users-open').hidden = user.role !== 'admin';
    document.querySelector('.avatar-letter').textContent = user.username.slice(0, 1).toUpperCase();
  })
  .catch(() => {
    location.href = '/login';
  });
