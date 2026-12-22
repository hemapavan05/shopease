CREATE SCHEMA IF NOT EXISTS orders;
CREATE TABLE IF NOT EXISTS orders.orders (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  items       JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders.orders (user_id, created_at DESC);
