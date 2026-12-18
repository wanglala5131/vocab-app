-- 練習紀錄：自己寫的造句和批改結果
CREATE TABLE practices (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word_id INT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
    -- 練哪個意思。沒指定就是空白
    meaning_id INT REFERENCES meanings(id) ON DELETE CASCADE,
    sentence TEXT NOT NULL CHECK (sentence <> ''),
    status VARCHAR(255) NOT NULL CHECK (status IN ('pending','reviewed')) DEFAULT 'pending',
    reviewed_by VARCHAR(255) CHECK (reviewed_by IN ('ai', 'manual')),
    corrected_sentence TEXT,
    natural_sentence TEXT,
    -- 為什麼更自然的說法比較自然。自己填批改時可以不寫
    natural_explanation TEXT CHECK (natural_explanation <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ,
    CHECK (
        (status = 'pending'
            AND (reviewed_at, corrected_sentence, reviewed_by, natural_sentence) IS NULL)
        OR
        (status = 'reviewed'
            AND (reviewed_at, corrected_sentence, reviewed_by) IS NOT NULL)
    ),
    -- 有說明就要有更自然的說法
    CHECK (NOT (natural_explanation IS NOT NULL AND natural_sentence IS NULL))
);

-- 2026-12-18 加上更自然的說法的說明（開發、測試資料庫都跑過）：
-- ALTER TABLE practices
--   ADD COLUMN natural_explanation text CHECK (natural_explanation <> ''),
--   ADD CHECK (NOT (natural_explanation IS NOT NULL AND natural_sentence IS NULL));
