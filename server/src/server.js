import http from 'http';
import { Server } from 'socket.io';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase } from './config/database.js';
import { initRedis } from './config/redis.js';
import { initMediaQueue } from './jobs/media.queue.js';
import { initSockets } from './sockets/index.js';
import { createApp } from './app.js';
import { seedIfEmpty } from './seed/seed.js';

async function bootstrap() {
  await connectDatabase();
  await initRedis();
  initMediaQueue();

  // Auto-seed realistic local dev data if DB is fresh (development only)
  if (!env.isProd && !env.isTest) {
    await seedIfEmpty();
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  app.set('io', io);
  initSockets(io);

  httpServer.listen(env.port, () => {
    logger.info({ port: env.port, api: env.apiPrefix }, 'VEYLO API server listening');
  });
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal error starting VEYLO server');
  process.exit(1);
});
