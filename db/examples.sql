CREATE TABLE examples (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    meaning_id INT NOT NULL REFERENCES meanings(id) ON DELETE CASCADE,
    sentence TEXT NOT NULL CHECK(sentence <> ''),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INSERT INTO examples (meaning_id,sentence,notes) VALUES
--     (1, '雨が降っている。','測試note');

-- SELECT word, definition,sentence FROM words LEFT JOIN meanings ON words.id = meanings.word_id LEFT JOIN examples ON meanings.id = examples.meaning_id;

