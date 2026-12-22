import fs from 'node:fs';
import client from 'prom-client';
import { createApp, createPool, migrate, start, httpError } from './common.js';
import { requireAuth } from './auth.js';
import { totalCents } from './total.js';

const pool = createPool();
const { app, registry } = createApp('order-service', pool);
const PRODUCTS = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3001';
const placed = new client.Counter({ name: 'orders_placed_total', help: 'Orders placed', registers: [registry] });
const columns = 'id, total_cents AS "totalCents", items, created_at AS "createdAt"';

const callProducts = (path, items) =>
  fetch(`${PRODUCTS}/internal/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
    signal: AbortSignal.timeout(5000),
  });

app.post('/api/orders', requireAuth, async (req, res) => {
  const reply = await callProducts('reserve', req.body?.items);
  const data = await reply.json();
  if (!reply.ok) throw httpError(reply.status, data.error);
  try {
    const { rows } = await pool.query(
      `INSERT INTO orders.orders (user_id, total_cents, items) VALUES ($1, $2, $3) RETURNING ${columns}`,
      [Number(req.user.sub), totalCents(data.items), JSON.stringify(data.items)],
    );
    placed.inc();
    res.status(201).json(rows[0]);
  } catch (err) {
    // Give the stock back if the order could not be saved.
    await callProducts('release', data.items).catch((e) => console.error('stock release failed', e, data.items));
    throw err;
  }
});

app.get('/api/orders', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${columns} FROM orders.orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [Number(req.user.sub)],
  );
  res.json(rows);
});

await migrate(pool, fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'), 1003);
start(app, pool, 'order-service');
