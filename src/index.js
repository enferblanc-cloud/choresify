import { DurableObject } from 'cloudflare:workers';

const COLLECTIONS = new Set(['meta', 'tasks', 'log', 'msgs', 'nudges', 'kudos', 'pets', 'petlog', 'kids', 'kidlog', 'xp', 'checkin', 'stickers']);
const DATED = new Set(['log', 'petlog', 'kidlog', 'checkin']); // 只送最近的紀錄給瀏覽器
const KEEP_DAYS = 70;
const MAX_DOC = 100_000;
const MAX_PHOTO = 5_000_000;
const PHOTO_TYPES = /^image\/(jpeg|png|webp|gif|heic|heif)$/;
const SESSION_DAYS = 180;
const MIN_PASSCODE = 8;
const COOKIE = 'choresify_session';

/* ---------- 登入 ---------- */
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}
// 簽章用密碼當金鑰，所以換密碼會讓所有裝置重新登入
async function newSession(pass) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  return `${exp}.${await hmac(pass, 'session:' + exp)}`;
}
async function validSession(req, pass) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=(\\d+)\\.([0-9a-f]{64})(?:;|$)`));
  return !!m && +m[1] > Date.now() && same(m[2], await hmac(pass, 'session:' + m[1]));
}

const loginPage = (msg = '', status = 200) => new Response(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Choresify 家務分工</title><style>
:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#fff4e8,#231a15);color:light-dark(#3b2a20,#f8eadf);font-family:system-ui,"Noto Sans TC",sans-serif;padding:16px}
form{background:light-dark(#fff,#33261f);border-radius:24px;padding:28px 24px;width:100%;max-width:340px}h1{margin:0 0 20px;font-size:24px}label{display:block;margin-bottom:6px}
input,button{width:100%;font-size:16px;border-radius:14px;padding:12px;min-height:46px}input{border:2px solid light-dark(#f1dcc8,#4a372c);background:transparent;color:inherit}button{margin-top:14px;border:0;background:#1f7a70;color:#fff;font-weight:600;cursor:pointer}
p{margin:12px 0 0;color:light-dark(#c0392b,#ff8a7a)}</style></head><body><form method="post" action="/login"><h1>Choresify 家務分工</h1><label for="p">家庭密碼</label><input id="p" name="passcode" type="password" autocomplete="current-password" required autofocus><button>進入</button>${msg ? `<p role="alert">${msg}</p>` : ''}</form></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

async function handle(req, env) {
  const url = new URL(req.url), pass = env.HOUSE_PASSCODE || '';
  // 沒設定密碼時一律不開放
  if (pass.length < MIN_PASSCODE) return new Response(`尚未設定家庭密碼（HOUSE_PASSCODE，至少 ${MIN_PASSCODE} 個字）`, { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const house = env.HOUSE.get(env.HOUSE.idFromName('home'));
  // 擋掉其他網站發起的寫入與 WebSocket
  const foreign = req.headers.get('Origin') !== url.origin;

  if (url.pathname === '/login') {
    if (req.method !== 'POST') return Response.redirect(url.origin + '/', 303);
    if (foreign) return new Response('Forbidden', { status: 403 });
    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    if (!await house.mayTry(ip)) return loginPage('試太多次了，請 15 分鐘後再試。', 429);
    const given = String((await req.formData()).get('passcode') || '');
    if (!await same(given, pass)) return loginPage('密碼不對，請再試一次。', 401);
    await house.clearTries(ip);
    return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': `${COOKIE}=${await newSession(pass)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax` } });
  }

  const api = url.pathname.startsWith('/api/') || url.pathname.startsWith('/_blob/');
  if (!await validSession(req, pass)) return api ? new Response('Unauthorized', { status: 401 }) : loginPage();

  if (url.pathname === '/api/me') return Response.json({ ok: true });
  if (url.pathname === '/api/ws') {
    if (foreign) return new Response('Forbidden', { status: 403 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    return house.fetch(req);
  }
  if (url.pathname === '/api/photo' && req.method === 'POST') {
    if (foreign) return new Response('Forbidden', { status: 403 });
    const type = req.headers.get('Content-Type') || '';
    if (!PHOTO_TYPES.test(type)) return new Response('只能上傳照片', { status: 415 });
    if (+(req.headers.get('Content-Length') || 0) > MAX_PHOTO) return new Response('照片太大', { status: 413 });
    const body = await req.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX_PHOTO) return new Response('照片太大', { status: 413 });
    return Response.json({ id: await house.putPhoto(type, body) });
  }
  if (url.pathname.startsWith('/_blob/')) {
    const p = await house.getPhoto(url.pathname.slice(7));
    return p ? new Response(p.data, { headers: { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=31536000, immutable' } }) : new Response('找不到照片', { status: 404 });
  }
  if (api) return new Response('Not found', { status: 404 });
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req, env) {
    const r = await handle(req, env);
    if (r.webSocket) return r;
    const out = new Response(r.body, r);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('X-Frame-Options', 'DENY');
    out.headers.set('X-Robots-Tag', 'noindex');
    out.headers.set('Referrer-Policy', 'same-origin');
    return out;
  },
};

/* ---------- 共用資料（一個家一個 Durable Object） ---------- */
export class House extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (col, id));
      CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, type TEXT NOT NULL, data BLOB NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL);`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // 每個 IP 15 分鐘內最多試 10 次
  mayTry(ip) {
    const now = Date.now();
    this.sql.exec('DELETE FROM tries WHERE since < ?', now - 15 * 60e3);
    this.sql.exec('INSERT INTO tries VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = n + 1', ip, now);
    return this.sql.exec('SELECT n FROM tries WHERE ip = ?', ip).one().n <= 10;
  }
  clearTries(ip) { this.sql.exec('DELETE FROM tries WHERE ip = ?', ip); }

  putPhoto(type, data) {
    const id = crypto.randomUUID();
    this.sql.exec('INSERT INTO photos VALUES (?, ?, ?, ?)', id, type, data, Date.now());
    return id;
  }
  getPhoto(id) { return this.sql.exec('SELECT type, data FROM photos WHERE id = ?', id).toArray()[0] || null; }

  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10), docs = [];
    for (const r of this.sql.exec('SELECT col, id, data FROM docs')) {
      const data = JSON.parse(r.data);
      if (!DATED.has(r.col) || !(data.date < cutoff)) docs.push([r.col, r.id, data]);
    }
    server.send(JSON.stringify({ t: 'hello', docs }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    let n;
    try {
      const m = JSON.parse(raw);
      n = m.n;
      const change = this.write(m);
      // 先廣播再回覆，寫入完成時送出者的畫面資料已經是新的
      if (change) for (const s of this.ctx.getWebSockets()) try { s.send(JSON.stringify(change)); } catch {}
      ws.send(JSON.stringify({ t: 'ok', n }));
    } catch (e) {
      ws.send(JSON.stringify({ t: 'err', n, msg: String(e?.message || e) }));
    }
  }

  write({ op, col, id, data }) {
    if (!COLLECTIONS.has(col) || typeof id !== 'string' || !id || id.length > 200) throw Error('bad path');
    if (op === 'delete') {
      this.sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', col, id);
      return { t: 'del', col, id };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('bad data');
    const old = this.sql.exec('SELECT data FROM docs WHERE col = ? AND id = ?', col, id).toArray()[0];
    if (op === 'create' && old) return null; // 匯入時不覆蓋已有的資料
    if (op === 'update') {
      if (!old) throw Error('not found');
      data = { ...JSON.parse(old.data), ...data };
    } else if (op !== 'set' && op !== 'create') throw Error('bad op');
    const text = JSON.stringify(data);
    if (text.length > MAX_DOC) throw Error('too large');
    this.sql.exec('INSERT INTO docs VALUES (?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data', col, id, text);
    return { t: 'set', col, id, data };
  }
}
