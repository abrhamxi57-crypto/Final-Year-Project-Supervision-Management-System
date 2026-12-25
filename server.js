import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { apiRouter } from './src/server/routes/index.js';
import { startDailyGovernanceScheduler } from './src/server/services/scheduler.js';

async function listenOnAvailablePort(
  app,
  preferredPort,
  allowFallback
) {
  const maxAttempts = allowFallback ? 20 : 1;

  for (let offset = 0; offset < maxAttempts; offset++) {
    const candidatePort = preferredPort + offset;
    try {
      await new Promise((resolve, reject) => {
        const server = http.createServer(app);
        server.once('listening', () => resolve());
        server.once('error', (err) => {
          server.close();
          reject(err);
        });
        server.listen(candidatePort, '0.0.0.0');
      });
      return candidatePort;
    } catch (err) {
      const code = (err)?.code;
      if (code === 'EADDRINUSE' && allowFallback && offset + 1 < maxAttempts) {
        continue;
      }
      if (code === 'EADDRINUSE') {
        throw new Error(
          `Port ${candidatePort} is already in use by another process. Stop that process or run with PORT=<port> (e.g., PORT=3001 npm run dev).`,
          { cause: err }
        );
      }
      throw err;
    }
  }

  throw new Error(`No available port found near ${preferredPort}.`);
}

async function startServer() {
  const app = express();
  const hasExplicitPort = Boolean(process.env.PORT?.trim());
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';
  let boundPort = PORT;

  app.set('trust proxy', 1);

  // Scoped CORS configuration (never wildcard '*' on authenticated endpoints)
  const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.APP_URL) {
    configuredOrigins.push(process.env.APP_URL.trim());
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        const runtimeLocalOrigins = [
          `http://localhost:${boundPort}`,
          `http://127.0.0.1:${boundPort}`,
        ];
        // Allow same-origin requests (no Origin header) or explicitly allowed origins
        if (
          !origin ||
          configuredOrigins.includes(origin) ||
          runtimeLocalOrigins.includes(origin)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // NFR-05/19: Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // NFR-21: Health readiness endpoint
  app.get('/api/health', async (_req, res) => {
    try {
      const { createPool } = await import('./src/db/index.js');
      await createPool().query('SELECT 1');
      return res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
    } catch {
      return res.status(503).json({ status: 'degraded', database: 'unavailable' });
    }
  });

  // Mount REST API
  app.use('/api', apiRouter);

  // Multer and generic JSON error handler for /api
  app.use('/api', (err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File exceeds the 10 MB maximum upload size limit.' });
    }
    console.error('Unhandled API error:', err);
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  boundPort = await listenOnAvailablePort(app, PORT, !hasExplicitPort && !isProd);
  if (boundPort !== PORT) {
    console.warn(
      `Notice: Port ${PORT} is already in use by another process; using fallback port ${boundPort} instead.`
    );
  }
  console.log(
    `DBU ProjectFlow server listening on http://localhost:${boundPort} (bound to 0.0.0.0:${boundPort})`
  );
  startDailyGovernanceScheduler();
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
