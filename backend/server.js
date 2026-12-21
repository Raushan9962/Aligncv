import { createApp } from './src/server.js';

const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || '127.0.0.1';
const app = createApp();

app.listen(port, host, () => {
  console.log(`AlignCV Express.js API listening at http://${host}:${port}`);
});
