-- AI 補字的快取，所有人共用。改了給 AI 的指示或回傳格式之後，要手動清空：TRUNCATE ai_fills;
CREATE TABLE ai_fills (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word VARCHAR(255) NOT NULL CHECK (word <> ''),
    language VARCHAR(255) NOT NULL CHECK (language IN ('en','ja')),
    type VARCHAR(255) NOT NULL CHECK (type IN ('word','phrase','grammar')),
    result JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (word, language, type)
);
