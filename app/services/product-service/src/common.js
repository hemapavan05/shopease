// Shared plumbing: database pool, Prometheus metrics, health checks, startup/shutdown.
// Each service keeps its own copy so it can be built and released independently.
import fs from 'node:fs';
import express from 'express';
import pg from 'pg';
import client from 'prom-client';

export function createPool() {
  const ssl = process.env.DB_SSL === 'true'
    ? { ca: fs.readFileSync(process.env.DB_CA_FILE || '/app/rds-ca.pem', 'utf8') }
    : false;
  return new pg.Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'shop',
    user: process.env.DB_USER || 'shop',
    password: process.env.DB_PASSWORD || 'shop',
    max: Number(process.env.DB_POOL_SIZE || 5),
    connectionTimeoutMillis: 3000,
    ssl,
  });
}

export function createApp(service, pool) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));

  const registry = new client.Registry();
  registry.setDefaultLabels({ service });
  client.collectDefaultMetrics({ register: registry });
  const duration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
    registers: [registry],
  });

  app.use((req, res, next) => {
    if (['/metrics', '/healthz', '/readyz'].includes(req.path)) return next();
    const end = duration.startTimer({ method: req.method });
    res.on('finish', () => {
      // Use the route pattern, not the raw URL, to keep label cardinality low.
      const route = req.route ? req.baseUrl + req.route.path : 'unmatched';
      end({ route, status: res.statusCode });
    });
    next();
  });

  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'database unavailable' });
    }
  });
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', registry.contentType);
    res.end(await registry.metrics());
  });
  return { app, registry };
}

// Runs SQL once at startup. The advisory lock stops replicas migrating at the same time.
export async function migrate(pool, sql, lockId) {
  for (let attempt = 1; ; attempt++) {
    let conn;
    try {
      conn = await pool.connect();
      await conn.query('BEGIN');
      await conn.query('SELECT pg_advisory_xact_lock($1)', [lockId]);
      await conn.query(sql);
      await conn.query('COMMIT');
      return;
    } catch (err) {
      if (conn) await conn.query('ROLLBACK').catch(() => {});
      if (attempt >= 30) throw err;
      console.log(`database not ready (attempt ${attempt}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    } finally {
      conn?.release();
    }
  }
}

export function start(app, pool, service) {
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'internal error' : err.message });
  });
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, () => console.log(`${service} listening on ${port}`));
  process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))));
}

export const httpError = (status, message) => Object.assign(new Error(message), { status });
