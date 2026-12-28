import { DurableObject } from 'cloudflare:workers';
import { KEYS, ROLES } from './access.js';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const SESSION = 180 * DAY, GUEST = HOUR; // 還沒加入家庭的登入只留一小時
const INVITE = DAY, OPEN_CODE = 7 * DAY;
const MAX_TRIES = 10, TRY_WINDOW = 15 * MIN;

const random = n => crypto.getRandomValues(new Uint8Array(n));
export const newToken = () => [...random(32)].map(x => x.toString(16).padStart(2, '0')).join('');
const newCode = () => [...random(20)].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x & 31]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
export const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');

/* ---------- 帳號對照表：只知道「哪個亂數編號屬於哪個家庭」，沒有姓名、Email 或 Google 編號 ---------- */
export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS seats (house TEXT NOT NULL, k TEXT NOT NULL, role TEXT NOT NULL, uid TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, PRIMARY KEY (house, k));
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, uid TEXT NOT NULL, label TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL, exp INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_uid ON sessions (uid);
      CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, house TEXT, k TEXT, role TEXT NOT NULL, device INTEGER NOT NULL, exp INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries (id TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL);`);
  }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || null; }

  // 過期的登入、邀請和嘗試次數，每小時清一次
  async sweepLater() { if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + HOUR); }
  async alarm() {
    const now = Date.now();
    this.sql.exec('DELETE FROM sessions WHERE exp < ?', now);
    this.sql.exec('DELETE FROM invites WHERE exp < ?', now);
    this.sql.exec('DELETE FROM tries WHERE since < ?', now - TRY_WINDOW);
    if (this.one('SELECT 1 x FROM sessions UNION ALL SELECT 1 FROM invites UNION ALL SELECT 1 FROM tries LIMIT 1')) await this.sweepLater();
  }

  async mayTry(id) {
    const now = Date.now();
    this.sql.exec('DELETE FROM tries WHERE id = ? AND since < ?', id, now - TRY_WINDOW);
    this.sql.exec('INSERT INTO tries VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET n = n + 1', id, now);
    await this.sweepLater();
    return this.one('SELECT n FROM tries WHERE id = ?', id).n <= MAX_TRIES;
  }
  clearTries(id) { this.sql.exec('DELETE FROM tries WHERE id = ?', id); }

  /* ---------- 登入狀態 ---------- */
  async signIn(uid, label) { // 資料庫只存雜湊，拿到資料庫也無法冒用登入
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

  /* ---------- 邀請 ---------- */
  async invite({ house = null, k = null, role = 'admin', device = false }) {
    if (house) this.sql.exec('DELETE FROM invites WHERE house = ? AND k = ?', house, k); // 同一人只有最新的連結有效
    const code = newCode();
    this.sql.exec('INSERT INTO invites VALUES (?, ?, ?, ?, ?, ?)', await sha(code), house, k, role, device ? 1 : 0, Date.now() + (house ? INVITE : OPEN_CODE));
    await this.sweepLater();
    return code;
  }
  cancelInvite(house, k) { this.sql.exec('DELETE FROM invites WHERE house = ? AND k = ?', house, k); }
  async peek(code) { return this.one('SELECT house, k, role, device FROM invites WHERE id = ? AND exp > ?', await sha(code), Date.now()); }

  seat(house, k, role, uid) {
    this.dropSeat(house, k);
    const now = Date.now();
    this.sql.exec('INSERT INTO seats VALUES (?, ?, ?, ?, ?)', house, k, role, uid, now);
    this.sql.exec('UPDATE sessions SET exp = ? WHERE uid = ?', now + SESSION, uid);
  }
  dropSeat(house, k) {
    this.sql.exec('DELETE FROM sessions WHERE uid IN (SELECT uid FROM seats WHERE house = ? AND k = ?)', house, k);
    this.sql.exec('DELETE FROM seats WHERE house = ? AND k = ?', house, k);
  }
  async redeem(code, uid) { // 邀請只能用一次
    const id = await sha(code), v = this.one('SELECT * FROM invites WHERE id = ? AND exp > ?', id, Date.now());
    if (!v) return { error: '連結已失效，請向邀請你的人要一個新的。' };
    if (v.device) uid = 'device:' + newToken();
    if (!uid) return { error: '請先登入。' };
    if (this.one('SELECT 1 x FROM seats WHERE uid = ?', uid)) return { error: '這個帳號已經屬於一個家庭。' };
    const house = v.house || crypto.randomUUID(), k = v.k || 'a';
    this.sql.exec('DELETE FROM invites WHERE id = ?', id);
    this.seat(house, k, v.role, uid);
    return { house, k, uid, isNew: !v.house };
  }
  claimHome(k, uid) { // 只給第一位管理員用，之後都要靠邀請
    if (this.one("SELECT 1 x FROM seats WHERE house = 'home'")) return { error: '這個家庭已經有管理員，請對方發邀請連結給你。' };
    if (this.one('SELECT 1 x FROM seats WHERE uid = ?', uid)) return { error: '這個帳號已經屬於一個家庭。' };
    this.seat('home', k, 'admin', uid);
    return { house: 'home', k, uid };
  }
  homeClaimed() { return !!this.one("SELECT 1 x FROM seats WHERE house = 'home'"); }

  /* ---------- 家庭成員 ---------- */
  family(house) {
    return {
      seats: this.sql.exec("SELECT k, role, uid LIKE 'device:%' device FROM seats WHERE house = ?", house).toArray(),
      invites: this.sql.exec('SELECT k, role, device, exp FROM invites WHERE house = ? AND exp > ?', house, Date.now()).toArray(),
    };
  }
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
  remove(house, k) {
    if (this.lastAdmin(house, k)) return { error: '至少要有一位管理員。請先把別人設成管理員，或刪除整個家庭。' };
    this.cancelInvite(house, k);
    this.dropSeat(house, k);
    return { ok: true };
  }
  removeHouse(house) {
    this.sql.exec('DELETE FROM sessions WHERE uid IN (SELECT uid FROM seats WHERE house = ?)', house);
    this.sql.exec('DELETE FROM seats WHERE house = ?', house);
    this.sql.exec('DELETE FROM invites WHERE house = ?', house);
  }
}
