'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dir = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const file = path.join(dir, 'users.json');
const inviteFile = path.join(dir, 'invites.json');
const roles = ['admin', 'operator', 'viewer'];
let users;
let invites;
let usersVersion;
let invitesVersion;
function version(filePath) {
  try {
    const stat = fs.statSync(filePath, { bigint: true });
    return `${stat.ino}:${stat.mtimeNs}:${stat.size}`;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function write(filePath, value) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = filePath + '.' + crypto.randomBytes(8).toString('hex');
  fs.writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(temp, filePath);
  fs.chmodSync(filePath, 0o600);
}
function load() {
  if (users && usersVersion === version(file)) return users;
  try {
    users = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(users)) throw Error('users.json noto‘g‘ri');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    users = [];
    const old = path.join(dir, 'auth.json');
    try {
      const legacy = JSON.parse(fs.readFileSync(old, 'utf8'));
      users.push({
        id: crypto.randomUUID(),
        username: legacy.username,
        role: 'admin',
        passwordHash: legacy.passwordHash,
        totpSecret: legacy.totpSecret || null,
        disabled: false,
        created: legacy.updated || new Date().toISOString(),
        passwordChanged: legacy.updated || new Date().toISOString()
      });
      if (!fs.existsSync(old + '.migrated')) fs.copyFileSync(old, old + '.migrated', fs.constants.COPYFILE_EXCL);
      fs.chmodSync(old + '.migrated', 0o600);
      write(file, users);
    } catch (migrationError) {
      if (migrationError.code !== 'ENOENT') throw migrationError;
    }
  }
  usersVersion = version(file);
  return users;
}
function save() {
  write(file, users);
  usersVersion = version(file);
}
function find(id) {
  return load().find(user => user.id === id);
}
function byName(username) {
  return load().find(user => user.username === username);
}
function validate(username, role) {
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_.@-]{3,64}$/.test(username)) throw Error('Login noto‘g‘ri');
  if (!roles.includes(role)) throw Error('Rol noto‘g‘ri');
}
function add(username, role, passwordHash, totpSecret = null) {
  validate(username, role);
  if (byName(username)) throw Error('Login mavjud');
  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(),
    username,
    role,
    passwordHash,
    totpSecret,
    disabled: false,
    created: now,
    passwordChanged: now
  };
  load().push(user);
  save();
  return user;
}
function update(id, changes, actorId) {
  const user = find(id);
  if (!user) throw Object.assign(Error('Foydalanuvchi topilmadi'), { status: 404 });
  if (changes.role !== undefined && !roles.includes(changes.role)) throw Error('Rol noto‘g‘ri');
  if (changes.disabled !== undefined && typeof changes.disabled !== 'boolean') throw Error('Holat noto‘g‘ri');
  if (changes.remove && actorId === id)
    throw Object.assign(Error('O‘z hisobingizni o‘chira olmaysiz'), { status: 409 });
  if (
    user.role === 'admin' &&
    !user.disabled &&
    (changes.remove || changes.disabled === true || (changes.role && changes.role !== 'admin')) &&
    load().filter(u => u.role === 'admin' && !u.disabled).length === 1
  )
    throw Object.assign(Error('Oxirgi faol admin himoyalangan'), { status: 409 });
  if (changes.remove) {
    require('./tokens').removeUser(id);
    users.splice(users.indexOf(user), 1);
  } else Object.assign(user, changes);
  save();
  return user;
}
function loadInvites() {
  if (invites && invitesVersion === version(inviteFile)) return invites;
  try {
    invites = JSON.parse(fs.readFileSync(inviteFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    invites = {};
  }
  invitesVersion = version(inviteFile);
  return invites;
}
function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
function invitation(id) {
  if (!find(id)) throw Error('Foydalanuvchi topilmadi');
  const all = loadInvites();
  for (const [key, value] of Object.entries(all)) if (value.userId === id) delete all[key];
  const token = crypto.randomBytes(32).toString('base64url');
  all[tokenHash(token)] = { userId: id, expires: Date.now() + 86400000 };
  write(inviteFile, all);
  invitesVersion = version(inviteFile);
  return token;
}
function invite(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const entry = loadInvites()[tokenHash(token)];
  if (!entry || entry.expires <= Date.now()) return null;
  const user = find(entry.userId);
  return user && !user.disabled ? { entry, user } : null;
}
function startInvite(token, secret) {
  const item = invite(token);
  if (!item) return null;
  item.entry.secret = secret;
  write(inviteFile, invites);
  invitesVersion = version(inviteFile);
  return item;
}
function consume(token) {
  delete loadInvites()[tokenHash(token)];
  write(inviteFile, invites);
  invitesVersion = version(inviteFile);
}
function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    disabled: user.disabled,
    created: user.created,
    passwordChanged: user.passwordChanged,
    totp: !!user.totpSecret
  };
}
module.exports = { load, save, find, byName, add, update, invitation, invite, startInvite, consume, publicUser, file };
