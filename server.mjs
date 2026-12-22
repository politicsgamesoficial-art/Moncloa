import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ACCOUNT_CONFIG, SUPABASE_SDK_URL } from './src/account.js';

const accountScript = ACCOUNT_CONFIG ? ` ${SUPABASE_SDK_URL}` : '';
const accountOrigin = ACCOUNT_CONFIG ? ` ${ACCOUNT_CONFIG.url}` : '';
const policy = `default-src 'self'; script-src 'self'${accountScript}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'${accountOrigin}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`;
const root = new URL('./', import.meta.url);
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/src/app.js', ['src/app.js', 'text/javascript; charset=utf-8']],
  ['/src/account.js', ['src/account.js', 'text/javascript; charset=utf-8']],
  ['/src/account-config.js', ['src/account-config.js', 'text/javascript; charset=utf-8']],
  ['/src/engine.js', ['src/engine.js', 'text/javascript; charset=utf-8']],
  ['/src/cabinet.js', ['src/cabinet.js', 'text/javascript; charset=utf-8']],
  ['/src/economy.js', ['src/economy.js', 'text/javascript; charset=utf-8']],
  ['/src/scandals.js', ['src/scandals.js', 'text/javascript; charset=utf-8']],
  ['/src/content.js', ['src/content.js', 'text/javascript; charset=utf-8']],
  ['/src/spain-data.js', ['src/spain-data.js', 'text/javascript; charset=utf-8']],
  ['/src/questions.js', ['src/questions.js', 'text/javascript; charset=utf-8']],
  ['/src/policy-timing.js', ['src/policy-timing.js', 'text/javascript; charset=utf-8']],
  ['/src/party-proposals.js', ['src/party-proposals.js', 'text/javascript; charset=utf-8']],
  ['/src/politics.js', ['src/politics.js', 'text/javascript; charset=utf-8']],
  ['/src/geography.js', ['src/geography.js', 'text/javascript; charset=utf-8']],
  ['/src/spain-geometry.js', ['src/spain-geometry.js', 'text/javascript; charset=utf-8']],
  ['/src/charts.js', ['src/charts.js', 'text/javascript; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
]);
const port = Number(process.env.PORT || 4173);
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  const asset = files.get(path);
  if (!asset || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404); res.end('No encontrado'); return; }
  try {
    const data = await readFile(new URL(asset[0], root));
    res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': policy });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    console.error(`No se puede servir ${fileURLToPath(new URL(asset[0], root))}: ${error.message}`);
    res.writeHead(500); res.end('No se pudo cargar el archivo.');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`La Moncloa · http://localhost:${port}`));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
