# Choresify 家務分工

給家人共用的家務分工網頁：認領家務、看見彼此的進度、互相提醒與道謝。每個家庭的資料各自獨立，每位成員用自己的 Google 帳號登入。

- `web/index.html`：整個介面，沒有建置步驟
- `web/runtime.js`：把頁面的資料庫與照片介面接到 Worker（在 claude.ai 上不作用）
- `src/index.js`：Cloudflare Worker，處理登入、邀請與所有網址
- `src/google.js`：Google 登入
- `src/accounts.js`：帳號對照表、登入狀態與邀請（一個 Durable Object）
- `src/house.js`：家庭資料、照片與即時同步（一個家庭一個 Durable Object）
- `src/access.js`：誰能看、誰能改

## 存了哪些個人資料

- 帳號：Google 使用者編號經 `AUTH_SECRET` 加密雜湊後的結果。不保存 Email、姓名、大頭照或 Google 權杖。
- 登入狀態：權杖的雜湊、裝置種類、登入與最近使用日期。
- 嘗試次數：IP 的加密雜湊，約一小時內清除。
- 家庭內容：成員自己輸入的稱呼、任務、留言、照片等。部署者技術上看得到這些內容。

## 身分

| | 管理員 | 成人 | 孩子 |
| --- | --- | --- | --- |
| 完成任務、留言 | ✓ | ✓ | ✓ |
| 新增與分派任務 | ✓ | ✓ | 只能新增自己的 |
| 小朋友的健康紀錄 | ✓ | ✓ | |
| 邀請、移除成員，改家庭設定 | ✓ | | |
| 匯出、匯入、刪除家庭 | ✓ | | |

孩子沒有 Google 帳號時，管理員可以發一個直接登入裝置的連結。

## 本機執行

```sh
npm install
cp .dev.vars.example .dev.vars   # 填入本機用的設定
npm run dev
npm test
```

## 第一次設定

1. 在 [Google Cloud Console](https://console.cloud.google.com/auth/clients) 建立「網頁應用程式」的 OAuth 用戶端。
   - 已授權的重新導向 URI：`https://<網址>/auth/callback`（本機再加 `http://localhost:8787/auth/callback`）
   - 「目標對象」選外部，然後按「發布應用程式」。只用到基本的 `openid profile`。
2. 設定密鑰（要在這個版本上線前完成，否則網站會顯示尚未設定）：

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put AUTH_SECRET      # openssl rand -hex 32；之後不要更換
npx wrangler secret put HOUSE_PASSCODE   # 第一位管理員用一次
```

3. 部署後，用 Google 登入，在「邀請碼或開通碼」輸入 `HOUSE_PASSCODE`，就會成為第一個家庭的管理員。之後可以刪掉它：`npx wrangler secret delete HOUSE_PASSCODE`。
4. 點右上角自己的名字，可以邀請家人、匯入備份，或邀請另一個家庭。
