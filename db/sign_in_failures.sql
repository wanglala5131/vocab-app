CREATE TABLE sign_in_failures (
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX sign_in_failures_email_created_at_idx ON sign_in_failures(email, created_at);
