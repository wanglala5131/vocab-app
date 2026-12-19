-- AI 補字的快取，所有人共用。version 跟程式裡的 AI_FILL_VERSION 不一樣就當作沒有快取
CREATE TABLE ai_fills (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    word VARCHAR(255) NOT NULL CHECK (word <> ''),
    language VARCHAR(255) NOT NULL CHECK (language IN ('en','ja')),
    type VARCHAR(255) NOT NULL CHECK (type IN ('word','phrase','grammar')),
    result JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INT NOT NULL DEFAULT 1,
    UNIQUE (word, language, type)
);
