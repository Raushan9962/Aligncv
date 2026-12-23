import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const { createApp } = await import('./src/server.js');
const { startDiscoveryScheduler } = await import('./src/services/discoveryService.js');

const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || '127.0.0.1';
const app = createApp();

app.listen(port, host, () => {
  startDiscoveryScheduler();
  console.log(`AlignCV Express.js API listening at http://${host}:${port}`);
});
