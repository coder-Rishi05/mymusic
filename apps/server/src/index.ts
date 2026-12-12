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
