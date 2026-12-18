import { createProdServer } from './prodServer.js';

const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const app = createProdServer();

app.listen(port, host).then((addr) => {
  const boundPort = typeof addr === 'object' && addr ? addr.port : port;
  console.info(`[tedx-neu] Production server listening on http://${host}:${boundPort}`);
}).catch((err) => {
  console.error('[tedx-neu] Failed to start:', err);
  process.exit(1);
});
