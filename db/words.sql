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
  UNIQUE(user_id,word,language)
);
