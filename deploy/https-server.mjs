// Local front for the storefront: HTTPS on 8443 (default) and plain HTTP on 8085 (--http).
// Browsers only allow camera access (getUserMedia) on secure origins, so phones on the LAN
// need HTTPS. This server serves the deployed static build (deploy/iis) and reverse-proxies
// /api and /images to the backend on 127.0.0.1:9001, rewriting absolute backend URLs.
// The production build uses same-origin relative /api URLs, so plain HTTP also needs this proxy.
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const HTTP_ONLY = process.argv.includes('--http') || process.env.MSN_HTTP === '1';
const PROTOCOL = HTTP_ONLY ? 'http' : 'https';
const PORT = Number(
  process.env.MSN_PORT || (HTTP_ONLY ? process.env.MSN_HTTP_PORT || 8085 : process.env.MSN_HTTPS_PORT || 8443)
);
const ROOT = path.join(here, 'iis');
const CERTS = path.join(here, 'certs');
const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = Number(process.env.MSN_BACKEND_PORT || 9001);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.binarypb': 'application/octet-stream',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf'
};

function readCert(name) {
  return fs.readFileSync(path.join(CERTS, name));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store'
  });
  res.end(body);
}

function proxyToBackend(req, res, externalOrigin) {
  const isApi = req.url.startsWith('/api');
  const headers = { ...req.headers, host: `${BACKEND_HOST}:${BACKEND_PORT}` };
  delete headers['accept-encoding'];
  headers['x-forwarded-proto'] = PROTOCOL;
  headers['x-forwarded-host'] = req.headers.host || '';

  const upstream = http.request(
    { host: BACKEND_HOST, port: BACKEND_PORT, method: req.method, path: req.url, headers },
    (up) => {
      const type = String(up.headers['content-type'] || '');
      const rewrite = isApi && /json|javascript|text\//i.test(type);
      if (!rewrite) {
        const outHeaders = { ...up.headers };
        delete outHeaders['transfer-encoding'];
        res.writeHead(up.statusCode || 502, outHeaders);
        up.pipe(res);
        return;
      }
      const chunks = [];
      up.on('data', (chunk) => chunks.push(chunk));
      up.on('end', () => {
        let text = Buffer.concat(chunks).toString('utf8');
        const backendUrl = /http:\/\/(?:localhost|127\.0\.0\.1|\[[^\]]+\]|[A-Za-z0-9.-]+):(?:\d+)\b/g;
        text = text.replace(backendUrl, externalOrigin);
        const body = Buffer.from(text, 'utf8');
        const outHeaders = { ...up.headers };
        delete outHeaders['transfer-encoding'];
        delete outHeaders['content-encoding'];
        outHeaders['content-length'] = String(body.length);
        outHeaders['cache-control'] = 'no-store';
        res.writeHead(up.statusCode || 502, outHeaders);
        res.end(body);
      });
    }
  );
  upstream.on('error', () => {
    if (!res.headersSent) sendJson(res, 502, { statusCode: 502, message: 'Backend is not reachable on port ' + BACKEND_PORT });
    else res.end();
  });
  req.pipe(upstream);
}

function serveFile(res, file, req) {
  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  const hashed = /-[A-Z0-9]{8}\.(js|css|woff2?|ttf)$/i.test(path.basename(file));
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': stat.size,
    'x-content-type-options': 'nosniff',
    'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache'
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(file).pipe(res);
}

function handler(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `${PROTOCOL}://local`).pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }

  const externalOrigin = `${PROTOCOL}://${req.headers.host || 'localhost:' + PORT}`;

  if (pathname === '/msn-optic-ca.crt' || pathname === '/msn-optic-ca.pem') {
    const body = readCert('ca.crt');
    res.writeHead(200, {
      'content-type': 'application/x-x509-ca-cert',
      'content-disposition': 'attachment; filename="msn-optic-ca.crt"',
      'content-length': body.length,
      'cache-control': 'no-cache'
    });
    res.end(body);
    return;
  }

  if (pathname.startsWith('/api/') || pathname === '/api' || pathname === '/api/' || pathname.startsWith('/images/')) {
    proxyToBackend(req, res, externalOrigin);
    return;
  }

  const rel = pathname.replace(/^\/+/, '');
  const target = path.resolve(ROOT, rel || 'index.html');
  if (!target.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      serveFile(res, target, req);
      return;
    }
    if (!path.extname(pathname)) {
      serveFile(res, path.join(ROOT, 'index.html'), req);
      return;
    }
  } catch {
    // fall through to 404
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

const server = HTTP_ONLY
  ? http.createServer(handler)
  : https.createServer({ key: readCert('server.key'), cert: readCert('server.crt') }, handler);
server.on('error', (err) => {
  console.error(`${PROTOCOL.toUpperCase()} server error:`, err.message);
  process.exit(1);
});
server.listen(PORT, '0.0.0.0', () => {
  console.log(`MSN OPTIC ${PROTOCOL.toUpperCase()} server listening on ${PROTOCOL}://0.0.0.0:${PORT} (serving ${ROOT})`);
});
