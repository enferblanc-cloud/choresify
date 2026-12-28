// Google 登入（OpenID Connect 授權碼流程，加上 PKCE、state 與 nonce）
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';

const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const utf8 = s => new TextEncoder().encode(s);

export async function begin(env, origin) {
  const state = rand(), nonce = rand(), verifier = rand();
  const url = new URL(AUTH);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: origin + '/auth/callback', response_type: 'code',
    scope: 'openid profile', // Google 規定至少要 profile 或 email；拿到的個人檔案不會保存
    state, nonce, code_challenge_method: 'S256', prompt: 'select_account',
    code_challenge: b64(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(verifier)))),
  });
  return { url: url.href, cookie: `${state}.${nonce}.${verifier}` };
}

// 成功時只回傳 Google 的使用者編號
export async function finish(env, origin, params, cookie) {
  const [state, nonce, verifier] = (cookie || '').split('.');
  if (!verifier || params.get('state') !== state || !params.get('code')) return null;
  const r = await fetch(TOKEN, {
    method: 'POST',
    body: new URLSearchParams({ code: params.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: origin + '/auth/callback', grant_type: 'authorization_code', code_verifier: verifier }),
  });
  if (!r.ok) return null;
  // 這個 token 是直接從 Google 用 HTTPS 拿到的，所以不必另外驗簽章，但內容仍要逐項核對
  let c;
  try { c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((await r.json()).id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)))); } catch { return null; }
  const ok = ['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) && c.aud === env.GOOGLE_CLIENT_ID && c.exp * 1000 > Date.now() && c.nonce === nonce && typeof c.sub === 'string' && c.sub;
  return ok ? c.sub : null;
}
