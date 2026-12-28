// 在本機模擬 Cloudflare 與 Google，測試登入、家庭隔離與權限：npm test
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';

const ORIGIN = 'https://choresify.test';
let mf, google; // google：假的 Google 要回傳的內容

const jwt = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;
before(async () => {
  const out = await build({ entryPoints: ['src/index.js'], bundle: true, write: false, format: 'esm', external: ['cloudflare:workers'] });
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: out.outputFiles[0].text, compatibilityDate: '2026-12-01',
    durableObjects: { HOUSE: { className: 'House', useSQLite: true }, ACCOUNTS: { className: 'Accounts', useSQLite: true } },
    bindings: { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', AUTH_SECRET: 'x'.repeat(40), HOUSE_PASSCODE: 'old-house-pass' },
    serviceBindings: { ASSETS: () => new Response('APP') },
    outboundService: async req => {
      assert.equal(new URL(req.url).href, 'https://oauth2.googleapis.com/token');
      const f = new URLSearchParams(await req.text());
      assert.ok(f.get('code_verifier'));
      return Response.json({ id_token: jwt(google(f)) });
    },
  }));
});
after(() => mf.dispose());

let ip = 0;
class Browser {
  jar = {}; ip = `10.0.0.${++ip}`;
  async req(path, { method = 'GET', body, origin = ORIGIN, headers = {} } = {}) {
    const r = await mf.dispatchFetch(ORIGIN + path, {
      method, redirect: 'manual',
      headers: { Cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), 'CF-Connecting-IP': this.ip, ...(method === 'POST' ? { Origin: origin } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
    });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'), i = kv.indexOf('='); if (/Max-Age=0/.test(c)) delete this.jar[kv.slice(0, i)]; else this.jar[kv.slice(0, i)] = kv.slice(i + 1); }
    return r;
  }
  async post(path, body = {}) { const r = await this.req(path, { method: 'POST', body }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; }
  async google(sub, tweak = {}) {
    const to = new URL((await this.req('/auth/google')).headers.get('location')), nonce = to.searchParams.get('nonce');
    google = () => ({ iss: 'https://accounts.google.com', aud: 'cid', exp: Date.now() / 1000 + 600, sub, nonce, name: 'Real Name', ...tweak });
    return this.req(`/auth/callback?code=abc&state=${tweak.state ?? to.searchParams.get('state')}`);
  }
  async ws() {
    const r = await this.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN } });
    if (!r.webSocket) return null;
    const ws = r.webSocket, docs = new Map(), wait = new Map();
    let n = 0, hi; const hello = new Promise(ok => { hi = ok; });
    ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.t === 'hello') { for (const [c, id, d] of m.docs) docs.set(`${c}/${id}`, d); hi(m); }
      else if (m.t === 'set') docs.set(`${m.col}/${m.id}`, m.data);
      else if (m.t === 'del') docs.delete(`${m.col}/${m.id}`);
      else wait.get(m.n)(m.t === 'ok' ? 'ok' : m.msg);
    });
    ws.accept();
    const send = (op, path, data) => new Promise(ok => { const [col, id] = path.split('/'); wait.set(++n, ok); ws.send(JSON.stringify({ n, op, col, id, data })); });
    return { docs, send, hello: await hello, ws };
  }
}
const settle = () => new Promise(ok => setTimeout(ok, 60));

const dad = new Browser(), mum = new Browser(), kid = new Browser(), other = new Browser(), stranger = new Browser();

test('沒登入就拿不到頁面和資料', async () => {
  const r = await stranger.req('/');
  assert.match(await r.text(), /使用 Google 帳號登入/);
  assert.equal((await stranger.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN } })).status, 401);
  assert.equal((await stranger.req('/_blob/x')).status, 401);
  assert.equal((await stranger.req('/api/admin/export')).status, 401);
});

test('Google 回傳的內容不對就拒絕', async () => {
  for (const t of [{ aud: 'someone-else' }, { iss: 'https://evil.test' }, { exp: 1 }, { nonce: 'wrong' }, { state: 'wrong' }, { sub: '' }]) {
    const b = new Browser(), r = await b.google('s', t);
    assert.equal(r.status, 401, JSON.stringify(t)); assert.equal(b.jar.choresify_session, undefined);
  }
});

test('其他網站不能代替使用者送出', async () => {
  for (const p of ['/api/join', '/api/logout', '/api/admin/delete-house']) assert.equal((await dad.req(p, { method: 'POST', body: {}, origin: 'https://evil.test' })).status, 403);
});

test('陌生的 Google 帳號進不了任何家庭', async () => {
  assert.equal((await stranger.google('stranger')).status, 303);
  assert.equal((await stranger.req('/')).headers.get('location'), '/join');
  assert.equal((await stranger.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN } })).status, 401);
  assert.equal((await stranger.post('/api/join', { code: 'guess' })).status, 401);
});

test('猜邀請碼有次數限制', async () => {
  const b = new Browser(); let last;
  for (let i = 0; i < 11; i++) last = await b.post('/api/peek', { code: 'nope' + i });
  assert.equal(last.status, 429);
});

test('用原本的家庭密碼接手既有家庭，只能一次', async () => {
  await dad.google('dad');
  assert.equal((await dad.post('/api/join', { code: 'old-house-pass' })).need, 'name');
  assert.equal((await dad.post('/api/join', { code: 'old-house-pass', name: '爸' })).ok, true);
  assert.equal(await (await dad.req('/')).text(), 'APP');
  assert.match((await stranger.post('/api/join', { code: 'old-house-pass', name: 'x' })).error, /已經有管理員/);
});

test('邀請家人、孩子裝置，連結只能用一次', async () => {
  const d = await dad.ws();
  assert.equal(await d.send('update', 'meta/members', { b: { name: '媽' }, c: { name: '孩子' }, features: { pets: true, kids: true, photos: true } }), 'ok');
  const { code } = await dad.post('/api/admin/invite', { k: 'b', role: 'adult' });
  assert.deepEqual(await new Browser().post('/api/peek', { code }), { status: 200, kind: 'seat', name: '媽' });
  assert.equal((await new Browser().post('/api/join', { code })).status, 401);
  await mum.google('mum');
  assert.equal((await mum.post('/api/join', { code })).ok, true);
  assert.ok((await stranger.post('/api/join', { code })).error);
  const c = await dad.post('/api/admin/invite', { k: 'c', role: 'child', device: true });
  assert.equal((await kid.post('/api/join', { code: c.code })).ok, true);
  assert.equal((await (await kid.req('/api/me')).json()).role, 'child');
  assert.ok((await dad.post('/api/admin/invite', { k: 'b', role: 'adult', device: true })).error);
  assert.ok((await dad.post('/api/admin/role', { k: 'c', role: 'admin' })).error);
});

test('兩個家庭完全隔離', async () => {
  const { code } = await dad.post('/api/admin/open');
  await other.google('other');
  assert.equal((await other.post('/api/join', { code })).need, 'name');
  assert.equal((await other.post('/api/join', { code, name: '鄰居' })).ok, true);
  const d = await dad.ws(), o = await other.ws();
  await d.send('set', 'tasks/t1', { id: 't1', title: '家裡的事', owners: [] });
  await settle();
  assert.equal([...o.docs.keys()].join(), 'meta/members');
  assert.equal(await o.send('delete', 'tasks/t1'), 'ok'); // 只作用在自己家
  assert.ok(d.docs.has('tasks/t1'));
  const p = await (await dad.req('/api/photo', { method: 'POST', body: new Uint8Array([1, 2]), headers: { 'Content-Type': 'image/png' } })).json();
  assert.equal((await dad.req('/_blob/' + p.id)).status, 200);
  assert.equal((await other.req('/_blob/' + p.id)).status, 404);
  assert.equal((await other.req('/api/photo', { method: 'POST', body: new Uint8Array([1]), headers: { 'Content-Type': 'image/png' } })).status, 409); // 新家庭預設不開照片
  assert.equal((await other.post('/api/admin/open')).status, 403);
  assert.ok((await other.post('/api/admin/remove', { k: 'b' })).ok); assert.equal((await mum.req('/api/me')).status, 200);
  const spoof = await other.req('/api/ws', { headers: { Upgrade: 'websocket', Origin: ORIGIN, 'x-who': '{"k":"b","role":"admin"}' } });
  spoof.webSocket.accept(); assert.equal((await new Promise(ok => spoof.webSocket.addEventListener('message', e => ok(JSON.parse(e.data))))).who.k, 'a');
});

test('不能冒用別人，也不能改別人的紀錄', async () => {
  const m = await mum.ws(), d = await dad.ws();
  await m.send('set', 'log/l1', { id: 'l1', by: 'a', taskId: 't1', date: '2026-12-28' });
  assert.equal(m.docs.get('log/l1').by, 'b');
  assert.notEqual(await d.send('update', 'log/l1', { by: 'a' }), 'ok');
  assert.notEqual(await m.send('set', 'xp/a', { n: 99 }), 'ok');
  assert.equal(await m.send('update', 'tasks/t1', { prog: [{ by: 'a', text: 'hi', at: 1 }] }), 'ok');
  assert.equal(m.docs.get('tasks/t1').prog[0].by, 'b');
  await m.send('update', 'meta/members', { a: { name: '改掉' }, features: { kids: false }, push: { a: false, b: false } });
  const meta = m.docs.get('meta/members');
  assert.equal(meta.a.name, '爸'); assert.equal(meta.features.kids, true); assert.deepEqual(meta.push, { b: false });
  assert.equal((await mum.post('/api/admin/remove', { k: 'a' })).status, 403);
  assert.equal((await mum.req('/api/admin/export')).status, 403);
});

test('私人項目和個人設定只有本人看得到，連管理員也看不到', async () => {
  const m = await mum.ws(), d = await dad.ws();
  assert.equal(await m.send('set', 'tasks/p1', { id: 'p1', title: '驚喜禮物', priv: 'b', owners: ['a'] }), 'ok');
  await m.send('set', 'prefs/b', { look: 'c' });
  await settle();
  for (const s of [d, await dad.ws()]) { assert.ok(!s.docs.has('tasks/p1')); assert.ok(!s.docs.has('prefs/b')); }
  assert.deepEqual(m.docs.get('tasks/p1').owners, ['b']);
  assert.notEqual(await d.send('update', 'tasks/p1', { title: 'x' }), 'ok');
  assert.notEqual(await d.send('delete', 'tasks/p1'), 'ok');
  assert.notEqual(await d.send('set', 'prefs/b', {}), 'ok');
  assert.ok(!JSON.stringify(await (await dad.req('/api/admin/export')).json()).includes('驚喜禮物'));
});

test('孩子的權限', async () => {
  const d = await dad.ws(), k = await kid.ws();
  await d.send('set', 'kidlog/k1', { id: 'k1', kidId: 'x', date: '2026-12-28', health: ['發燒'] });
  await d.send('set', 'msgs/m1', { id: 'm1', text: '發燒', adult: true });
  await d.send('set', 'tasks/t2', { id: 't2', title: '洗碗', owners: ['c'], n: 1 });
  await settle();
  for (const s of [k, await kid.ws()]) { assert.ok(!s.docs.has('kidlog/k1')); assert.ok(!s.docs.has('msgs/m1')); assert.ok(s.docs.has('tasks/t2')); }
  assert.equal(await k.send('update', 'tasks/t2', { done: true, doneBy: 'c', doneAt: 1 }), 'ok');
  assert.notEqual(await k.send('update', 'tasks/t2', { title: '不用洗' }), 'ok');
  assert.notEqual(await k.send('update', 'tasks/t2', { owners: ['a'] }), 'ok');
  assert.notEqual(await k.send('delete', 'tasks/t2'), 'ok');
  assert.notEqual(await k.send('set', 'pets/p', { name: 'x' }), 'ok');
  assert.equal(await k.send('set', 'tasks/t3', { id: 't3', title: '畫畫', owners: ['a'] }), 'ok');
  assert.deepEqual(k.docs.get('tasks/t3').owners, ['c']);
  assert.equal(await k.send('delete', 'tasks/t3'), 'ok');
  await d.send('set', 'tasks/t4', { id: 't4', title: '倒垃圾', owners: [], req: { from: 'b', to: 'c' } });
  assert.equal(d.docs.get('tasks/t4').req.from, 'a');
  assert.equal(await k.send('update', 'tasks/t4', { owners: ['c'], req: null, due: '2026-12-29' }), 'ok');
});

test('匯出再匯入不會覆蓋已有資料', async () => {
  const { docs } = await (await dad.req('/api/admin/export')).json();
  assert.equal((await dad.post('/api/admin/import', { docs })).added, 1); // 只有成員名單會重新合併
  const r = await dad.post('/api/admin/import', { docs: [['tasks', 'new', { title: '匯入' }], ['tasks', 't2', { title: '蓋掉' }], ['evil', 'x', {}], ['tasks', 'z', { priv: 'b' }]] });
  assert.deepEqual([r.added, r.skipped], [1, 3]);
  assert.equal((await dad.ws()).docs.get('tasks/t2').title, '洗碗');
});

test('登出單一裝置、移除成員會立刻生效', async () => {
  const mum2 = new Browser(); await mum2.google('mum');
  const f = await (await mum2.req('/api/family')).json(); assert.equal(f.sessions.length, 2);
  await mum.post('/api/session/end', { sid: f.sid });
  assert.equal((await mum2.req('/api/me')).status, 401); assert.equal((await mum.req('/api/me')).status, 200);
  const m = await mum.ws(), closed = new Promise(ok => m.ws.addEventListener('close', ok));
  assert.ok((await dad.post('/api/admin/remove', { k: 'b' })).ok);
  await closed; assert.equal((await mum.req('/api/me')).status, 401);
  const s = await dad.ws();
  assert.equal(s.docs.get('log/l1').by, 'gone'); assert.equal(s.docs.get('meta/members').b, undefined);
  assert.ok((await dad.post('/api/leave')).error); // 最後一位管理員不能直接離開
});

test('帳號對照表看不出 Google 身分', async () => {
  const ns = await mf.getDurableObjectNamespace('ACCOUNTS'), stub = ns.get(ns.idFromName('all'));
  const f = JSON.stringify(await stub.family('home'));
  const w = await stub.who(dad.jar.choresify_session);
  assert.match(w.uid, /^g:[0-9a-f]{64}$/);
  assert.ok(!f.includes('Real Name'));
});

test('刪除整個家庭', async () => {
  assert.ok((await other.post('/api/admin/delete-house', { confirm: 'x' })).error);
  assert.ok((await other.post('/api/admin/delete-house', { confirm: '刪除' })).ok);
  assert.equal((await other.req('/api/me')).status, 401); assert.equal((await dad.req('/api/me')).status, 200);
  const again = new Browser(); await again.google('other');
  assert.equal((await again.req('/')).headers.get('location'), '/join');
});
