import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import './db/index.js';
import { configRoutes } from './routes/config.js';
import { libraryRoutes } from './routes/library.js';
import { playlistRoutes } from './routes/playlists.js';
import { likesAndHistoryRoutes } from './routes/likesAndHistory.js';
import { catalogRoutes } from './routes/catalog.js';
import { spriteRoutes } from './routes/sprites.js';
import { networkRoutes } from './routes/network.js';
import { configService } from './services/configService.js';
import { localScannerService } from './services/localScannerService.js';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: true,
  credentials: true,
});

app.get('/api/health', async () => ({
  status: 'ok',
  service: 'my-spotify-server',
  timestamp: new Date().toISOString(),
}));

await app.register(configRoutes);
await app.register(libraryRoutes);
await app.register(playlistRoutes);
await app.register(likesAndHistoryRoutes);
await app.register(catalogRoutes);
await app.register(spriteRoutes);
await app.register(networkRoutes);

// Optional static serving for standalone Electron desktop production mode
const WEB_DIST = path.resolve(process.cwd(), '../web/dist');
if (process.env.SERVE_STATIC === '1' && fs.existsSync(path.join(WEB_DIST, 'index.html'))) {
  const MIME: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
  };

  app.setNotFoundHandler(async (request, reply) => {
    if (request.url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    const cleanPath = request.url.split('?')[0].replace(/^\/+/, '');
    const candidate = path.resolve(WEB_DIST, cleanPath);
    if (candidate.startsWith(WEB_DIST) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate).toLowerCase();
      reply.header('Content-Type', MIME[ext] ?? 'application/octet-stream');
      return reply.send(fs.createReadStream(candidate));
    }
    reply.header('Content-Type', 'text/html; charset=utf-8');
    return reply.send(fs.createReadStream(path.join(WEB_DIST, 'index.html')));
  });
}

const shutdown = async () => {
  localScannerService.close();
  configService.close();
  await app.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

try {
  await app.listen({ port: PORT, host: HOST });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
