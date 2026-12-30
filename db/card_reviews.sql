-- 單字卡的評分，每評一次存一列。一個字在某個模式目前的狀態，就是它最近的一列
CREATE TABLE card_reviews (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word_id INT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
    -- 看字、聽聲音分開記
    mode VARCHAR(255) NOT NULL CHECK (mode IN ('read','listen')),
    rating VARCHAR(255) NOT NULL CHECK (rating IN ('unknown','fuzzy','known')),
    -- 幾天後再出現
    interval_days INT NOT NULL CHECK (interval_days > 0),
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
