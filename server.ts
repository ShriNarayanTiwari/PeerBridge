import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApp } from './src/app.ts';
import { ensureDatabaseSeeded } from './src/db/seed-data.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT || 3000);

  const distPath = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const hasBuiltDist = fs.existsSync(distIndexPath);
  const isDevScript = process.env.npm_lifecycle_event === 'dev';
  const useStaticDist = hasBuiltDist && !isDevScript;

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PeerBridge server listening on http://0.0.0.0:${port}`);
    void ensureDatabaseSeeded().catch((err) => {
      console.error('Background database seed check failed:', err);
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start PeerBridge server:', err);
  process.exit(1);
});
