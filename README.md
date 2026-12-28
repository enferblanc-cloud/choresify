# Choresify 家務分工

兩個人用的家務分工網頁：認領家務、看見彼此的進度、互相提醒與道謝。

- `web/index.html`：整個介面，沒有建置步驟
- `web/runtime.js`：把頁面的資料庫與照片介面接到 Worker（在 claude.ai 上不作用）
- `src/index.js`：Cloudflare Worker：家庭密碼登入、即時同步、照片（存在 SQLite Durable Object）

## 本機執行

```sh
npm install
cp .dev.vars.example .dev.vars   # 設定本機用的家庭密碼
npm run dev
```

## 部署

```sh
npx wrangler login
npm run deploy
npx wrangler secret put HOUSE_PASSCODE   # 至少 8 個字；沒設定前網站不開放
```

匯入備份（不覆蓋已有資料）：`npm run import -- https://<網址>`
