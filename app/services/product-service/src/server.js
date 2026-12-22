import fs from 'node:fs';
import { createApp, createPool, migrate, start, httpError } from './common.js';
import { normalizeItems } from './validate.js';

const pool = createPool();
const { app } = createApp('product-service', pool);
const columns = 'id, name, description, price_cents AS "priceCents", stock';

app.get('/api/products', async (_req, res) => {
  const { rows } = await pool.query(`SELECT ${columns} FROM catalog.products ORDER BY id`);
  res.json(rows);
});

app.get('/api/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw httpError(400, 'invalid id');
  const { rows } = await pool.query(`SELECT ${columns} FROM catalog.products WHERE id = $1`, [id]);
  if (!rows.length) throw httpError(404, 'product not found');
  res.json(rows[0]);
});

// /internal/* is not routed by the ingress; only other pods can call it.
async function inTransaction(work) {
  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    const result = await work(conn);
    await conn.query('COMMIT');
    return result;
  } catch (err) {
    await conn.query('ROLLBACK');
    throw err;
  } finally {
    conn.release();
  }
}

app.post('/internal/reserve', async (req, res) => {
  const items = normalizeItems(req.body?.items);
  if (!items) throw httpError(400, 'invalid items');
  const lines = await inTransaction(async (conn) => {
    const out = [];
    for (const { productId, quantity } of items) {
      const { rows } = await conn.query(
        `UPDATE catalog.products SET stock = stock - $1 WHERE id = $2 AND stock >= $1
         RETURNING id AS "productId", name, price_cents AS "priceCents"`,
        [quantity, productId],
      );
      if (!rows.length) throw httpError(409, `product ${productId} is unavailable in that quantity`);
      out.push({ ...rows[0], quantity });
    }
    return out;
  });
  res.json({ items: lines });
});

app.post('/internal/release', async (req, res) => {
  const items = normalizeItems(req.body?.items);
  if (!items) throw httpError(400, 'invalid items');
  await inTransaction(async (conn) => {
    for (const { productId, quantity } of items) {
      await conn.query('UPDATE catalog.products SET stock = stock + $1 WHERE id = $2', [quantity, productId]);
    }
  });
  res.status(204).end();
});

await migrate(pool, fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'), 1001);
start(app, pool, 'product-service');
