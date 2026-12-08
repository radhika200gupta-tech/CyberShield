import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import threatRoutes from './routes/threatRoutes.js';

const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '.env');
dotenv.config({ path: envPath, quiet: true });
dotenv.config({ quiet: true });
export const app = express();
app.use(cors());
app.use(express.json({ limit: '16kb' }));
app.use('/api', threatRoutes);
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => console.log(`CyberShield Threat API listening on http://localhost:${port}`));
}
