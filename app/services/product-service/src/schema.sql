CREATE SCHEMA IF NOT EXISTS catalog;
CREATE TABLE IF NOT EXISTS catalog.products (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  stock       INTEGER NOT NULL CHECK (stock >= 0)
);
INSERT INTO catalog.products (name, description, price_cents, stock) VALUES
  ('Wireless Mouse',      'Silent-click 2.4 GHz mouse',          79900, 120),
  ('Mechanical Keyboard', 'Compact keyboard, brown switches',   349900,  60),
  ('USB-C Hub',           '7-in-1 hub with HDMI',               219900,  80),
  ('Laptop Stand',        'Adjustable aluminium stand',         149900,  75),
  ('Headphones',          'Over-ear, noise cancelling',         599900,  40),
  ('Webcam',              '1080p with dual microphones',        249900,  55),
  ('Water Bottle',        'Insulated steel, 750 ml',             69900, 200),
  ('Backpack',            'Water resistant, fits 15" laptop',   189900,  90)
ON CONFLICT (name) DO NOTHING;
