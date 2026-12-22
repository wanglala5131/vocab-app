CREATE TABLE users (
  id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  email VARCHAR(255) NOT NULL UNIQUE CHECK (email <> ''),
  password_hash VARCHAR(255) CHECK(password_hash <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  demo_expires_at TIMESTAMPTZ,
  CONSTRAINT users_password_required_check
    CHECK(NOT(demo_expires_at IS NULL AND password_hash IS NULL))
);

-- 2026-12-22 加 demo 帳號（開發、測試資料庫都跑過）：
-- ALTER TABLE users
--   ADD COLUMN demo_expires_at TIMESTAMPTZ,
--   ALTER COLUMN password_hash DROP NOT NULL,
--   ADD CONSTRAINT users_password_required_check
--     CHECK (NOT (demo_expires_at IS NULL AND password_hash IS NULL));
