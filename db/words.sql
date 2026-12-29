CREATE TABLE words (
  id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  word VARCHAR(255) NOT NULL CHECK(word <> '') ,
  language VARCHAR(255) NOT NULL CHECK (language IN ('en','ja')),
  type VARCHAR(255) NOT NULL CHECK (type IN ('word','phrase','grammar')) DEFAULT 'word',
  phonetic VARCHAR(255),
  reading VARCHAR(255),
  pitch_accent TEXT,
  jlpt_level VARCHAR(255) CHECK (jlpt_level IN ('N1','N2','N3','N4','N5')),
  conjugation VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- 已學會的字不會被單字卡抽到
  is_learned BOOLEAN NOT NULL DEFAULT false,
  UNIQUE(user_id,word,language)
);

-- 2026-12-29 加已學會（開發、測試、Neon 都跑過）：
-- ALTER TABLE words ADD COLUMN is_learned BOOLEAN NOT NULL DEFAULT false;
