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
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ,
    CHECK (
        (status = 'pending'
            AND (reviewed_at, corrected_sentence, reviewed_by, natural_sentence) IS NULL)
        OR
        (status = 'reviewed'
            AND (reviewed_at, corrected_sentence, reviewed_by) IS NOT NULL)
    )
);
