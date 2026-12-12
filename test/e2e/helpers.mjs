import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const DIST_WEB = path.join(process.cwd(), 'dist', 'web');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

export function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0] || '/';
      const safe = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let file = path.join(DIST_WEB, safe === '/' ? 'index.html' : safe);
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        file = path.join(file, 'index.html');
      }
      if (!fs.existsSync(file)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${addr.port}`,
        origin: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

export async function launchTestBrowser() {
  return chromium.launch({ headless: true });
}

export function trackNetworkAndErrors(page, allowedOrigin) {
  const externalRequests = [];
  const pageErrors = [];

  page.on('request', (req) => {
    const u = req.url();
    if (
      u.startsWith('data:') ||
      u.startsWith('blob:') ||
      u.startsWith('file://') ||
      (allowedOrigin && u.startsWith(allowedOrigin))
    ) {
      return;
    }
    externalRequests.push(u);
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  return { externalRequests, pageErrors };
}
