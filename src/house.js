import { DurableObject } from 'cloudflare:workers';
import { AUTHOR, COLLECTIONS, KEYS, checkDelete, checkWrite, forget, visible } from './access.js';

const DATED = new Set(['log', 'petlog', 'kidlog', 'checkin']); // 只送最近的紀錄給瀏覽器
const KEEP_DAYS = 70;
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
  start(house, name) { // 新家庭：較敏感的功能先關著，由管理員自己打開
    this.put('meta', 'members', { house, a: { name }, push: {}, features: { pets: true, kids: false, photos: false } });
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
    await this.ctx.storage.deleteAll();
    this.setup();
  }

  /* ---------- 匯出與匯入 ---------- */
  exportFor(who) { return this.all().filter(([col, id, d]) => visible(who, col, id, d)); }
  importFor(who, docs) { // 已經存在的資料不會被覆蓋
    let added = 0, skipped = 0;
    this.ctx.storage.transactionSync(() => {
      for (const x of docs) {
        const [col, id, d] = Array.isArray(x) ? x : [];
        if (!COLLECTIONS.has(col) || typeof id !== 'string' || !id || id.length > 200 || !d || typeof d !== 'object' || Array.isArray(d)
          || (d.priv && d.priv !== who.k) || (col === 'prefs' && id !== who.k) || (AUTHOR[col] && typeof d[AUTHOR[col]] !== 'string')) { skipped++; continue; }
        const old = this.get(col, id);
        if (col === 'meta') {
          if (id !== 'members' || !old) { skipped++; continue; }
          const next = { ...old, features: { ...old.features } };
          for (const k of KEYS) if (!old[k]?.name && typeof d[k]?.name === 'string' && d[k].name.trim()) next[k] = { name: d[k].name.trim().slice(0, 20) };
          for (const f of ['pets', 'kids']) if (d.features?.[f] === true) next.features[f] = true;
          if (d.nick && !old.nick) next.nick = d.nick;
          this.put(col, id, next); added++;
        } else if (old) skipped++;
        else { this.put(col, id, d); added++; }
      }
    });
    this.kick();
    return { added, skipped };
  }

  /* ---------- 照片 ---------- */
  putPhoto(type, data) {
    if (this.get('meta', 'members')?.features?.photos === false) return { error: '這個家庭沒有開啟照片功能' };
    if (this.sql.databaseSize > MAX_HOUSE) return { error: '照片空間已滿' };
    const id = crypto.randomUUID();
    this.sql.exec('INSERT INTO photos VALUES (?, ?, ?, ?)', id, type, data, Date.now());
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
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(who);
    const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
    const docs = this.all().filter(([col, id, d]) => visible(who, col, id, d) && (!DATED.has(col) || !(d.date < cutoff)));
    server.send(JSON.stringify({ t: 'hello', who: { k: who.k, role: who.role }, docs }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    let n;
    try {
      const m = JSON.parse(raw), who = ws.deserializeAttachment();
      n = m.n;
      const { change, see } = this.write(who, m);
      // 先廣播再回覆，寫入完成時送出者的畫面資料已經是新的
      if (change) this.tell(change, see);
      ws.send(JSON.stringify({ t: 'ok', n }));
    } catch (e) {
      ws.send(JSON.stringify({ t: 'err', n, msg: String(e?.message || e) }));
    }
  }

  write(who, { op, col, id, data }) {
    if (!COLLECTIONS.has(col) || typeof id !== 'string' || !id || id.length > 200) throw Error('bad path');
    const old = this.get(col, id);
    if (op === 'delete') {
      checkDelete(who, col, id, old);
      if (!old) return {};
      this.sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', col, id);
      return { change: { t: 'del', col, id }, see: old };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('bad data');
    if (op === 'update' && !old) throw Error('not found');
    if (op !== 'set' && op !== 'update') throw Error('bad op');
    const next = checkWrite(who, col, id, old, op === 'update' ? { ...old, ...data } : data);
    this.put(col, id, next);
    return { change: { t: 'set', col, id, data: next }, see: next };
  }
}
