-- 一句練習的錯誤，一句可以有多個。句子完全正確時沒有任何一筆
CREATE TABLE practice_errors (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    practice_id INT NOT NULL REFERENCES practices(id) ON DELETE CASCADE,
    original TEXT NOT NULL CHECK (original <> ''),
    correction TEXT NOT NULL CHECK (correction <> ''),
    -- 用台灣繁體中文寫，一點一行。自己填批改時可以不寫（顯而易見的錯誤）
    explanation TEXT CHECK (explanation <> ''),
    -- 英日合起來的清單。依語言的檢查在後端做，跟 meanings.part_of_speech 一樣
    error_type VARCHAR(255) NOT NULL CHECK (error_type IN ('tense','article','preposition','number','agreement','word-choice','collocation','word-order','extra-word','spelling','particle','conjugation','keigo','kanji-kana','other')),
    -- AI 給的類型不在清單裡時（error_type 是 other），存 AI 原本寫的
    ai_error_type VARCHAR(255)
);

-- 2026-12-18 說明改成可以不寫（開發、測試資料庫都跑過）：
-- ALTER TABLE practice_errors ALTER COLUMN explanation DROP NOT NULL;

-- 2026-12-20 加錯誤類型 collocation（開發、測試資料庫都跑過）：
-- ALTER TABLE practice_errors DROP CONSTRAINT practice_errors_error_type_check;
-- ALTER TABLE practice_errors ADD CONSTRAINT practice_errors_error_type_check CHECK (error_type IN ('tense','article','preposition','number','agreement','word-choice','collocation','word-order','extra-word','spelling','particle','conjugation','keigo','kanji-kana','other'));
