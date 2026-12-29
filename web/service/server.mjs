// The hosted gate as its own process. nginx serves the pages and passes /api and /mcp on.
import http from 'node:http';
import { createApi } from './api.mjs';
const api = createApi({ dir: process.env.GATE_DATA || './data', trustProxy: process.env.TRUST_PROXY === '1' }), port = Number(process.env.PORT) || 4664;
const server = http.createServer(async (req, res) => { if (!await api.handle(req, res)) res.writeHead(404).end(); });
server.requestTimeout = 20_000; server.headersTimeout = 10_000; server.maxConnections = 400;
server.listen(port, '127.0.0.1', () => console.log(`Gate on 127.0.0.1:${port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { api.stop(); server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 4000).unref(); });
