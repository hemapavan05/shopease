import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { createApp, createPool, migrate, start, httpError } from './common.js';
import { sign, requireAuth } from './auth.js';
import { parseCredentials } from './validate.js';

const pool = createPool();
const { app } = createApp('user-service', pool);
const RULES = 'enter a valid email and a password of 8 to 72 characters';

app.post('/api/users/register', async (req, res) => {
  const creds = parseCredentials(req.body);
  if (!creds) throw httpError(400, RULES);
  const hash = await bcrypt.hash(creds.password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users.accounts (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING RETURNING id, email`,
    [creds.email, hash],
  );
  if (!rows.length) throw httpError(409, 'email already registered');
  res.status(201).json({ token: sign(rows[0]), email: rows[0].email });
});

app.post('/api/users/login', async (req, res) => {
  const creds = parseCredentials(req.body);
  if (!creds) throw httpError(400, RULES);
  const { rows } = await pool.query('SELECT * FROM users.accounts WHERE email = $1', [creds.email]);
  if (!rows.length || !(await bcrypt.compare(creds.password, rows[0].password_hash))) {
    throw httpError(401, 'wrong email or password');
  }
  res.json({ token: sign(rows[0]), email: rows[0].email });
});

app.get('/api/users/me', requireAuth, (req, res) => res.json({ id: Number(req.user.sub), email: req.user.email }));

await migrate(pool, fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'), 1002);
start(app, pool, 'user-service');
