CREATE TABLE users (
  id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  email VARCHAR(255) NOT NULL UNIQUE CHECK (email <> ''),
  password_hash VARCHAR(255) NOT NULL CHECK (password_hash <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INSERT INTO users(email, password_hash) VALUES
--   ('sue.wang2@example.com', 'pass');