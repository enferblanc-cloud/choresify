import { DurableObject } from 'cloudflare:workers';
import { KEYS, ROLES } from './access.js';
import { KEEP, TABLE, addDays, dayOf, report } from './usage.js';

const HOUR = 3600e3, DAY = 24 * HOUR;
const SESSION = 180 * DAY, GUEST = HOUR; // 還沒加入家庭的登入只留一小時
const INVITE = 7 * DAY, DEVICE = DAY;

const random = n => crypto.getRandomValues(new Uint8Array(n));
const newToken = () => [...random(32)].map(x => x.toString(16).padStart(2, '0')).join('');
const newCode = () => [...random(20)].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x & 31]).join('');
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');

// 比對用的 Email：Gmail 不分有沒有「.」，也忽略「+」後面的字
const mailKey = e => {
  const [name, host] = e.toLowerCase().split('@');
  return host === 'gmail.com' || host === 'googlemail.com' ? name.split('+')[0].replace(/\./g, '') + '@gmail.com' : `${name}@${host}`;
};

/* ---------- 帳號、家庭與成員關係。家務內容不在這裡，在各家自己的 House ---------- */
export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // seats：哪個帳號屬於哪個家庭；一個帳號只屬於一個家庭
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (uid TEXT PRIMARY KEY, email TEXT, mail TEXT, name TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS houses (id TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS seats (house TEXT NOT NULL, k TEXT NOT NULL, role TEXT NOT NULL, uid TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, PRIMARY KEY (house, k));
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, uid TEXT NOT NULL, label TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL, exp INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_uid ON sessions (uid);
      CREATE TABLE IF NOT EXISTS invites (house TEXT NOT NULL, k TEXT NOT NULL, role TEXT NOT NULL, email TEXT, mail TEXT, code TEXT, exp INTEGER NOT NULL, PRIMARY KEY (house, k));
      CREATE INDEX IF NOT EXISTS invites_mail ON invites (mail);
      ${TABLE}`);
  }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || null; }

  // 每小時清掉過期的登入和邀請，以及登入後沒有加入任何家庭的帳號
  async sweepLater() { if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + HOUR); }
  async alarm() {
    const now = Date.now();
    this.sql.exec('DELETE FROM sessions WHERE exp < ?', now);
    this.sql.exec('DELETE FROM invites WHERE exp < ?', now);
    this.sql.exec('DELETE FROM users WHERE uid NOT IN (SELECT uid FROM seats) AND uid NOT IN (SELECT uid FROM sessions)');
    this.sql.exec('DELETE FROM usage WHERE day < ?', addDays(this.today(), -KEEP));
    if (this.one('SELECT 1 x FROM sessions UNION ALL SELECT 1 FROM invites LIMIT 1')) await this.sweepLater();
  }

  /* ---------- 使用次數（規則在 usage.js） ---------- */
  today() { return dayOf(Date.now(), this.env.STATS_TZ); }
  bump(what, house = '', k = '') {
    this.sql.exec('INSERT INTO usage VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', this.today(), house, k, what);
  }
  failed() { // 沒登入的人也能觸發，所以一天最多記 1000 次
    if (!((this.one("SELECT n FROM usage WHERE day = ? AND house = '' AND k = '' AND what = 'fail'", this.today())?.n || 0) >= 1000)) this.bump('fail');
  }
  record(house, rows) { // 各家送來的是當天累計，重送也不會重複計算
    for (const r of rows) this.sql.exec('INSERT INTO usage VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET n = excluded.n', r.day, house, r.k, r.what, r.n);
  }
  usage(days, skip) { return report(this.sql, this.today(), days, skip, Date.now(), this.env.STATS_TZ); }

  /* ---------- 登入狀態 ---------- */
  async signIn({ sub, email, name }, label) {
    const uid = 'g:' + sub;
    if (!this.me(uid)) this.bump('signup');
    this.bump('login');
    this.sql.exec('INSERT INTO users VALUES (?, ?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET email = excluded.email, mail = excluded.mail', uid, email, mailKey(email), name, Date.now());
    return this.newSession(uid, label);
  }
  async newSession(uid, label) { // 資料庫只存雜湊，拿到資料庫也無法冒用登入
    const token = newToken(), now = Date.now(), seated = this.one('SELECT 1 x FROM seats WHERE uid = ?', uid);
    this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?)', await sha(token), uid, label, now, now, now + (seated ? SESSION : GUEST));
    await this.sweepLater();
    return token;
  }
  async who(token) {
    const id = await sha(token), now = Date.now();
    const s = this.one('SELECT s.id, s.uid, s.seen, t.house, t.k, t.role FROM sessions s LEFT JOIN seats t ON t.uid = s.uid WHERE s.id = ? AND s.exp > ?', id, now);
    if (!s) return null;
    if (now - s.seen > DAY) this.sql.exec('UPDATE sessions SET seen = ? WHERE id = ?', now, id);
    return { uid: s.uid, sid: id.slice(0, 16), house: s.house, k: s.k, role: s.role };
  }
  sessions(uid) { return this.sql.exec('SELECT substr(id, 1, 16) sid, label, at, seen FROM sessions WHERE uid = ? AND exp > ? ORDER BY seen DESC', uid, Date.now()).toArray(); }
  signOut(uid, sid) { this.sql.exec('DELETE FROM sessions WHERE uid = ? AND substr(id, 1, 16) = ?', uid, sid); }

  /* ---------- 建立與加入家庭 ---------- */
  me(uid) { return this.one('SELECT email, name FROM users WHERE uid = ?', uid); }
  invitesFor(uid) { // 只看得到寄給自己 Email 的邀請
    return this.sql.exec('SELECT i.house, i.k, i.role, h.name houseName FROM invites i JOIN users u ON u.mail = i.mail JOIN houses h ON h.id = i.house WHERE u.uid = ? AND i.exp > ?', uid, Date.now()).toArray();
  }
  seat(house, k, role, uid) {
    this.dropSeat(house, k);
    const now = Date.now();
    this.sql.exec('INSERT INTO seats VALUES (?, ?, ?, ?, ?)', house, k, role, uid, now);
    this.sql.exec('DELETE FROM invites WHERE house = ? AND k = ?', house, k);
    this.sql.exec('UPDATE sessions SET exp = ? WHERE uid = ?', now + SESSION, uid);
  }
  create(uid, houseName, name) {
    if (this.one('SELECT 1 x FROM seats WHERE uid = ?', uid)) return { error: '這個帳號已經屬於一個家庭。' };
    const house = crypto.randomUUID();
    this.sql.exec('INSERT INTO houses VALUES (?, ?, ?)', house, houseName, Date.now());
    this.sql.exec('UPDATE users SET name = ? WHERE uid = ?', name, uid);
    this.seat(house, 'a', 'admin', uid);
    this.bump('new', house, 'a');
    return { house };
  }
  accept(uid, house, name) {
    if (this.one('SELECT 1 x FROM seats WHERE uid = ?', uid)) return { error: '這個帳號已經屬於一個家庭。' };
    const v = this.invitesFor(uid).find(i => i.house === house);
    if (!v) return { error: '邀請已經失效，請對方再邀請一次。' };
    this.sql.exec('UPDATE users SET name = ? WHERE uid = ?', name, uid);
    this.seat(house, v.k, v.role, uid);
    this.bump('join', house, v.k);
    return { house, k: v.k };
  }
  async peekDevice(code) { return this.one('SELECT i.house, i.k, h.name houseName FROM invites i JOIN houses h ON h.id = i.house WHERE i.code = ? AND i.exp > ?', await sha(code), Date.now()); }
  async acceptDevice(code, name) { // 沒有 Google 帳號的孩子：連結只能用一次
    const v = await this.peekDevice(code);
    if (!v) return { error: '連結已經失效，請家長再產生一次。' };
    const uid = 'device:' + newToken();
    this.sql.exec('INSERT INTO users VALUES (?, NULL, NULL, ?, ?)', uid, name, Date.now());
    this.seat(v.house, v.k, 'child', uid);
    this.bump('device', v.house, v.k);
    return { house: v.house, k: v.k, uid };
  }

  /* ---------- 邀請 ---------- */
  async invite(house, k, role, email) { // 同一人只有最新的邀請有效
    const mail = email && mailKey(email), code = email ? null : newCode();
    this.sql.exec('INSERT OR REPLACE INTO invites VALUES (?, ?, ?, ?, ?, ?, ?)', house, k, role, email, mail, code && await sha(code), Date.now() + (email ? INVITE : DEVICE));
    this.bump('invite', house, k);
    await this.sweepLater();
    return { code };
  }
  known(house, email, k) { // 這個 Email 是不是已經加入，或已經邀請成另一位成員
    const m = mailKey(email);
    return !!this.one('SELECT 1 x FROM seats t JOIN users u ON u.uid = t.uid WHERE t.house = ? AND u.mail = ? AND t.k <> ? UNION ALL SELECT 1 FROM invites WHERE house = ? AND mail = ? AND k <> ? AND exp > ?', house, m, k, house, m, k, Date.now());
  }
  cancelInvite(house, k) { this.sql.exec('DELETE FROM invites WHERE house = ? AND k = ?', house, k); }

  /* ---------- 家庭成員 ---------- */
  family(house) {
    return {
      name: this.one('SELECT name FROM houses WHERE id = ?', house)?.name || '',
      seats: this.sql.exec("SELECT t.k, t.role, t.uid LIKE 'device:%' device, u.email FROM seats t LEFT JOIN users u ON u.uid = t.uid WHERE t.house = ?", house).toArray(),
      invites: this.sql.exec('SELECT k, role, email, email IS NULL device, exp FROM invites WHERE house = ? AND exp > ?', house, Date.now()).toArray(),
    };
  }
  rename(house, name) { this.sql.exec('UPDATE houses SET name = ? WHERE id = ?', name, house); }
  lastAdmin(house, k) {
    return this.one("SELECT k FROM seats WHERE house = ? AND k = ? AND role = 'admin'", house, k) && this.one("SELECT COUNT(*) n FROM seats WHERE house = ? AND role = 'admin'", house).n === 1;
  }
  setRole(house, k, role) {
    const seat = this.one('SELECT uid FROM seats WHERE house = ? AND k = ?', house, k);
    if (!KEYS.includes(k) || !ROLES.includes(role) || !seat) return { error: '找不到這位成員。' };
    if (role !== 'child' && seat.uid.startsWith('device:')) return { error: '沒有 Google 帳號的成員只能是孩子。' };
    if (role !== 'admin' && this.lastAdmin(house, k)) return { error: '至少要有一位管理員。' };
    this.sql.exec('UPDATE seats SET role = ? WHERE house = ? AND k = ?', role, house, k);
    return { ok: true };
  }
  dropSeat(house, k) { // 帳號資料一起刪除
    const uid = this.one('SELECT uid FROM seats WHERE house = ? AND k = ?', house, k)?.uid;
    if (!uid) return;
    for (const t of ['sessions', 'seats', 'users']) this.sql.exec(`DELETE FROM ${t} WHERE uid = ?`, uid);
  }
  remove(house, k) {
    if (this.lastAdmin(house, k)) return { error: '至少要有一位管理員。請先把別人設成管理員，或刪除整個家庭。' };
    this.cancelInvite(house, k);
    this.dropSeat(house, k);
    return { ok: true };
  }
  removeHouse(house) {
    this.bump('closed', house);
    for (const { k } of this.sql.exec('SELECT k FROM seats WHERE house = ?', house).toArray()) this.dropSeat(house, k);
    this.sql.exec('DELETE FROM invites WHERE house = ?', house);
    this.sql.exec('DELETE FROM houses WHERE id = ?', house);
  }
}
