CREATE TABLE demo_ai_usages (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    kind VARCHAR(255) NOT NULL CHECK(kind IN('fill','grade')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX demo_ai_usages_user_id_kind_idx ON demo_ai_usages(user_id,kind);