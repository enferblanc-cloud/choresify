import { DurableObject } from 'cloudflare:workers';
import { AUTHOR, CARED, COLLECTIONS, KEYS, aboutOf, checkDelete, checkWrite, forget, noPhoto, starEntry, visible } from './access.js';
import { dayOf, addDays, kindOf } from './usage.js';

const DATED = new Set(['log', 'petlog', 'kidlog', 'checkin', 'buys', 'elderlog', 'medlog', 'babylog']); // 只送最近的紀錄給瀏覽器
const KEEP_DAYS = 70, KEEP_LONG = 400, LONG = new Set(['buys', 'medlog', 'elderlog', 'kidlog']); // 購買、醫療和身體狀況留久一點，才查得到上次，也看得到三個月的健康紀錄
const KEEP_LAST = 12; // 每件家務至少看得到最近 12 次
const FLUSH = 10 * 60e3;
const MAX_DOC = 100_000;
const MAX_HOUSE = 800_000_000; // 免費方案一個資料庫上限 1 GB，留一些給文字資料

/* ---------- 一個家庭一個 Durable Object，資料互不相通 ---------- */
export class House extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.setup();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  setup() {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (col, id));
      CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, type TEXT NOT NULL, data BLOB NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS pin (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL, hash TEXT NOT NULL, fails INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, k TEXT NOT NULL, what TEXT NOT NULL, house TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, dirty INTEGER NOT NULL, PRIMARY KEY (day, k, what)) WITHOUT ROWID;
      DROP TABLE IF EXISTS tries;`); // 舊版把登入的 IP 存在 tries
  }

  get(col, id) {
    const r = this.sql.exec('SELECT data FROM docs WHERE col = ? AND id = ?', col, id).toArray()[0];
    return r ? JSON.parse(r.data) : null;
  }
  put(col, id, data) {
    const text = JSON.stringify(data);
    if (text.length > MAX_DOC) throw Error('too large');
    this.sql.exec('INSERT INTO docs VALUES (?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data', col, id, text);
  }
  all() { return this.sql.exec('SELECT col, id, data FROM docs').toArray().map(r => [r.col, r.id, JSON.parse(r.data)]); }
  names() {
    const m = this.get('meta', 'members') || {};
    return Object.fromEntries(KEYS.filter(k => m[k]?.name).map(k => [k, m[k].name]));
  }

  /* ---------- 成員 ---------- */
  start(house, name) { // 新家庭：照顧先放小朋友，寵物和照片由管理員自己打開
    this.put('meta', 'members', { house, a: { name }, push: {}, features: { pets: false, kids: true, photos: false } });
  }
  saveMembers(m) {
    this.put('meta', 'members', m);
    this.tell({ t: 'set', col: 'meta', id: 'members', data: m }, m);
  }
  rename(house) { this.saveMembers({ ...this.get('meta', 'members'), house }); }
  setName(k, name) { this.saveMembers({ ...this.get('meta', 'members'), [k]: { name } }); }
  addMember(name) { // 沒有空位時回傳 null
    const used = this.names(), k = KEYS.find(x => !used[x]);
    if (k) this.setName(k, name);
    return k || null;
  }
  tell(change, d) { // 只送給看得到這筆資料的人
    for (const s of this.ctx.getWebSockets()) try { if (visible(s.deserializeAttachment(), change.col, change.id, d)) s.send(JSON.stringify(change)); } catch {}
  }
  kick(k) { // 讓這個人的連線重新確認身分；不給 k 就是全部
    for (const s of this.ctx.getWebSockets()) if (!k || s.deserializeAttachment()?.k === k) try { s.close(4001, 'refresh'); } catch {}
  }
  kickSession(sid) {
    for (const s of this.ctx.getWebSockets()) if (s.deserializeAttachment()?.sid === sid) try { s.close(4001, 'refresh'); } catch {}
  }
  forgetMember(k) {
    this.ctx.storage.transactionSync(() => {
      for (const [col, id, d] of this.all()) {
        const next = forget(k, col, id, d);
        if (!next) this.sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', col, id);
        else if (JSON.stringify(next) !== JSON.stringify(d)) this.put(col, id, next);
      }
    });
    this.kick();
  }
  async destroy() {
    this.kick();
    await this.flush().catch(e => console.error('usage', e));
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.setup();
  }

  /* ---------- 使用次數：只數次數，不含內容。先記在這裡，每 10 分鐘合併送出一次 ---------- */
  count(who, what) { // 統計出錯不能影響使用
    try {
      const now = Date.now();
      this.sql.exec('INSERT INTO counts VALUES (?, ?, ?, ?, 1, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1, at = excluded.at, dirty = 1', dayOf(now, this.env.STATS_TZ), who.k, what, who.house, now);
      this.ctx.waitUntil(this.flushLater().catch(e => console.error('usage', e)));
    } catch (e) { console.error('usage', e); }
  }
  opened(who) { // 半小時內重新連線算同一次
    const last = this.sql.exec('SELECT MAX(at) at FROM counts WHERE k = ?', who.k).one().at;
    if (!(Date.now() - last < 30 * 60e3)) this.count(who, 'open');
  }
  async flushLater() { if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + FLUSH); }
  alarm() { return this.flush(); }
  async flush() {
    const rows = this.sql.exec('SELECT day, k, what, house, n FROM counts WHERE dirty = 1').toArray();
    if (!rows.length) return;
    const today = dayOf(Date.now(), this.env.STATS_TZ), size = { day: today, k: '', what: 'size', n: this.sql.databaseSize };
    await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('all')).record(rows[0].house, [...rows, size]);
    // 送出期間又增加的，留到下次
    for (const r of rows) this.sql.exec('UPDATE counts SET dirty = 0 WHERE day = ? AND k = ? AND what = ? AND n = ?', r.day, r.k, r.what, r.n);
    this.sql.exec('DELETE FROM counts WHERE day < ? AND dirty = 0', addDays(today, -1));
    if (this.sql.exec('SELECT 1 FROM counts WHERE dirty = 1 LIMIT 1').toArray().length) await this.flushLater();
  }

  // 星星要一直累計。太久以前的合成每人一筆總數，資料才不會越來越大
  stars() { return this.sql.exec("SELECT data FROM docs WHERE col = 'stars'").toArray().map(r => JSON.parse(r.data)); }
  packStars() {
    const old = this.stars().filter(s => s.kind !== 'sum' && s.state !== 'ask' && s.at < Date.now() - KEEP_DAYS * 864e5);
    if (!old.length) return;
    this.ctx.storage.transactionSync(() => {
      for (const s of old) {
        const id = 'sum_' + s.who, sum = this.get('stars', id) || { id, kind: 'sum', who: s.who, n: 0, at: 0, state: 'ok' };
        if (s.state !== 'no') this.put('stars', id, { ...sum, n: sum.n + s.n });
        this.sql.exec("DELETE FROM docs WHERE col = 'stars' AND id = ?", s.id);
      }
    });
  }

  /* ---------- 離開小朋友模式的大人密碼：全家一組。只存加鹽的雜湊，不放在 docs，所以不會同步到瀏覽器，也不會匯出 ---------- */
  async pinHash(pin, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256);
    return [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  async setPin(pin) {
    const salt = crypto.randomUUID(), hash = await this.pinHash(pin, salt), data = { set: true };
    this.sql.exec('INSERT OR REPLACE INTO pin VALUES (1, ?, ?, 0, 0)', salt, hash);
    this.put('meta', 'lock', data);
    this.tell({ t: 'set', col: 'meta', id: 'lock', data }, data);
  }
  async checkPin(pin) { // 連錯 5 次要等 5 分鐘。先記一次錯再比對，同時送很多次也擋得住
    const p = this.sql.exec('SELECT * FROM pin').toArray()[0], now = Date.now();
    if (!p) return { error: '還沒有設定大人密碼。' };
    if (p.until > now) return { error: `錯太多次了，請等 ${Math.ceil((p.until - now) / 60e3)} 分鐘再試。` };
    const fails = p.fails + 1, lock = fails >= 5;
    this.sql.exec('UPDATE pin SET fails = ?, until = ?', lock ? 0 : fails, lock ? now + 5 * 60e3 : 0);
    if (await this.pinHash(pin, p.salt) !== p.hash) return { error: lock ? '錯太多次了，請等 5 分鐘再試。' : '密碼不對，再試一次。' };
    this.sql.exec('UPDATE pin SET fails = 0, until = 0 WHERE salt = ?', p.salt);
    return { ok: true };
  }

  /* ---------- 匯出與匯入 ---------- */
  exportFor(who) { return this.all().filter(([col, id, d]) => col !== 'avatars' && visible(who, col, id, d)).map(([col, id, d]) => [col, id, noPhoto(col, d)]); }
  importFor(who, docs) { // 已經存在的資料不會被覆蓋
    let added = 0, skipped = 0;
    this.ctx.storage.transactionSync(() => {
      for (const x of docs) {
        const [col, id, d] = Array.isArray(x) ? x : [];
        if (!COLLECTIONS.has(col) || col === 'avatars' || typeof id !== 'string' || !id || id.length > 200 || !d || typeof d !== 'object' || Array.isArray(d)
          || (d.priv && d.priv !== who.k) || (col === 'prefs' && id !== who.k) || (AUTHOR[col] && typeof d[AUTHOR[col]] !== 'string')) { skipped++; continue; }
        const old = this.get(col, id);
        if (col === 'meta') {
          if (id !== 'members' || !old) { skipped++; continue; }
          const next = { ...old, features: { ...old.features } };
          for (const k of KEYS) if (!old[k]?.name && typeof d[k]?.name === 'string' && d[k].name.trim()) next[k] = { name: d[k].name.trim().slice(0, 20) };
          for (const f of ['pets', 'kids', 'elders', 'meds']) if (d.features?.[f] === true) next.features[f] = true;
          if (d.nick && !old.nick) next.nick = d.nick;
          this.put(col, id, next); added++;
        } else if (old) skipped++;
        else { this.put(col, id, noPhoto(col, d)); added++; }
      }
      // 舊備份可能沒寫有沒有開寵物；有寵物資料就打開，免得匯入後看不到
      const m = this.get('meta', 'members'), has = col => docs.some(x => Array.isArray(x) && x[0] === col), said = docs.find(x => Array.isArray(x) && x[0] === 'meta')?.[2]?.features;
      if (m && has('pets') && said?.pets !== false && !m.features?.pets) this.put('meta', 'members', { ...m, features: { ...m.features, pets: true } });
    });
    this.kick();
    return { added, skipped };
  }

  /* ---------- 照片 ---------- */
  putPhoto(type, data, who) {
    if (this.get('meta', 'members')?.features?.photos === false) return { error: '這個家庭沒有開啟照片功能' };
    if (this.sql.databaseSize > MAX_HOUSE) return { error: '照片空間已滿' };
    const id = crypto.randomUUID();
    this.sql.exec('INSERT INTO photos VALUES (?, ?, ?, ?)', id, type, data, Date.now());
    this.count(who, 'photo');
    return { id };
  }
  getPhoto(id) { return this.sql.exec('SELECT type, data FROM photos WHERE id = ?', id).toArray()[0] || null; }

  /* ---------- 即時同步 ---------- */
  // 舊版把每個人的稱呼設定放在大家都看得到的地方，搬到個人設定
  moveNicknames() {
    const m = this.get('meta', 'members');
    if (!m?.nick) return;
    for (const k of KEYS) {
      const p = this.get('prefs', k) || {};
      if (m.nick[k] && !p.nick) this.put('prefs', k, { ...p, nick: m.nick[k] });
    }
    delete m.nick;
    this.put('meta', 'members', m);
  }
  fetch(req) { // 只有 Worker 能呼叫，x-who 由 Worker 填寫
    const who = JSON.parse(req.headers.get('x-who'));
    this.moveNicknames();
    this.packStars();
    if (!new URL(req.url).searchParams.has('bg')) this.opened(who); // 背景分頁自動重連不算打開
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(who);
    const since = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), recent = since(KEEP_DAYS), long = since(KEEP_LONG);
    const all = this.all().filter(([col, id, d]) => visible(who, col, id, d)), last = this.lastLogs(all);
    const docs = all.filter(([col, id, d]) => !DATED.has(col) || !(d.date < (LONG.has(col) ? long : recent)) || (col === 'log' && last.has(id)));
    server.send(JSON.stringify({ t: 'hello', who: { k: who.k, role: who.role }, docs }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    const who = ws.deserializeAttachment();
    let n;
    try {
      const m = JSON.parse(raw);
      n = m.n;
      const { change, see, what } = this.write(who, m);
      // 先廣播再回覆，寫入完成時送出者的畫面資料已經是新的
      if (change) this.tell(change, see);
      ws.send(JSON.stringify({ t: 'ok', n }));
      if (what) this.count(who, what);
    } catch (e) {
      ws.send(JSON.stringify({ t: 'err', n, msg: String(e?.message || e) }));
      this.count(who, 'err');
    }
  }

  // 有些家務半年才做一次：每件家務最近的幾筆完成紀錄，再久以前也要送，才看得到過往
  lastLogs(all) {
    const keep = new Map(all.filter(([col, , d]) => col === 'tasks' && (d.kind !== 'once' || d.about?.length)).map(([, id]) => [id, []]));
    for (const [col, id, d] of all) if (col === 'log') {
      const gone = d.about?.length && `${d.about} ${d.title}`; // 家務已經刪掉，但照顧頁還要看得到
      if (gone && !keep.has(gone)) keep.set(gone, []);
      keep.get(gone || d.taskId)?.push({ id, date: d.date, at: d.at });
    }
    return new Set([...keep.values()].flatMap(l => l.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at).slice(0, KEEP_LAST)).map(m => m.id));
  }
  tellLast(taskId) { // 撤銷一筆後，補送遞補上來的那一筆，瀏覽器手上可能沒有
    const t = this.get('tasks', taskId);
    if (!t || t.kind === 'once') return;
    const r = this.sql.exec("SELECT id, data FROM docs WHERE col = 'log' AND json_extract(data, '$.taskId') = ? ORDER BY json_extract(data, '$.date') DESC, json_extract(data, '$.at') DESC LIMIT 1 OFFSET ?", taskId, KEEP_LAST - 1).toArray()[0];
    if (r) { const data = JSON.parse(r.data); this.tell({ t: 'set', col: 'log', id: r.id, data }, data); }
  }

  dropCare(col, id) { // 刪掉一個人、一隻寵物或一項醫療需要時，相關的醫療紀錄和星星一起刪；撤銷完成紀錄時星星也收回
    const mine = col === 'log' ? (c, d) => c === 'stars' && d.id === id : col === 'meds' ? (c, d) => c === 'medlog' && d.medId === id
      : CARED.has(col) ? (c, d) => ((c === 'meds' || c === 'medlog') && d.kind === col && d.who === id) || (c === 'elderlog' && d.elderId === id) || (col === 'kids' && ((c === 'stars' && d.who === id) || (c === 'babylog' && d.kidId === id))) : null;
    if (!mine) return;
    for (const r of this.sql.exec("SELECT col, id, data FROM docs WHERE col IN ('meds', 'medlog', 'elderlog', 'stars', 'babylog')").toArray()) {
      const d = JSON.parse(r.data);
      if (!mine(r.col, d)) continue;
      this.sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', r.col, r.id);
      this.tell({ t: 'del', col: r.col, id: r.id }, d);
    }
  }

  keepAbout(taskId, about) { // 家務刪掉後，把「關於誰」留在完成紀錄上，照顧頁才查得到以前做過什麼
    for (const r of this.sql.exec("SELECT id, data FROM docs WHERE col = 'log' AND json_extract(data, '$.taskId') = ?", taskId).toArray()) this.change('log', r.id, { ...JSON.parse(r.data), about });
  }
  dropAbout(ref) { // 照顧對象刪掉後，家務和完成紀錄都還在，只是不再連到他
    for (const r of this.sql.exec("SELECT col, id, data FROM docs WHERE col IN ('tasks', 'log') AND json_extract(data, '$.about') IS NOT NULL").toArray()) {
      const d = JSON.parse(r.data);
      if (Array.isArray(d.about) && d.about.includes(ref)) this.change(r.col, r.id, { ...d, about: d.about.filter(x => x !== ref) });
    }
  }
  change(col, id, data) { this.put(col, id, data); this.tell({ t: 'set', col, id, data }, data); }

  write(who, { op, col, id, data }) {
    if (!COLLECTIONS.has(col) || typeof id !== 'string' || !id || id.length > 200) throw Error('bad path');
    const old = this.get(col, id);
    if (op === 'delete') {
      checkDelete(who, col, id, old);
      if (!old) return {};
      this.sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', col, id);
      this.dropCare(col, id);
      if (CARED.has(col)) this.dropAbout(`${col}/${id}`);
      if (col === 'tasks' && old.about?.length) this.keepAbout(id, old.about);
      if (col === 'log' && typeof old.taskId === 'string') this.tellLast(old.taskId);
      return { change: { t: 'del', col, id }, see: old };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('bad data');
    if (op === 'update' && !old) throw Error('not found');
    if (op !== 'set' && op !== 'update') throw Error('bad op');
    if (!old && (col === 'meds' || col === 'medlog')) { // 照顧對象由伺服器對照，孩子能不能看才不會弄錯
      const [from, key] = col === 'meds' ? [data.kind, data.who] : ['meds', data.medId];
      if (!(col === 'medlog' || CARED.has(from)) || typeof key !== 'string') throw Error('not found');
      const o = this.get(from, key);
      if (!o || !visible(who, from, key, o)) throw Error('not found');
      if (col === 'medlog') data = { ...data, kind: o.kind, who: o.who };
    } else if (old && col === 'meds') data = { ...data, kind: old.kind, who: old.who };
    if (col === 'babylog' && !old && (typeof data.kidId !== 'string' || !this.get('kids', data.kidId))) throw Error('not found');
    if (col === 'log') { // 大人的手機開著小朋友模式時，記下是哪位小朋友做的
      data = { ...data, about: old?.about }; // 只由伺服器在刪除家務時寫
      if (old) data = { ...data, kid: old.kid };
      else if (data.kid !== undefined && (who.role === 'child' || typeof data.kid !== 'string' || !this.get('kids', data.kid))) throw Error('not found');
    }
    if (col === 'tasks' && (data.about !== undefined || (op === 'set' && old?.about))) data = { ...data, about: aboutOf(who, old?.about, data.about, r => { const i = r.indexOf('/'); return !!this.get(r.slice(0, i), r.slice(i + 1)); }) };
    if (col === 'stars') { data = starEntry(who, id, old, data, (c, i) => this.get(c, i), () => this.stars()); op = 'set'; }
    const next = checkWrite(who, col, id, old, op === 'update' ? { ...old, ...data } : data);
    this.put(col, id, next);
    return { change: { t: 'set', col, id, data: next }, see: next, what: kindOf(col, old, next) };
  }
}
