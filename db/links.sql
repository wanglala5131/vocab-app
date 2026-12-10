CREATE TABLE links (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word_id INT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK(title <> ''),
    url TEXT NOT NULL CHECK(url <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INSERT INTO links (word_id, title, url) VALUES
--     (2,'連結','https://www.google.com');

-- SELECT word, definition FROM words LEFT OUTER JOIN meanings ON words.id = meanings.word_id;