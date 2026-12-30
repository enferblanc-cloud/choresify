import { ICONS, MARK } from './logo.js';

const STYLE = `:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#fdfaf4,#363a66);color:light-dark(#3d405b,#fff8ef);font-synthesis:none;font:16px/1.6 Huninn,"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;padding:16px}
main{background:light-dark(#fff,#464c80);border-radius:28px;box-shadow:0 8px 28px light-dark(#3d405b1f,#1f214540);padding:28px 24px;width:100%;max-width:360px}h1{margin:0 0 12px;font-size:24px}p{margin:0 0 14px}label{display:block;margin-bottom:6px}[hidden]{display:none!important}
input,button,.go{width:100%;font:inherit;border-radius:16px;padding:12px;min-height:46px}input{border:2px solid light-dark(#eee4d4,#5f659c);background:transparent;color:inherit;margin-bottom:12px}
button{border:0;background:light-dark(#3d405b,#f2cc8f);color:light-dark(#fff,#3d405b);cursor:pointer}.go{display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#1f1f1f;border:1px solid #747775;text-decoration:none}.go svg{width:20px;height:20px}
button:focus-visible,.go:focus-visible,input:focus-visible{outline:3px solid light-dark(#3d405b,#f2cc8f);outline-offset:2px}.quiet{background:none;color:inherit;text-decoration:underline;font-weight:400}.soft{font-size:14px;color:light-dark(#5f627d,#d9daf0);margin:14px 0 0}.err{color:light-dark(#b3263e,#ffbac1);margin:12px 0 0}hr{border:0;border-top:1px solid light-dark(#eee4d4,#5f659c);margin:20px 0}summary{cursor:pointer;margin:16px 0}label input{margin-top:6px}button:disabled{opacity:.6}`;

// 放在頁尾，字體還沒下載好也不會擋住畫面
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Huninn&display=swap">';

const GOOGLE = `<a class="go" href="/auth/google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>使用 Google 帳號登入</a>`;
const PRIVACY = '<p class="soft">我們只保存你的 Email 和名稱，用來登入和邀請家人；不會取得你的 Gmail 內容或聯絡人。也會統計功能的使用次數，但不含內容。</p>';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Google 不允許在這些 App 的內建瀏覽器登入
const INAPP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/i;
const inapp = req => INAPP.test(req.headers.get('User-Agent') || '') ? '<p class="err" role="alert">Google 不允許在這個 App 裡登入。請用選單改成在 Safari 或 Chrome 開啟這一頁。</p>' : '';

function page(body, script = '', status = 200) {
  const nonce = crypto.randomUUID();
  return new Response(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Choresify 家務分工</title>${ICONS}<style nonce="${nonce}">${STYLE}h1{display:flex;align-items:center;gap:10px}.mark{width:50px;height:41px;flex:none}.soft a{color:inherit}</style></head><body><main><h1>${MARK}Choresify 家務分工</h1>${body}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}${FONT}</body></html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; manifest-src 'self'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` },
  });
}

export const loginPage = (req, msg = '', status = 200) => page(`<p>一起分擔，家就輕一點。和家人分工、安排行事曆，看見彼此的付出。每個家庭有自己的空間，只有成員看得到。</p>${GOOGLE}${inapp(req)}${msg ? `<p class="err" role="alert">${msg}</p>` : ''}${PRIVACY}<p class="soft">收到邀請？請用收到邀請的那個 Email 登入。</p><p class="soft"><a href="/">回首頁</a></p>`, '', status);

const SCRIPT = `
const $=i=>document.getElementById(i);
const post=async(url,data)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})});return r.json().catch(()=>({error:'連線失敗，請再試一次。'}))};
const busy=on=>document.querySelectorAll('button').forEach(b=>b.disabled=on);
async function join(data){$('err').textContent='';busy(true);const r=await post('/api/join',data).catch(()=>({error:'連線失敗，請再試一次。'}));busy(false);if(r.ok)location.replace('/');else $('err').textContent=r.error}`;

// 登入後還沒有家庭：接受邀請，或建立自己的家庭
const welcomePage = (user, invites) => page(`
${invites.map(i => `<form class="join" data-house="${esc(i.house)}"><p>你受邀加入「<b>${esc(i.name)}</b>」。</p><label>你的名稱<input name="name" maxlength="20" autocomplete="off" required value="${esc(user.name)}"></label><button>加入這個家庭</button></form>`).join('<hr>')}
${invites.length ? '<details><summary>或建立新的家庭</summary>' : '<p>歡迎！先建立你的家庭，再邀請家人加入。一起分擔，家就輕一點。</p>'}
<form id="newF"><label>家庭名稱<input name="houseName" maxlength="30" autocomplete="off" required placeholder="例如：快樂小窩"></label><label>你的名稱<input name="name" maxlength="20" autocomplete="off" required value="${esc(user.name)}"></label><button>建立家庭</button></form>
${invites.length ? '</details>' : ''}
<p class="err" id="err" role="alert"></p>
<p class="soft">目前登入：${esc(user.email || '')}${invites.length ? '' : '<br>要加入家人的家庭？請對方邀請這個 Email，再重新整理這一頁。'}</p>
<button class="quiet" id="out">改用別的帳號</button>`, `${SCRIPT}
for(const f of document.querySelectorAll('.join'))f.onsubmit=e=>{e.preventDefault();join({house:f.dataset.house,name:f.elements.name.value})};
$('newF').onsubmit=e=>{e.preventDefault();const x=e.target.elements;join({houseName:x.houseName.value,name:x.name.value})};
$('out').onclick=async()=>{await post('/api/logout');location.replace('/')};`);

// 沒有 Google 帳號的孩子：在自己的裝置上打開連結
const devicePage = () => page(`<p id="msg">讀取中…</p><button id="ok" hidden>開始使用</button><p class="err" id="err" role="alert"></p>`, `${SCRIPT}
const code=location.hash.slice(1);
if(!code)location.replace('/');
else post('/api/peek',{code}).then(r=>{if(r.error){$('msg').textContent=r.error;return}
  history.replaceState(null,'','/join');$('msg').textContent='在這台裝置上以「'+r.name+'」的身分加入「'+r.house+'」。';$('ok').hidden=false;$('ok').onclick=()=>join({code})}).catch(()=>{$('msg').textContent='連線失敗，請重新整理。'});`);

export const joinPage = (req, user, invites) => user ? welcomePage(user, invites) : devicePage();
export { esc, FONT, GOOGLE, inapp };
