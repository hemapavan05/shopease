CREATE SCHEMA IF NOT EXISTS users;
CREATE TABLE IF NOT EXISTS users.accounts (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
