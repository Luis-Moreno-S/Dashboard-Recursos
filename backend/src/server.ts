import 'dotenv/config';
import cors from 'cors';
import express, { Request, Response } from 'express';
import sql from 'mssql';
import { buildDashboard } from './dashboard.service';

const app = express();
const port = Number(process.env.PORT ?? 3001);
const allowedOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:4200';

app.use(cors({ origin: allowedOrigin }));
app.use(express.json());

let pool: sql.ConnectionPool | null = null;

function getConfig(): sql.config {
  return {
    server: process.env.DB_SERVER ?? '',
    database: process.env.DB_DATABASE ?? '',
    user: process.env.DB_USER ?? '',
    password: process.env.DB_PASSWORD ?? '',
    options: {
      encrypt: (process.env.DB_ENCRYPT ?? 'false').toLowerCase() === 'true',
      trustServerCertificate: (process.env.DB_TRUST_CERT ?? 'true').toLowerCase() === 'true'
    }
  };
}

async function getPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) {
    return pool;
  }
  pool = await new sql.ConnectionPool(getConfig()).connect();
  return pool;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, at: new Date().toISOString() });
});

app.get('/api/dashboard/recursos', async (_req: Request, res: Response) => {
  try {
    const currentPool = await getPool();
    const payload = await buildDashboard(currentPool);
    res.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    res.status(500).json({ message });
  }
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${port}`);
});
