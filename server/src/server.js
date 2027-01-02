import http from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { env, validateProductionEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import {
  initRedis,
  createSocketAdapterClients,
  setSocketAdapterMode,
  closeRedis,
} from './config/redis.js';
import { initMediaQueue, closeMediaQueue } from './jobs/media.queue.js';
import { initSockets } from './sockets/index.js';
import { createApp } from './app.js';
import { seedIfEmpty } from './seed/seed.js';
import { User } from './models/index.js';

let isShuttingDown = false;

async function bootstrap() {
  const envCheck = validateProductionEnv();
  if (!envCheck.ok) {
    logger.warn({ warnings: envCheck.warnings }, 'Production secret warnings detected');
  }

  await connectDatabase();
  await User.init();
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

  const adapterClients = await createSocketAdapterClients();
  if (adapterClients) {
    io.adapter(createAdapter(adapterClients.pubClient, adapterClients.subClient));
    setSocketAdapterMode('redis');
    logger.info('Socket.IO Redis adapter enabled for horizontal scaling');
  } else {
    setSocketAdapterMode('memory');
  }

  app.set('io', io);
  initSockets(io);

  httpServer.listen(env.port, () => {
    logger.info(
      { port: env.port, api: env.apiPrefix, instanceId: env.instanceId },
      'VEYLO API server listening'
    );
  });

  const shutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info({ signal }, 'Gracefully shutting down VEYLO API server...');
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    await closeMediaQueue();
    await closeRedis();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal error starting VEYLO server');
  process.exit(1);
});
