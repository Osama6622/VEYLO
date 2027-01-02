import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

const memoryCache = new Map();
let redisClient = null;
let redisReady = false;
let socketAdapterMode = 'memory';
let adapterPubClient = null;
let adapterSubClient = null;

export async function initRedis() {
  if (env.isTest) {
    return null;
  }
  try {
    redisClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: () => null,
    });
    redisClient.on('error', () => {
      redisReady = false;
    });
    await redisClient.connect();
    await redisClient.ping();
    redisReady = true;
    logger.info('Connected to Redis');
    return redisClient;
  } catch {
    redisReady = false;
    if (redisClient) {
      redisClient.disconnect();
      redisClient = null;
    }
    logger.warn('Redis unavailable; using in-memory cache fallback');
    return null;
  }
}

/**
 * BullMQ v5 requires dedicated Redis connections with maxRetriesPerRequest: null.
 */
export function createBullMQConnection() {
  if (!redisReady) return null;
  return new Redis(env.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}

export async function createSocketAdapterClients() {
  if (!redisReady) return null;
  try {
    const pubClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    const subClient = pubClient.duplicate();
    pubClient.on('error', () => {});
    subClient.on('error', () => {});
    await Promise.all([pubClient.connect(), subClient.connect()]);
    await Promise.all([pubClient.ping(), subClient.ping()]);
    adapterPubClient = pubClient;
    adapterSubClient = subClient;
    return { pubClient, subClient };
  } catch (err) {
    logger.warn({ err: err?.message }, 'Socket.IO Redis adapter connection failed; falling back to memory adapter');
    return null;
  }
}

export function setSocketAdapterMode(mode) {
  socketAdapterMode = mode === 'redis' ? 'redis' : 'memory';
}

export async function closeRedis() {
  for (const client of [adapterPubClient, adapterSubClient]) {
    if (client) {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }
  }
  adapterPubClient = null;
  adapterSubClient = null;
  socketAdapterMode = 'memory';

  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
  }
  redisReady = false;
}

export const cache = {
  async get(key) {
    if (redisReady && redisClient) {
      const val = await redisClient.get(key);
      return val ? JSON.parse(val) : null;
    }
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value;
  },

  async set(key, value, ttlSeconds = 60) {
    if (redisReady && redisClient) {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      return;
    }
    memoryCache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  },

  async del(key) {
    if (redisReady && redisClient) {
      await redisClient.del(key);
      return;
    }
    memoryCache.delete(key);
  },
};

export function getRedisHealth() {
  return {
    status: redisReady ? 'connected' : 'memory-fallback',
    socketAdapter: socketAdapterMode,
  };
}

export function getRedisClient() {
  return redisReady ? redisClient : null;
}
