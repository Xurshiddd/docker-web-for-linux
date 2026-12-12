'use strict';
const form = document.getElementById('login'),
  totpForm = document.getElementById('totp-form');
const error = document.getElementById('error'),
  credentials = document.getElementById('credentials'),
  verification = document.getElementById('verification');
const digits = [...document.querySelectorAll('#digits input')],
  row = document.getElementById('digits');
const loginButton = form.querySelector('button[type=submit]'),
  confirmButton = totpForm.querySelector('button[type=submit]');
let ticket = '',
  timer = null,
  deadline = 0,
  submitting = false,
  configured = true;
function message(text) {
  error.textContent = text || '';
}
function clearDigits() {
  digits.forEach(input => {
    input.value = '';
  });
}
function back(text = '') {
  clearInterval(timer);
  timer = null;
  ticket = '';
  verification.hidden = true;
  credentials.hidden = false;
  clearDigits();
  message(text);
  form.elements.username.focus();
}
function tick() {
  const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  document.getElementById('timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  if (!seconds) back('Vaqt tugadi, qaytadan kiring');
}
function start(data) {
  ticket = data.ticket;
  deadline = Date.now() + data.expiresIn * 1000;
  document.getElementById('account-name').textContent = form.elements.username.value;
  credentials.hidden = true;
  verification.hidden = false;
  clearDigits();
  message('');
  tick();
  timer = setInterval(tick, 1000);
  digits[0].focus();
}
async function post(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { response, data: await response.json() };
}
let activeInvite = '';
const inviteToken = new URLSearchParams(location.search).get('invite');
if (inviteToken) {
  history.replaceState(null, '', '/login');
  openInvite(inviteToken);
}
if (!inviteToken)
  fetch('/api/auth/status')
    .then(r => r.json())
    .then(s => {
      if (s.loggedIn) return location.replace('/');
      configured = s.configured;
      document.getElementById('setup').hidden = configured;
      form.querySelectorAll('input, button').forEach(el => {
        el.disabled = !configured;
      });
    })
    .catch(() => message('Panel holatini olib bo‘lmadi'));
document.getElementById('toggle-password').addEventListener('click', function () {
  const input = form.elements.password,
    show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  this.setAttribute('aria-label', show ? 'Parolni yashirish' : 'Parolni ko‘rsatish');
});
document.getElementById('back').addEventListener('click', () => back());
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (submitting || !configured) return;
  submitting = true;
  loginButton.disabled = true;
  loginButton.querySelector('.spinner').hidden = false;
  message('');
  try {
    const { response, data } = await post('/api/auth/login', {
      username: form.elements.username.value,
      password: form.elements.password.value
    });
    if (!response.ok) message(data.error || 'Kirishda xato');
    else if (data.step === 'totp') start(data);
    else if (data.step === 'setup') openInvite(data.invite);
    else if (data.ok) location.replace('/');
  } catch {
    message('Kirishda xato');
  } finally {
    submitting = false;
    loginButton.disabled = !configured;
    loginButton.querySelector('.spinner').hidden = true;
  }
});
async function submitCode() {
  if (submitting || !ticket || digits.some(input => !input.value)) return;
  submitting = true;
  const currentTicket = ticket;
  digits.forEach(input => {
    input.disabled = true;
  });
  confirmButton.disabled = true;
  message('');
  try {
    const { response, data } = await post('/api/auth/totp', {
      ticket: currentTicket,
      code: digits.map(input => input.value).join('')
    });
    if (ticket !== currentTicket) return;
    if (response.ok && data.ok) location.replace('/');
    else if (data.restart) back(data.error);
    else {
      message(
        (data.error || 'Tasdiqlashda xato') +
          (Number.isInteger(data.attemptsLeft) ? ` · Qolgan urinishlar: ${data.attemptsLeft}` : '')
      );
      clearDigits();
      row.classList.remove('shake');
      void row.offsetWidth;
      row.classList.add('shake');
    }
  } catch {
    if (ticket === currentTicket) message('Tasdiqlashda xato');
  } finally {
    submitting = false;
    digits.forEach(input => {
      input.disabled = false;
    });
    confirmButton.disabled = false;
    if (ticket === currentTicket && !verification.hidden) digits[0].focus();
  }
}
totpForm.addEventListener('submit', e => {
  e.preventDefault();
  submitCode();
});
digits.forEach((input, index) => {
  input.addEventListener('beforeinput', e => {
    const value = (e.data || '').replace(/[^0-9]/g, '');
    if (value.length === 6) {
      e.preventDefault();
      digits.forEach((box, i) => {
        box.value = value[i];
      });
      submitCode();
    }
  });
  input.addEventListener('input', () => {
    const value = input.value.replace(/[^0-9]/g, '');
    if (value.length === 6) {
      digits.forEach((box, i) => {
        box.value = value[i];
      });
    } else {
      input.value = value.slice(-1);
      if (input.value && index < 5) digits[index + 1].focus();
    }
    if (digits.every(box => box.value)) submitCode();
  });
  input.addEventListener('paste', e => {
    const value = e.clipboardData.getData('text').replace(/[^0-9]/g, '');
    if (value.length === 6) {
      e.preventDefault();
      digits.forEach((box, i) => {
        box.value = value[i];
      });
      submitCode();
    }
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Backspace' && !input.value && index > 0) {
      e.preventDefault();
      digits[index - 1].value = '';
      digits[index - 1].focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      digits[index - 1].focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      digits[index + 1].focus();
    }
  });
});

async function openInvite(token) {
  credentials.hidden = true;
  verification.hidden = true;
  const section = document.getElementById('invite-setup');
  section.hidden = false;
  activeInvite = token;
  message('');
  try {
    const info = await post('/api/auth/invite/info', { token });
    if (!info.response.ok) throw Error(info.data.error);
    const setup = await post('/api/auth/invite/start', { token });
    if (!setup.response.ok) throw Error(setup.data.error);
    document.getElementById('invite-user').textContent = info.data.username;
    document.getElementById('invite-secret').value = setup.data.totpSecret;
    document.getElementById('invite-uri').value = setup.data.uri;
    document.getElementById('invite-password').focus();
  } catch (error) {
    activeInvite = '';
    section.hidden = true;
    credentials.hidden = false;
    message(error.message || 'Taklifni ochib bo‘lmadi');
  }
}
document.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    const input = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(input.value);
      message('Nusxalandi');
    } catch {
      input.focus();
      input.select();
      message('Matnni belgilab, qo‘lda nusxalang');
    }
  });
});
document.getElementById('invite-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!activeInvite || submitting) return;
  submitting = true;
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  message('');
  try {
    const result = await post('/api/auth/invite/accept', {
      token: activeInvite,
      password: document.getElementById('invite-password').value,
      totpSecret: document.getElementById('invite-secret').value,
      totpCode: document.getElementById('invite-code').value
    });
    if (!result.response.ok) throw Error(result.data.error);
    location.replace('/');
  } catch (error) {
    message(error.message || 'Hisobni faollashtirib bo‘lmadi');
  } finally {
    submitting = false;
    button.disabled = false;
  }
});
