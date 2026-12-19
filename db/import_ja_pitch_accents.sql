-- 匯入 Kanjium 的 accents.txt 到 ja_pitch_accents（出處和授權見 ja_pitch_accents.sql）。
-- 資料庫在 Docker 裡看不到 Mac 上的檔案，先複製進容器，再執行這個檔案：
--   docker compose cp db/data/accents.txt db:/tmp/accents.txt
--   docker compose exec -T db psql -U sue_wang -d vocab_app < db/import_ja_pitch_accents.sql
BEGIN;

-- 原檔有空的讀音、重複的列，先原樣放進沒有限制的暫存表。連線結束就自動刪掉
CREATE TEMP TABLE ja_pitch_accents_import (
    word TEXT,
    reading TEXT,
    accent TEXT
);

-- 原檔用 Tab 隔開，是 COPY 預設的格式
\copy ja_pitch_accents_import FROM '/tmp/accents.txt'

-- 重新匯入時先清空，資料不會重複
TRUNCATE ja_pitch_accents;

INSERT INTO ja_pitch_accents (word, reading, accent)
SELECT DISTINCT word, reading, accent
FROM ja_pitch_accents_import;

COMMIT;
