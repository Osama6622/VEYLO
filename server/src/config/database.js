import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDiskDbPath = path.resolve(__dirname, '../../.data/mongodb');

let memoryServer = null;
let dbMode = 'disconnected'; // 'disconnected' | 'external' | 'disk-fallback' | 'ephemeral-memory'

export async function connectDatabase(overrideUri = null, options = {}) {
  let uri = overrideUri || env.mongoUri;

  if (!overrideUri && (env.useMemoryDb || env.isTest)) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    dbMode = 'ephemeral-memory';
    logger.info({ uri, mode: dbMode }, 'Started in-memory MongoDB server');
    await mongoose.connect(uri);
    return mongoose.connection;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3500,
    });
    dbMode = 'external';
    logger.info({ db: mongoose.connection.name, mode: dbMode }, 'Connected to MongoDB');
    return mongoose.connection;
  } catch (err) {
    if (!env.isProd && !memoryServer) {
      const diskPath = options.diskDbPath || defaultDiskDbPath;
      fs.mkdirSync(diskPath, { recursive: true });
      logger.warn(
        { diskPath },
        'Local MongoDB unreachable; using disk-persisted WiredTiger fallback'
      );
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      try {
        memoryServer = await MongoMemoryServer.create({
          instance: {
            dbPath: diskPath,
            storageEngine: 'wiredTiger',
            dbName: 'veylo',
          },
        });
      } catch (firstErr) {
        const lockFile = path.join(diskPath, 'mongod.lock');
        if (fs.existsSync(lockFile) && fs.statSync(lockFile).size === 0) {
          fs.unlinkSync(lockFile);
          memoryServer = await MongoMemoryServer.create({
            instance: {
              dbPath: diskPath,
              storageEngine: 'wiredTiger',
              dbName: 'veylo',
            },
          });
        } else {
          throw firstErr;
        }
      }
      uri = memoryServer.getUri('veylo');
      await mongoose.connect(uri, { dbName: 'veylo' });
      dbMode = 'disk-fallback';
      logger.info(
        { db: mongoose.connection.name, diskPath, mode: dbMode },
        'Connected to disk-persisted fallback MongoDB'
      );
      return mongoose.connection;
    }
    throw err;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop({ doCleanup: dbMode === 'ephemeral-memory' });
    memoryServer = null;
  }
  dbMode = 'disconnected';
}

export function getDatabaseHealth() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return {
    status: states[mongoose.connection.readyState] || 'unknown',
    mode: dbMode,
    persistent: dbMode === 'external' || dbMode === 'disk-fallback',
    usingMemoryFallback: dbMode === 'ephemeral-memory',
  };
}
