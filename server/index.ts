import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initializeDatabase } from './db.ts';
import { seedDatabase } from './seed.ts';
import { apiRouter } from './routes.ts';

initializeDatabase();
seedDatabase();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'acadpulse-api', timestamp: new Date().toISOString() });
});

app.use('/api', apiRouter);

// Serve built SPA in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`AcadPulse API server running on http://localhost:${PORT}`);
});
