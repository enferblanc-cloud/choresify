# Choresify 家務分工

給家人共用的家務分工網頁：認領家務、看見彼此的進度、互相提醒與道謝。每個家庭的資料各自獨立，每位成員用自己的 Google 帳號登入。

- `web/index.html`：整個介面，沒有建置步驟
- `web/runtime.js`：把頁面的資料庫與照片介面接到 Worker（在 claude.ai 上不作用）
- `src/landing.js`：沒登入時看到的入口首頁（`/`，登入後可用 `/welcome` 再看），以及隱私說明（`/privacy`）
- `src/logo.js`、`web/public/`：標誌、手機圖示，以及首頁用的畫面截圖（假資料）；這個資料夾不用登入就看得到
- `src/index.js`：Cloudflare Worker，處理登入、邀請與所有網址
- `src/google.js`：Google 登入
- `src/accounts.js`：帳號對照表、登入狀態與邀請（一個 Durable Object）
- `src/house.js`：家庭資料、照片與即時同步（一個家庭一個 Durable Object）
- `src/access.js`：誰能看、誰能改
- `src/usage.js`、`src/usage-page.js`：使用次數的統計規則，以及 `/usage` 使用狀況頁

## 帳號與家庭

用 Google 登入後，新用戶先建立自己的家庭並成為管理員，再用 Email 邀請家人。只有用受邀的 Email 登入的人才能加入，其他人看不到這個家庭。一個帳號只屬於一個家庭。

## 存了哪些個人資料

- 帳號：Google 使用者編號、Email、名稱。登入後沒有建立或加入家庭的帳號，約一小時後自動刪除。
- 邀請：對方的 Email，7 天後失效並刪除。
- 登入狀態：權杖的雜湊、裝置種類、登入與最近使用日期。
- 家庭內容：任務、購物清單與購買紀錄、照護與醫療紀錄、留言、照片等。部署者技術上看得到這些內容。
- 使用次數：哪一天、哪個家庭編號、哪位成員代號、哪種動作、幾次，保留 400 天。不含家務、留言等內容。刪除家庭後次數仍保留，但家庭編號已經對不到任何資料。
- 不保存 Google 權杖、大頭照或 IP。

## 身分

| | 管理員 | 成人 | 孩子 |
| --- | --- | --- | --- |
| 完成任務、留言、加購物清單 | ✓ | ✓ | ✓ |
| 新增與分派任務 | ✓ | ✓ | 只能新增自己的 |
| 小朋友和長輩的照片、健康與醫療紀錄 | ✓ | ✓ | |
| 決定家務幾顆星、有哪些禮物、答應兌換 | ✓ | ✓ | |
| 設定離開小朋友模式的密碼（只存雜湊） | ✓ | ✓ | |
| 做家務得星星、提出兌換 | | | ✓（只看得到自己的） |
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
   - 「目標對象」選外部，然後按「發布應用程式」。只用到基本的 `openid email profile`。
2. 設定密鑰（要在這個版本上線前完成，否則網站會顯示尚未設定）：

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

3. 選填，設在 Cloudflare 後台的一般變數：
   - `CONTACT_EMAIL`：頁尾和隱私說明顯示的聯絡信箱，沒設就不顯示。
   - `SEARCH_INDEX`：設成 `on`，搜尋引擎才會收錄首頁和隱私說明。
4. 要看全體使用狀況的話，把自己的 Google 帳號 Email 設成 `ADMIN_EMAILS`，不要寫進程式碼。沒設定時，`/usage` 對所有人都不存在。這和家庭裡的「管理員」是兩回事。日期預設以 `Australia/Sydney` 時區計算，可以用 `STATS_TZ` 改（例如 `Asia/Taipei`）。

```sh
npx wrangler secret put ADMIN_EMAILS
```

5. 部署後用 Google 登入並建立家庭。點右上角自己的名字，可以邀請家人或匯入備份。
