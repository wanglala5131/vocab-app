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


-- INSERT INTO words(word, language,user_id,reading,pitch_accent,jlpt_level,notes) VALUES
--   ('水', 'ja',5,'みず',0,'N5','water') ;

--   DELETE FROM users WHERE id=4;

-- ALTER TABLE words ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- SELECT * FROM words ORDER BY created_at DESC, id DESC;

-- ALTER TABLE words ADD COLUMN type VARCHAR(255) NOT NULL CHECK (type IN ('word','phrase','grammar')) DEFAULT 'word';