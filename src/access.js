// 誰能看、誰能改。所有規則都在伺服器執行，瀏覽器送來的「誰做的」一律不採信。
export const KEYS = ['a', 'b', 'c', 'd', 'e', 'f'];
export const ROLES = ['admin', 'adult', 'child'];
export const COLLECTIONS = new Set(['meta', 'prefs', 'tasks', 'log', 'msgs', 'nudges', 'kudos', 'pets', 'petlog', 'kids', 'kidlog', 'xp', 'checkin', 'stickers', 'avatars', 'shop', 'buys', 'elders', 'elderlog', 'meds', 'medlog', 'stars', 'gifts', 'babylog']);
// 記錄「誰」的欄位
export const AUTHOR = { log: 'by', petlog: 'by', kidlog: 'by', checkin: 'by', stickers: 'by', buys: 'by', elderlog: 'by', medlog: 'by', babylog: 'by', msgs: 'from', kudos: 'from', nudges: 'from' };

const deny = (msg = '沒有權限') => { throw Error(msg); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);

// 小朋友和長輩的健康、醫療紀錄，孩子的帳號看不到；寵物的可以
const PRIVATE = new Set(['kids', 'kidlog', 'elders', 'elderlog', 'babylog']);

export function visible(who, col, id, d) {
  if (col === 'prefs') return id === who.k;
  if (d.priv && d.priv !== who.k) return false;
  if (col === 'stars' && who.role === 'child') return d.who === who.k; // 孩子只看得到自己的星星
  return !(who.role === 'child' && (PRIVATE.has(col) || d.adult || ((col === 'meds' || col === 'medlog') && d.kind !== 'pets')));
}

// 新加進清單的項目，一律記成送出的人
const signed = (list, old, k) => {
  if (!Array.isArray(list)) return [];
  const had = new Set((old || []).map(x => JSON.stringify(x)));
  return list.map(x => isObj(x) && !had.has(JSON.stringify(x)) ? { ...x, by: k } : x);
};

// 頭像：縮小過的圖片直接存在資料裡，只能換自己的
const AVATAR = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, MAX_AVATAR = 60_000;
const isAvatar = x => typeof x === 'string' && x.length <= MAX_AVATAR && AVATAR.test(x);
// 照顧對象的照片存在他們自己的資料裡（img），所以誰看得到、什麼時候刪除都跟著資料走。備份不含照片
export const CARED = new Set(['kids', 'elders', 'pets']);
// 家務是關於誰：['pets/id', 'kids/id']，新加的一定要存在。孩子的帳號看不到小朋友和長輩，只能改寵物，其他的原樣留著
export function aboutOf(who, old, list, has) {
  const was = Array.isArray(old) ? old : [], child = who.role === 'child';
  const next = (Array.isArray(list) ? list : []).filter(r => typeof r === 'string' && (was.includes(r) || (r.length < 100 && CARED.has(r.split('/')[0]) && has(r))));
  const pet = r => r.startsWith('pets/');
  return [...new Set(child ? [...was.filter(r => !pet(r)), ...next.filter(pet)] : next)].sort().slice(0, 30);
}
export const noPhoto = (col, d) => { if (!CARED.has(col) || !('img' in d)) return d; const { img, ...rest } = d; return rest; };

function members(who, old, d) {
  if (!old) deny();
  const admin = who.role === 'admin', out = { ...old, push: { ...old.push } };
  if (admin && isObj(d.features)) out.features = Object.fromEntries(['pets', 'kids', 'elders', 'meds', 'photos'].map(f => [f, d.features[f] ?? old.features?.[f]]).filter(([, v]) => typeof v === 'boolean'));
  for (const k of KEYS) {
    const name = typeof d[k]?.name === 'string' && d[k].name.trim().slice(0, 20);
    if (name && (admin || k === who.k)) out[k] = { name };
  }
  if (typeof d.push?.[who.k] === 'boolean') out.push[who.k] = d.push[who.k];
  return out;
}

// 購物清單的一項：全家共用一張，誰都能加、打勾和刪除；誰加的、誰買到的由伺服器記
function shopItem(k, old, d) {
  const title = typeof d.title === 'string' ? d.title.trim().slice(0, 80) : '', num = x => Number.isFinite(x) ? x : null;
  if (!title) deny();
  const got = d.got === true, gotAt = got ? num(d.gotAt) : null, again = old?.got && !got; // 買過的又放回清單，算這次放的人加的
  return {
    title, by: old && !again ? old.by : k, at: num(d.at), got,
    gotBy: got ? (old?.got && old.gotAt === gotAt ? old.gotBy : k) : null, gotAt, // 每週固定的會一直買，時間變了就是又買了一次
    weekly: d.weekly === true,
  };
}

// 小朋友的星星。幾顆、換什麼都以伺服器上的家務和禮物為準；get、list 由 house.js 提供
export const starSum = (list, kid) => list.reduce((n, s) => n + (s.who === kid && s.state !== 'no' ? s.n : 0), 0);
export function starEntry(who, id, old, d, get, list) {
  const k = who.k, child = who.role === 'child', now = Date.now();
  if (old) { // 只有大人能答應、婉拒、收回
    if (child || old.kind === 'sum' || !['ok', 'no', ...(old.kind === 'gift' ? ['ask'] : [])].includes(d.state)) deny();
    return { ...old, state: d.state, okBy: k, okAt: now };
  }
  const kid = child ? k : d.who, all = list();
  if (!child && (typeof kid !== 'string' || !get('kids', kid))) deny();
  if (d.kind === 'earn') { // 編號和完成紀錄相同，一筆完成只能得一次星星
    const l = get('log', id), t = l && get('tasks', l.taskId);
    if (!l || !t || !(t.stars > 0) || l.by !== k || (!child && l.kid !== kid) || l.back) deny();
    if (!(Math.abs(Date.parse(l.date) + 432e5 - now) < 2 * 864e5)) deny(); // 只能是這一兩天做的
    if (all.filter(s => s.taskId === t.id && s.date === l.date).length >= (t.kind === 'day' ? t.n || 1 : 1)) deny('這件今天已經拿過星星了');
    return { id, kind: 'earn', who: kid, n: t.stars, title: t.title, taskId: t.id, date: l.date, at: now, by: k, state: 'ok' };
  }
  const g = d.kind === 'gift' && typeof d.giftId === 'string' && get('gifts', d.giftId);
  if (!g) deny();
  if (starSum(all, kid) < g.cost) deny('星星還不夠');
  return { id, kind: 'gift', who: kid, n: -g.cost, title: g.title, giftId: d.giftId, date: String(d.date || '').slice(0, 10), at: now, by: k, state: 'ask' };
}
function gift(id, old, d) {
  const title = typeof d.title === 'string' ? d.title.trim().slice(0, 40) : '', cost = Math.round(d.cost);
  if (!title || !(cost >= 1 && cost <= 999)) deny();
  return { id, title, cost, type: d.type === 'fun' ? 'fun' : 'gift', created: old?.created || Date.now() };
}

// 照顧 BB 的一筆：餵奶、換片、睡覺。輪流照顧，所以哪位大人都能補奶量、改時間、按醒來；誰記的、誰按醒來的由伺服器記
const BABY = { milk: ['breast', 'formula'], nappy: ['pee', 'poop'], sleep: [''] };
function babyEntry(k, old, d) {
  const type = old ? old.type : d.type, kid = old ? old.kidId : d.kidId, soon = Date.now() + 5 * 60e3, time = x => Number.isFinite(x) && x > 0 && x <= soon;
  if (!Object.hasOwn(BABY, type) || typeof kid !== 'string' || !BABY[type].includes(d.kind) || !time(d.at) || !/^\d{4}-\d\d-\d\d$/.test(d.date)) deny();
  const out = { type, kidId: kid, kind: d.kind, by: old ? old.by : k, at: d.at, date: d.date };
  if (type === 'milk' && d.ml != null) { if (!(Number.isInteger(d.ml) && d.ml > 0 && d.ml <= 999)) deny(); out.ml = d.ml; }
  if (type === 'sleep' && d.end != null) { if (!time(d.end) || d.end < d.at) deny(); out.end = d.end; out.endBy = old?.end != null ? old.endBy : k; }
  return out;
}

function childTask(k, old, d) {
  if (!old) {
    if (d.req) deny();
    return { ...d, owners: [k] };
  }
  if (old.cby === k && !old.req) {
    if (d.req || (d.owners || []).some(o => o !== k && !(old.owners || []).includes(o))) deny();
    return d;
  }
  const mine = old.req?.to === k, ok = new Set(['done', 'doneBy', 'doneAt', 'prog', 'subs', 'reqlog', 'owners', 'req', ...(mine ? ['due', 'time', 'loc'] : [])]);
  for (const f of new Set([...Object.keys(old), ...Object.keys(d)])) if (!same(old[f], d[f]) && !ok.has(f)) deny();
  if (!same(old.req, d.req) && !(mine && !d.req)) deny();
  const was = old.owners || [], now = d.owners || [], may = new Set([...was, k, ...(mine ? [old.req.from] : [])]);
  if (now.some(o => !may.has(o)) || (!mine && was.some(o => o !== k && !now.includes(o)))) deny();
  return d;
}

function task(who, old, d) {
  const k = who.k;
  d.cby = old ? old.cby : k;
  if (d.cby === undefined) delete d.cby;
  d.prog = signed(d.prog, old?.prog, k);
  d.reqlog = signed(d.reqlog, old?.reqlog, k);
  if (d.doneBy && d.doneBy !== old?.doneBy) d.doneBy = k;
  if (isObj(d.req) && !same(d.req, old?.req)) d.req = { ...d.req, from: k };
  if (d.priv) { d.owners = [k]; d.req = null; }
  if (who.role === 'child') d.stars = old?.stars; // 幾顆星由大人決定
  if (d.stars !== undefined && !(Number.isInteger(d.stars) && d.stars >= 0 && d.stars <= 3)) deny();
  if (d.stars === undefined) delete d.stars;
  return who.role === 'child' ? childTask(k, old, d) : d;
}

// 回傳真正要存的內容；不允許就丟出錯誤。old 是現有內容，next 是套用變更後的完整內容。
export function checkWrite(who, col, id, old, next) {
  const k = who.k, child = who.role === 'child', author = AUTHOR[col];
  if (old && !visible(who, col, id, old)) deny('not found');
  if (col === 'meta') return id === 'members' ? members(who, old, next) : deny();
  if (col === 'prefs' || col === 'xp') return id === k ? next : deny();
  if (col === 'avatars') return id === k && isAvatar(next.img) ? { img: next.img } : deny();
  if (child && (PRIVATE.has(col) || col === 'pets' || col === 'meds' || col === 'gifts')) deny();
  if (col === 'stars') return next; // 已經由 starEntry 整理過
  if (col === 'gifts') return gift(id, old, next);
  const d = { ...next };
  if (CARED.has(col)) { if (d.img == null) delete d.img; else if (!isAvatar(d.img)) deny(); }
  // 私人與否在建立時決定，之後不能改
  if (old ? (old.priv || null) !== (d.priv || null) : d.priv && d.priv !== k) deny();
  if (col === 'shop') return shopItem(k, old, d);
  if (col === 'babylog') return babyEntry(k, old, d);
  if (col === 'log') { // back：補記以前做過的日期，不算剛完成的
    if (old ? !!old.back !== !!d.back : d.back !== undefined && d.back !== true) deny();
    if (d.back && !(/^\d{4}-\d\d-\d\d$/.test(d.date) && Date.parse(d.date) < Date.now() + 864e5)) deny();
  }
  if (author) {
    if (!old) d[author] = k;
    else if (old[author] !== k) {
      for (const f of new Set([...Object.keys(old), ...Object.keys(d)])) if (!same(old[f], d[f]) && f !== 'seen' && f !== 'pin') deny();
    } else d[author] = k;
    if (col === 'checkin' && !id.startsWith(k + '_')) deny();
  }
  return col === 'tasks' ? task(who, old, d) : d;
}

export function checkDelete(who, col, id, old) {
  if (!old) return;
  if (!visible(who, col, id, old)) deny('not found');
  if (col === 'meta' || col === 'xp' || col === 'prefs') deny();
  if (col === 'avatars') { if (id !== who.k && who.role !== 'admin') deny(); return; }
  if (col === 'shop' || col === 'buys') return; // 點錯可以改回來，不管是誰點的
  if (col === 'stars' && (old.kind === 'sum' || (who.role === 'child' && !(old.kind === 'gift' && old.state === 'ask')))) deny(); // 孩子只能取消還沒答應的
  if (col === 'stars') return;
  if (who.role !== 'child') { if (col === 'msgs' && old.from !== who.k && who.role !== 'admin') deny(); return; }
  if (AUTHOR[col] ? old[AUTHOR[col]] === who.k : col === 'tasks' && old.cby === who.k) return;
  deny();
}

// 成員離開後，把留下來的紀錄和這個人脫鉤。回傳 null 代表整筆刪除。
export function forget(k, col, id, d) {
  if (d.priv === k || (['prefs', 'avatars'].includes(col) && id === k)) return null;
  if (['xp', 'checkin', 'stickers'].includes(col) && (id === k || d.by === k)) return null;
  if (col === 'stars' && d.who === k) return null;
  if (col === 'meta') {
    const out = { ...d, push: { ...d.push }, nick: { ...d.nick } };
    delete out[k]; delete out.push[k]; delete out.nick[k];
    return out;
  }
  if (col === 'prefs') { const nick = { ...d.nick }; delete nick[k]; return { ...d, nick }; }
  const swap = v => v === k ? 'gone' : v, out = { ...d };
  for (const f of ['by', 'from', 'to', 'to2', 'for', 'cby', 'doneBy', 'gotBy', 'okBy', 'endBy']) if (f in out) out[f] = swap(out[f]);
  if (Array.isArray(out.owners)) out.owners = out.owners.filter(o => o !== k);
  if (out.req && (out.req.from === k || out.req.to === k)) out.req = null;
  if (Array.isArray(out.subs)) out.subs = out.subs.map(s => s.owner === k ? { ...s, owner: '' } : s);
  for (const f of ['prog', 'reqlog']) if (Array.isArray(out[f])) out[f] = out[f].map(x => ({ ...x, by: swap(x.by), ...(x.to ? { to: swap(x.to) } : {}) }));
  return out;
}
