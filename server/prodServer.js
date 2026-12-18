import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRegistrationApi } from './registrationApi.js';
import { createFanpageFeedService } from './fanpageFeed.js';

const HASHED_ASSET_RE = /^\/assets\/.*-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/i;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
}

function sendText(res, statusCode, message, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(message);
}

async function tryStatFile(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() ? stat : null;
  } catch {
    return null;
  }
}

export function createProdServer(options = {}) {
  const distDir = path.resolve(
    options.distDir ?? path.resolve(process.cwd(), 'dist')
  );
  let cachedRealDistDir = null;
  let cachedIndexHtml = null;
  let cachedIndexCheckedAt = 0;
  let cachedIndexMtimeMs = 0;
  const getRealDistDir = async () => {
    if (cachedRealDistDir) return cachedRealDistDir;
    cachedRealDistDir = await fs.realpath(distDir);
    return cachedRealDistDir;
  };
  const getCachedIndexHtml = async (indexPath) => {
    const now = Date.now();
    if (cachedIndexHtml && now - cachedIndexCheckedAt < 5000) {
      return cachedIndexHtml;
    }
    const stat = await fs.stat(indexPath);
    cachedIndexCheckedAt = now;
    if (!cachedIndexHtml || stat.mtimeMs !== cachedIndexMtimeMs) {
      cachedIndexHtml = await fs.readFile(indexPath, 'utf-8');
      cachedIndexMtimeMs = stat.mtimeMs;
    }
    return cachedIndexHtml;
  };
  const registrationApi =
    options.registrationApi ?? createRegistrationApi(options.apiOptions);
  const fanpageFeed = options.fanpageFeed ?? createFanpageFeedService();

  const server = http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(res);

      const handled = await registrationApi.handleRequest(req, res);
      if (handled) return;

      const fanpageHandled = await fanpageFeed.handleRequest(req, res);
      if (fanpageHandled) return;

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
        return;
      }

      const rawUrl = req.url || '/';
      const queryIdx = rawUrl.indexOf('?');
      const rawPathname = queryIdx === -1 ? rawUrl : rawUrl.slice(0, queryIdx);

      let decodedPathname;
      try {
        decodedPathname = decodeURIComponent(rawPathname);
      } catch {
        sendText(res, 400, 'Bad Request');
        return;
      }

      if (decodedPathname.includes('\0') || decodedPathname.includes('\\')) {
        sendText(res, 403, 'Forbidden');
        return;
      }

      const segments = decodedPathname.split('/').filter(Boolean);
      if (segments.some((seg) => seg === '..' || seg === '.')) {
        sendText(res, 403, 'Forbidden');
        return;
      }

      if (decodedPathname.startsWith('/api/')) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Not found' }));
        return;
      }

      const relativePath = segments.length === 0 ? 'index.html' : path.join(...segments);
      const targetPath = path.resolve(distDir, relativePath);

      if (targetPath !== distDir && !targetPath.startsWith(distDir + path.sep)) {
        sendText(res, 403, 'Forbidden');
        return;
      }

      let fileToServe = null;
      const directStat = await tryStatFile(targetPath);
      if (directStat) {
        fileToServe = targetPath;
      } else if (!path.extname(relativePath)) {
        const spaFallback = path.join(distDir, 'index.html');
        const spaStat = await tryStatFile(spaFallback);
        if (spaStat) {
          fileToServe = spaFallback;
        }
      }

      if (!fileToServe) {
        sendText(res, 404, 'Not Found');
        return;
      }

      const realDistDir = await getRealDistDir();
      const realFileToServe = await fs.realpath(fileToServe);
      if (
        realFileToServe !== realDistDir &&
        !realFileToServe.startsWith(realDistDir + path.sep)
      ) {
        sendText(res, 403, 'Forbidden');
        return;
      }

      const ext = path.extname(fileToServe).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      const isHtml = ext === '.html';
      const isHashedAsset = HASHED_ASSET_RE.test(decodedPathname);

      res.statusCode = 200;
      res.setHeader('Content-Type', mimeType);
      if (isHtml) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (isHashedAsset) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (decodedPathname.startsWith('/assets/images/news-post-')) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      }

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      if (isHtml) {
        const lowerPath = decodedPathname.toLowerCase();
        const isLuckyDrawRoute =
          lowerPath.startsWith('/lucky-draw') ||
          lowerPath.startsWith('/quay-so') ||
          lowerPath === '/admin' ||
          lowerPath === '/admin/';

        let html =
          fileToServe === path.join(distDir, 'index.html')
            ? await getCachedIndexHtml(fileToServe)
            : (await fs.readFile(fileToServe)).toString('utf-8');

        // Skip 94KB Fanpage bootstrap injection on /lucky-draw* routes so 700 audience phones download 1.4KB (0.8KB gzip) with 0 CPU stringify!
        if (!isLuckyDrawRoute) {
          try {
            const [updates, insights] = await Promise.all([
              fanpageFeed.getUpdates().catch(() => null),
              fanpageFeed.getInsights().catch(() => null),
            ]);
            const payloadJson = JSON.stringify({ updates, insights }).replace(/</g, '\\u003c');
            const scriptTag = `<script>window.__TEDX_BOOTSTRAP__=${payloadJson};</script>`;
            html = html.includes('</head>')
              ? html.replace('</head>', `${scriptTag}</head>`)
              : `${scriptTag}${html}`;
          } catch {
            // Serve original HTML if bootstrap read fails
          }
        }
        res.end(html);
        return;
      }
      const content = await fs.readFile(fileToServe);
      res.end(content);
    } catch {
      if (!res.headersSent) {
        sendText(res, 500, 'Internal Server Error');
      }
    }
  });

  return {
    server,
    registrationApi,
    listen(port = 4173, host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          resolve(server.address());
        });
      });
    },
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '0.0.0.0';
  const app = createProdServer();

  app.listen(port, host).then((addr) => {
    const boundPort = typeof addr === 'object' && addr ? addr.port : port;
    console.info(`[tedx-neu] Production server listening on http://${host}:${boundPort}`);
  });

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
