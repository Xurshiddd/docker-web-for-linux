'use strict';

function initTokens(container, all) {
  container.innerHTML = `<h3>${all ? 'Barcha tokenlar' : 'API tokenlar'}</h3>
    ${
      all
        ? ''
        : `<form class="settings-form token-form">
      <label>Token nomi<input name="name" maxlength="64" required></label>
      <label>Muddati<select name="days"><option value="30">30 kun</option><option value="90" selected>90 kun</option><option value="365">365 kun</option><option value="">Cheksiz</option></select></label>
      <label>Huquq<select name="scope"><option value="read">Faqat o‘qish</option><option value="role">Rol bilan</option></select></label>
      <button type="submit" class="primary">Token yaratish</button>
    </form><div class="token-secret" hidden><p>Bu token boshqa ko‘rsatilmaydi</p><label>Token<input readonly></label><button type="button" class="outline token-copy">Nusxalash</button></div>`
    }
    <div class="token-list"><div class="skeleton skeleton-row"></div></div>`;
  const list = container.querySelector('.token-list');
  const load = async () => {
    try {
      const result = await api(all ? '/api/tokens?all=1' : '/api/tokens');
      list.innerHTML =
        result.items
          .map(item => {
            const status = item.revokedAt
              ? 'Bekor qilingan'
              : item.expiresAt && Date.parse(item.expiresAt) <= Date.now()
                ? 'Muddati o‘tgan'
                : 'Faol';
            const meta = [
              all ? esc(item.username || '—') : '',
              esc(item.scope === 'read' ? 'Faqat o‘qish' : 'Rol bilan'),
              'Muddati: ' + esc(item.expiresAt ? fmtDate(item.expiresAt) : 'Cheksiz'),
              'Oxirgi: ' + esc(fmtDate(item.lastUsedAt)) + (item.lastUsedIp ? ' (' + esc(item.lastUsedIp) + ')' : '')
            ]
              .filter(Boolean)
              .join(' · ');
            return `<div class="session-row token-row" data-token-id="${esc(item.id)}">
          <div><strong>${esc(item.name)}</strong> <small class="tag${status === 'Faol' ? '' : ' problem'}">${esc(status)}</small><br><small title="Yaratilgan: ${esc(fmtDate(item.createdAt))}">${meta}</small></div>
          ${item.revokedAt ? '' : '<button type="button" class="action danger token-revoke">Bekor qilish</button>'}
        </div>`;
          })
          .join('') || 'Tokenlar yo‘q';
    } catch (error) {
      list.textContent = error.message;
    }
  };
  list.addEventListener('click', async event => {
    const button = event.target.closest('.token-revoke');
    if (!button) return;
    if (!(await confirmDialog('Token bekor qilinsinmi?', { danger: true }))) return;
    button.disabled = true;
    try {
      const id = button.closest('[data-token-id]').dataset.tokenId;
      await api('/api/tokens/' + encodeURIComponent(id), { method: 'DELETE' });
      notify('Token bekor qilindi', 'success');
      await load();
    } catch (error) {
      notify(error.message, 'error');
      button.disabled = false;
    }
  });
  if (!all) {
    const form = container.querySelector('.token-form');
    const secret = container.querySelector('.token-secret');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      const days = form.elements.days.value;
      button.disabled = true;
      try {
        const result = await api(
          '/api/tokens',
          accountJson({
            name: form.elements.name.value.trim(),
            days: days ? Number(days) : null,
            scope: form.elements.scope.value
          })
        );
        secret.querySelector('input').value = result.token;
        secret.hidden = false;
        form.reset();
        await load();
      } catch (error) {
        notify(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
    container.querySelector('.token-copy').addEventListener('click', async () => {
      const input = secret.querySelector('input');
      try {
        await navigator.clipboard.writeText(input.value);
        notify('Nusxalandi', 'success');
      } catch {
        input.focus();
        input.select();
        notify('Matnni qo‘lda nusxalang');
      }
    });
  }
  load();
}
