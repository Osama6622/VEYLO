import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let memoryServer = null;

export async function connectDatabase(overrideUri = null) {
  let uri = overrideUri || env.mongoUri;

  if (!overrideUri && (env.useMemoryDb || env.isTest)) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    logger.info({ uri }, 'Started in-memory MongoDB server');
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 4000,
    });
    logger.info({ db: mongoose.connection.name }, 'Connected to MongoDB');
  } catch (err) {
    if (!env.isProd && !memoryServer) {
      logger.warn('Local MongoDB unreachable; falling back to mongodb-memory-server for dev');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
      await mongoose.connect(uri);
      logger.info({ db: mongoose.connection.name }, 'Connected to fallback in-memory MongoDB');
    } else {
      throw err;
    }
  }

  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function getDatabaseHealth() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return {
    status: states[mongoose.connection.readyState] || 'unknown',
    usingMemoryFallback: Boolean(memoryServer),
  };
}
