# vocab-app

英文和日文的單字 App：存單字、用 AI 補資料、複習、造句，再請 AI 批改。

**網站：** https://vocab.koucha.dev （按「試用」就能用，不用註冊。試用帳號 2 小時後會刪掉。閒置後第一次打開要等幾秒）

## 功能

- **單字**：單字 → 意思 → 例句三層，加上參考連結。英文有音標，日文有讀音、重音、JLPT 等級
- **AI 補字**：輸入單字，帶入意思、詞性、例句，存之前可以修改
- **AI 批改造句**：指出錯誤的地方、類型和原因，並給修改後的句子
- **搜尋**：用文字找，或用意思找（搜「跟下雨有關的」會找到「梅雨」）
- **日文重音**：來自 Kanjium 的 12 萬筆資料，不靠 AI
- **單字卡、發音**：隨機抽字複習，用瀏覽器內建語音念

## 架構

```
瀏覽器
  │  https://vocab.koucha.dev
  ▼
Cloudflare Worker
  ├─ /*      → Angular（靜態檔案）
  └─ /api/*  → Durable Object → Container（NestJS）
                                    ├─► PostgreSQL + pgvector（Neon）
                                    └─► Gemini API（補字、批改、embedding）
```

| | 使用的技術 |
|---|---|
| 後端（`api/`） | NestJS 12、TypeORM、Zod、AI SDK |
| 資料庫（`db/`） | PostgreSQL 17、pgvector，資料表用 SQL 檔管理 |
| 前端（`web/`） | Angular 22、Angular Material |
| 部署（`worker/`） | Docker、Cloudflare Workers／Containers、GitHub Actions |

## 幾個設計決定

- **登入用 session，不用 JWT**：session 存在 PostgreSQL，登出後馬上失效。前後端同一個網址，cookie 不會被當成第三方 cookie
- **別人的資料一律回 404**：不回 403，才不會透露那筆資料存在
- **重音不問 AI**：AI 給的重音不可靠，所以從 Kanjium 查，也用它檢查 AI 給的讀音
- **搜尋不建向量索引**：用 `EXPLAIN` 量過，每個人的單字量不大，直接比對就夠快
- **試用帳號**：每個訪客一個臨時帳號，從範本帳號複製資料，另外限制 AI 的使用次數

完整的討論和比較過的做法在 [docs/design.md](docs/design.md)。

## 在本機執行

需要 Node.js 24、Yarn 1、Docker，以及一把 [Gemini API key](https://aistudio.google.com/)（沒有的話，AI 補字、批改和用意思搜尋不能用）。

```bash
# 1. 資料庫（在專案根目錄）。被參考的表要先建
docker compose up -d
for f in users words meanings examples links practices practice_errors card_reviews ai_fills \
         ja_pitch_accents sessions demo_ai_usages sign_in_failures; do
  docker compose exec -T db psql -U sue_wang -d vocab_app -v ON_ERROR_STOP=1 < db/$f.sql
done

# 2. 後端 http://localhost:3000/api ，API 文件在 http://localhost:3000/docs
cd api
cp .env.example .env     # 填入 Gemini API key
yarn install
yarn start:dev

# 3. 前端 http://localhost:4200（另一個終端機）
cd web
yarn install
yarn start
```

目前只有我自己使用，其他人用試用帳號就好，沒有開放註冊的需求，所以沒有做註冊頁。在本機用 API 建帳號：

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"至少八個字的密碼"}'
```

日文重音資料要另外匯入，步驟在 [`db/import_ja_pitch_accents.sql`](db/import_ja_pitch_accents.sql)，沒匯入也能用。

## 測試和部署

```bash
cd api && yarn test        # 後端單元測試
cd api && yarn test:e2e    # 後端 e2e，要先建測試資料庫，做法見 .github/workflows/ci.yml
cd web && yarn test        # 前端測試
```

push 到 `main` 會跑全部的測試，通過後自動部署（[ci.yml](.github/workflows/ci.yml)）。

## 開發方式

這個專案和 Claude Code 一起做。我決定功能和設計、寫後端的主要邏輯、資料表和 Dockerfile；Claude 寫前端、大部分的測試和 Cloudflare 的設定，由我審核。

## 資料來源

日文重音來自 [Kanjium](https://github.com/mifunetoshiro/kanjium)，授權 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)：

> The pitch accent notation, verb particle data, phonetics, homonyms and other additions or modifications to EDICT, KANJIDIC or KRADFILE were provided by Uros O. through his free database.
