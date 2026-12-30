// 使用狀況要數什麼、怎麼算。只存「哪一天、哪個家庭編號、哪位成員代號、哪種動作、幾次」，不存任何內容。
export const KEEP = 400; // 保留天數
export const RANGES = [7, 30, 90];
export const TABLE = `CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, house TEXT NOT NULL, k TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, house, k, what)) WITHOUT ROWID;`;

// 使用者做的動作；有任何一項就算那天有使用
export const FEATURES = { done: '完成家務', task: '新增家務', event: '行事曆特別安排', assign: '分派給家人', msg: '留言', thanks: '道謝', nudge: '提醒', photo: '上傳照片', pet: '寵物紀錄', kid: '孩子紀錄', elder: '長輩紀錄', gift: '小朋友換禮物' };
const ACTIVE = `what IN ('open', ${Object.keys(FEATURES).map(x => `'${x}'`).join(', ')})`;

// 名單放在 Cloudflare 的 ADMIN_EMAILS（可用逗號分開多個）；沒設定就沒有人能看
export const isOperator = (env, email) => !!email && String(env.ADMIN_EMAILS || '').toLowerCase().split(/[\s,;]+/).includes(email.toLowerCase());

export const dayOf = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
export const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// 這次寫入算哪一種動作；系統自動產生的訊息與一般修改不算
export function kindOf(col, old, d) {
  if (old) return col === 'tasks' && d.req && !old.req ? 'assign' : null;
  if (col === 'tasks') return d.special ? 'event' : 'task';
  if (col === 'msgs') return d.sys ? null : 'msg';
  if (col === 'log' && d.back) return null; // 補記以前的日期不是今天的使用
  if (col === 'stars') return d.kind === 'gift' ? 'gift' : null;
  if (col === 'kudos') return { thanks: 'thanks', assigned: 'assign' }[d.kind] || null;
  return { log: 'done', nudges: 'nudge', petlog: 'pet', kidlog: 'kid', babylog: 'kid', elderlog: 'elder' }[col] || null;
}

// skip：不列入計算的家庭（管理者自己的）
export function report(sql, today, days, skip, now, tz) {
  const all = (q, ...a) => sql.exec(q, ...a).toArray(), one = (q, ...a) => all(q, ...a)[0];
  const no = skip || '-', from = addDays(today, 1 - days);
  const since = one('SELECT MIN(day) d FROM usage').d || today;

  const span = (a, b) => ({
    ...one(`SELECT COUNT(DISTINCT house) houses, COUNT(DISTINCT house || k) people FROM usage WHERE day BETWEEN ? AND ? AND house <> ? AND ${ACTIVE}`, a, b, no),
    ...Object.fromEntries(['done', 'open', 'new', 'invite', 'join', 'device', 'closed', 'signup', 'login', 'fail', 'err'].map(w => [w, 0])),
    ...Object.fromEntries(all('SELECT what, SUM(n) n FROM usage WHERE day BETWEEN ? AND ? AND house <> ? GROUP BY what', a, b, no).map(r => [r.what, r.n])),
  });
  const byDay = new Map(all(`SELECT day, COUNT(DISTINCT house) houses, COUNT(DISTINCT house || k) people, SUM(CASE WHEN what = 'done' THEN n ELSE 0 END) done FROM usage WHERE day >= ? AND house <> ? AND ${ACTIVE} GROUP BY day`, from, no).map(r => [r.day, r]));
  const daily = Array.from({ length: days }, (_, i) => addDays(from, i)).map(day => day < since ? { day } : byDay.get(day) || { day, houses: 0, people: 0, done: 0 });

  const used = new Map(all('SELECT what, COUNT(DISTINCT house) houses, SUM(n) n FROM usage WHERE day >= ? AND house <> ? GROUP BY what', from, no).map(r => [r.what, r]));
  const features = Object.entries(FEATURES).map(([what, label]) => ({ label, houses: used.get(what)?.houses || 0, n: used.get(what)?.n || 0 })).sort((a, b) => b.houses - a.houses || b.n - a.n);

  // 新家庭有沒有真的用起來。已經刪除的家庭也算，否則結果會過度樂觀
  const born = all("SELECT house, MIN(day) day FROM usage WHERE what = 'new' AND house <> ? GROUP BY house", no);
  const act = new Map();
  for (const r of all(`SELECT DISTINCT house, k, day FROM usage WHERE house IN (SELECT house FROM usage WHERE what = 'new') AND ${ACTIVE}`)) {
    const a = act.get(r.house) || act.set(r.house, { days: [], who: new Set() }).get(r.house);
    a.days.push(r.day); a.who.add(r.k);
  }
  const did = new Set(all("SELECT DISTINCT house FROM usage WHERE what = 'done'").map(r => r.house));
  const fresh = born.filter(b => b.day >= from);
  const start = { made: fresh.length, done: fresh.filter(b => did.has(b.house)).length, pair: fresh.filter(b => act.get(b.house)?.who.size > 1).length };

  // 每週新家庭在之後第 1～4 週還有沒有使用；那一週還沒過完的家庭先不算
  const monday = d => addDays(d, -((new Date(d).getUTCDay() + 6) % 7)), first = addDays(monday(today), -49), weeks = new Map();
  for (const b of born) if (b.day >= first) { const m = monday(b.day); (weeks.get(m) || weeks.set(m, []).get(m)).push(b); }
  const cohorts = [...weeks].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([week, list]) => ({
    week, size: list.length,
    back: [1, 2, 3, 4].map(w => {
      const ready = list.filter(b => gap(b.day, today) > w * 7 + 6);
      return ready.length ? { of: ready.length, n: ready.filter(b => act.get(b.house)?.days.some(d => Math.floor(gap(b.day, d) / 7) === w)).length } : null;
    }),
  }));

  return {
    today, since, at: now, tz: tz || 'Australia/Sydney', daily, features, start, cohorts,
    cur: span(from, today),
    prev: addDays(from, -days) >= since ? span(addDays(from, -days), addDays(from, -1)) : null,
    total: {
      houses: one('SELECT COUNT(*) n FROM houses WHERE id <> ?', no).n,
      people: one('SELECT COUNT(*) n FROM seats WHERE house <> ?', no).n,
      invites: one('SELECT COUNT(*) n FROM invites WHERE house <> ? AND exp > ?', no, now).n,
      bytes: one("SELECT SUM(u.n) n FROM usage u JOIN houses h ON h.id = u.house WHERE u.what = 'size' AND u.house <> ? AND u.day = (SELECT MAX(day) FROM usage x WHERE x.house = u.house AND x.what = 'size')", no).n || 0,
    },
    devices: all('SELECT s.label, COUNT(DISTINCT s.uid) n FROM sessions s JOIN seats t ON t.uid = s.uid WHERE s.seen > ? AND t.house <> ? GROUP BY s.label ORDER BY n DESC', now - 30 * 864e5, no),
  };
}
