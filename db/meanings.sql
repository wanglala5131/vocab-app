CREATE TABLE meanings (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word_id INT NOT NULL REFERENCES words(id) ON DELETE CASCADE, 
    part_of_speech VARCHAR(255),
    definition TEXT NOT NULL CHECK(definition <> ''),
    translation VARCHAR(255),
    synonyms VARCHAR(255),
    antonyms VARCHAR(255),
    is_pinned BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INSERT INTO meanings (word_id,part_of_speech,definition,translation,synonyms,antonyms) VALUES
--     (999,'N','rain','雨','無','不給預設');

-- UPDATE meanings SET definition = 'rainy weather' WHERE id = 4;