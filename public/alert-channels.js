'use strict';
function channelFields(settings) {
  const email = settings.email;
  const webhook = settings.webhook;
  const status = channel =>
    `<p>Oxirgi yuborish: ${esc(channel.lastSent || '—')}${channel.lastError ? ` · Xato: ${esc(channel.lastError)}` : ''}</p>`;
  return `<h2>Email</h2><div class="settings-form">
    <label class="switch"><input id="email-enabled" type="checkbox" ${email.enabled ? 'checked' : ''}><span class="switch-track"></span><span>Yoqilgan</span></label>
    <label>SMTP server<input id="email-host" class="modal-input" value="${esc(email.host)}"></label>
    <label>Port<input id="email-port" type="number" min="1" max="65535" value="${esc(email.port)}"></label>
    <label>Ulanish<select id="email-security"><option value="starttls" ${email.security === 'starttls' ? 'selected' : ''}>STARTTLS</option><option value="ssl" ${email.security === 'ssl' ? 'selected' : ''}>SSL/TLS</option></select></label>
    <label>Autentifikatsiya<select id="email-auth"><option value="plain" ${email.auth === 'plain' ? 'selected' : ''}>PLAIN</option><option value="login" ${email.auth === 'login' ? 'selected' : ''}>LOGIN</option></select></label>
    <label>Login<input id="email-username" class="modal-input" value="${esc(email.username)}"></label>
    <label>Parol<input id="email-password" type="password" class="modal-input" placeholder="${email.passwordSet ? 'Saqlangan' : ''}"></label>
    <label>Yuboruvchi<input id="email-from" class="modal-input" value="${esc(email.from)}"></label>
    <label>Qabul qiluvchilar (vergul bilan)<input id="email-recipients" class="modal-input" value="${esc(email.recipients.join(', '))}"></label>
    <label class="switch"><input id="email-verify" type="checkbox" ${email.rejectUnauthorized ? 'checked' : ''}><span class="switch-track"></span><span>Sertifikatni tekshirish</span></label>
    <small>Diqqat: sertifikat tekshiruvini o‘chirish ulanish xavfsizligini kamaytiradi.</small>
    <button class="outline" data-channel-test="email">Sinov xabarini yuborish</button>${status(email)}</div>
    <h2>Webhook</h2><div class="settings-form">
    <label class="switch"><input id="webhook-enabled" type="checkbox" ${webhook.enabled ? 'checked' : ''}><span class="switch-track"></span><span>Yoqilgan</span></label>
    <label>URL<input id="webhook-url" class="modal-input" value="${esc(webhook.url)}"></label>
    <label>Format<select id="webhook-format">${['json', 'slack', 'discord'].map(x => `<option value="${x}" ${webhook.format === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label>Maxfiy kalit<input id="webhook-secret" type="password" class="modal-input" placeholder="${webhook.secretSet ? 'Saqlangan' : ''}"></label>
    <small>HTTPS talab qilinadi; HTTP faqat lokal manzillar uchun. Sinovdan oldin sozlamalarni saqlang.</small>
    <button class="outline" data-channel-test="webhook">Sinov xabarini yuborish</button>${status(webhook)}</div>`;
}
function channelValues() {
  return {
    email: {
      enabled: $('email-enabled').checked,
      host: $('email-host').value.trim(),
      port: Number($('email-port').value),
      security: $('email-security').value,
      auth: $('email-auth').value,
      username: $('email-username').value,
      password: $('email-password').value,
      from: $('email-from').value.trim(),
      recipients: $('email-recipients')
        .value.split(',')
        .map(x => x.trim())
        .filter(Boolean),
      rejectUnauthorized: $('email-verify').checked
    },
    webhook: {
      enabled: $('webhook-enabled').checked,
      url: $('webhook-url').value.trim(),
      format: $('webhook-format').value,
      secret: $('webhook-secret').value
    }
  };
}
function ruleChannels(key, value) {
  return `<div>Kanallar: ${['telegram', 'email', 'webhook'].map(name => `<label><input type="checkbox" data-rule-channel="${key}" value="${name}" ${!value.channels || value.channels.includes(name) ? 'checked' : ''}> ${name}</label>`).join(' ')}</div>`;
}
