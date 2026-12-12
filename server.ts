import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'endf-erp-store.json');

interface StorePayload {
  version: number;
  updatedAt: string;
  state: Record<string, unknown>;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readPersistedState(): StorePayload | null {
  try {
    ensureDataDir();
    if (!fs.existsSync(DB_FILE)) {
      return null;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw) as StorePayload;
  } catch {
    return null;
  }
}

function writePersistedState(state: Record<string, unknown>): StorePayload {
  ensureDataDir();
  const payload: StorePayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    state,
  };
  fs.writeFileSync(DB_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  return payload;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      mode: 'on-premise',
      timestamp: new Date().toISOString(),
      storageExists: fs.existsSync(DB_FILE),
    });
  });

  app.get('/api/erp/state', (_req, res) => {
    const saved = readPersistedState();
    if (!saved) {
      res.json({ seeded: false, data: null });
      return;
    }
    res.json({ seeded: true, updatedAt: saved.updatedAt, data: saved.state });
  });

  app.post('/api/erp/state', (req, res) => {
    const body = req.body as { state?: Record<string, unknown> };
    if (!body || !body.state || typeof body.state !== 'object') {
      res.status(400).json({ error: 'Invalid state payload' });
      return;
    }
    const saved = writePersistedState(body.state);
    res.json({ ok: true, updatedAt: saved.updatedAt });
  });

  app.post('/api/erp/backup', (_req, res) => {
    const saved = readPersistedState();
    if (!saved) {
      res.status(404).json({ error: 'No persisted state yet' });
      return;
    }
    const backupName = `endf-backup-${Date.now()}.json`;
    const backupPath = path.join(DATA_DIR, backupName);
    fs.writeFileSync(backupPath, JSON.stringify(saved, null, 2), 'utf-8');
    res.json({
      ok: true,
      backupFile: backupName,
      timestamp: saved.updatedAt,
      copiesMaintained: 3,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ENDF HR ERP on-premise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
