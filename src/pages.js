const STYLE = `:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#fff4e8,#231a15);color:light-dark(#3b2a20,#f8eadf);font:16px/1.6 system-ui,"Noto Sans TC",sans-serif;padding:16px}
main{background:light-dark(#fff,#33261f);border-radius:24px;padding:28px 24px;width:100%;max-width:360px}h1{margin:0 0 12px;font-size:24px}p{margin:0 0 14px}label{display:block;margin-bottom:6px}[hidden]{display:none!important}
input,button,.go{width:100%;font:inherit;border-radius:14px;padding:12px;min-height:46px}input{border:2px solid light-dark(#f1dcc8,#4a372c);background:transparent;color:inherit;margin-bottom:12px}
button{border:0;background:#1f7a70;color:#fff;font-weight:600;cursor:pointer}.go{display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#1f1f1f;border:1px solid #747775;text-decoration:none;font-weight:600}.go svg{width:20px;height:20px}
button:focus-visible,.go:focus-visible,input:focus-visible{outline:3px solid #f4b942;outline-offset:2px}.quiet{background:none;color:inherit;text-decoration:underline;font-weight:400}.soft{font-size:14px;color:light-dark(#7d6656,#c3ab99);margin:14px 0 0}.err{color:light-dark(#c0392b,#ff8a7a);margin:12px 0 0}.seat{margin-bottom:10px}`;

const GOOGLE = `<a class="go" href="/auth/google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>使用 Google 帳號登入</a>`;
const PRIVACY = '<p class="soft">我們不會保存你的 Email、姓名或大頭照，只留下一個無法反推的編號來認得你。</p>';
// Google 不允許在這些 App 的內建瀏覽器登入
const INAPP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/i;
const inapp = req => INAPP.test(req.headers.get('User-Agent') || '') ? '<p class="err" role="alert">Google 不允許在這個 App 裡登入。請用選單改成在 Safari 或 Chrome 開啟這一頁。</p>' : '';

function page(body, script = '', status = 200) {
  const nonce = crypto.randomUUID();
  return new Response(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Choresify 家務分工</title><style nonce="${nonce}">${STYLE}</style></head><body><main><h1>Choresify 家務分工</h1>${body}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` },
  });
}

export const loginPage = (req, msg = '', status = 200) => page(`${GOOGLE}${inapp(req)}${msg ? `<p class="err" role="alert">${msg}</p>` : ''}${PRIVACY}<p class="soft">第一次使用？請先打開家人給你的邀請連結。</p>`, '', status);

export const joinPage = (req, signedIn) => page(`
<div id="wait"><p>讀取邀請中…</p></div>
<div id="google" hidden><p id="hello"></p>${GOOGLE}${inapp(req)}${PRIVACY}</div>
<form id="codeF" hidden><p>這個 Google 帳號還沒有加入家庭。</p><label for="code">邀請碼或開通碼</label><input id="code" autocomplete="off" autocapitalize="characters" required><button>下一步</button></form>
<form id="nameF" hidden><p>建立新的家庭，你會是管理員。</p><label for="name">你在家裡的稱呼（不必用真名）</label><input id="name" maxlength="20" autocomplete="off" required><button>建立家庭</button></form>
<div id="seats" hidden><p>你是哪一位？你會成為這個家庭的管理員。</p></div>
<div id="okBox" hidden><p id="okT"></p><button id="ok">加入家庭</button></div>
<p class="err" id="err" role="alert"></p>
${signedIn ? '<button class="quiet" id="out">改用別的帳號</button>' : ''}`, `
const signed=${!!signedIn},$=i=>document.getElementById(i),KEY='choresify.code';
let code=location.hash.slice(1);
try{if(code)sessionStorage.setItem(KEY,code);else code=sessionStorage.getItem(KEY)||''}catch(e){}
if(location.hash)history.replaceState(null,'','/join');
const show=id=>{for(const x of ['wait','google','codeF','nameF','seats','okBox'])$(x).hidden=x!==id};
const post=async(url,data)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})});return r.json().catch(()=>({error:'連線失敗，請再試一次。'}))};
const forget=()=>{try{sessionStorage.removeItem(KEY)}catch(e){}};
const fail=m=>{$('err').textContent=m;if(signed)show('codeF');else show('google')};
async function join(extra){$('err').textContent='';const r=await post('/api/join',{code,...extra});
  if(r.ok){forget();location.replace('/');return}
  if(r.need==='name'){show('nameF');$('name').focus();return}
  if(r.need==='seat'){for(const s of r.seats){const b=document.createElement('button');b.className='seat';b.textContent=s.name;b.onclick=()=>join({k:s.k});$('seats').append(b)}show('seats');return}
  forget();fail(r.error||'加入失敗，請再試一次。')}
async function start(){
  if(!code){if(signed)show('codeF');else location.replace('/');return}
  const r=await post('/api/peek',{code});
  if(r.error){if(signed)join();else{forget();fail(r.error)}return}
  if(r.kind==='open'){$('hello').textContent='你收到了開通新家庭的邀請。請先登入。';show(signed?'nameF':'google');return}
  const t='你受邀以「'+r.name+'」的身分加入家庭。';
  if(signed||r.kind==='device'){$('okT').textContent=t;show('okBox')}else{$('hello').textContent=t+'請先登入。';show('google')}
}
$('ok').onclick=()=>join();
$('codeF').onsubmit=e=>{e.preventDefault();code=$('code').value.trim();$('err').textContent='';start()};
$('nameF').onsubmit=e=>{e.preventDefault();join({name:$('name').value})};
if($('out'))$('out').onclick=async()=>{await post('/api/logout');location.reload()};
start().catch(()=>fail('連線失敗，請再試一次。'));`);
