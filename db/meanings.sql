-- embedding 的 vector 型別來自 pgvector，要先開擴充（每個資料庫各一次）。映像檔要用 pgvector/pgvector:pg17
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE meanings (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word_id INT NOT NULL REFERENCES words(id) ON DELETE CASCADE, 
    -- 英日合起來的清單。依單字語言的檢查在後端做（見 api/src/meanings/part-of-speech.ts）
    part_of_speech VARCHAR(255) CHECK (part_of_speech IN ('noun','verb','adjective','adverb','pronoun','preposition','conjunction','interjection','i-adjective','na-adjective','particle','auxiliary-verb','adnominal','other')),
    definition TEXT NOT NULL CHECK(definition <> ''),
    translation VARCHAR(255),
    synonyms VARCHAR(255),
    antonyms VARCHAR(255),
    -- 常見搭配，自由填寫，例如 plants wither, wither away
    collocations TEXT,
    is_pinned BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- 意思的向量（gemini-embedding-001，768 維）。還沒算或算失敗是 NULL
    embedding vector(768)
);

-- INSERT INTO meanings (word_id,part_of_speech,definition,translation,synonyms,antonyms) VALUES
--     (999,'N','rain','雨','無','不給預設');

-- UPDATE meanings SET definition = 'rainy weather' WHERE id = 4;

-- 2026-12-16 詞性改成固定清單（開發、測試資料庫都跑過）：
-- UPDATE meanings SET part_of_speech = 'noun' WHERE part_of_speech = 'N';
-- ALTER TABLE meanings ADD CONSTRAINT meanings_part_of_speech_check CHECK (part_of_speech IN ('noun','verb','adjective','adverb','pronoun','preposition','conjunction','interjection','i-adjective','na-adjective','particle','auxiliary-verb','adnominal','other'));

-- 2026-12-20 加常見搭配（開發、測試資料庫都跑過）：
-- ALTER TABLE meanings ADD COLUMN collocations TEXT;

-- 2026-12-20 加 embedding（開發、測試資料庫都跑過）：
-- CREATE EXTENSION vector;
-- ALTER TABLE meanings ADD COLUMN embedding vector(768);
