import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { getRedisClient } from '../config/redis.js';

let activeStoreMode = 'memory';

export function getRateLimitStoreMode() {
  return getRedisClient() ? 'redis' : activeStoreMode;
}

/**
 * Hybrid express-rate-limit store that shares counters across horizontal Node
 * replicas via Redis when available, and falls back to a bounded in-memory Map
 * when running locally without Redis or in unit tests.
 */
export function createHybridRateLimitStore(prefix = 'rl:api') {
  const memoryBuckets = new Map();
  let windowMs = 15 * 60 * 1000;

  function cleanExpiredMemory() {
    if (memoryBuckets.size < 5000) return;
    const now = Date.now();
    for (const [k, entry] of memoryBuckets.entries()) {
      if (entry.resetTime <= now) memoryBuckets.delete(k);
    }
  }

  return {
    prefix,
    localKeys: false,
    init(options) {
      windowMs = options.windowMs || windowMs;
    },
    async increment(key) {
      const redis = getRedisClient();
      const fullKey = `${prefix}:${key}`;

      if (redis) {
        try {
          const totalHits = await redis.incr(fullKey);
          let pttl = await redis.pttl(fullKey);
          if (totalHits === 1 || pttl < 0) {
            await redis.pexpire(fullKey, windowMs);
            pttl = windowMs;
          }
          activeStoreMode = 'redis';
          return {
            totalHits,
            resetTime: new Date(Date.now() + pttl),
          };
        } catch {
          // Fall through cleanly to memory store on transient Redis error
        }
      }

      activeStoreMode = 'memory';
      cleanExpiredMemory();
      const now = Date.now();
      let entry = memoryBuckets.get(fullKey);
      if (!entry || entry.resetTime <= now) {
        entry = { totalHits: 0, resetTime: now + windowMs };
      }
      entry.totalHits += 1;
      memoryBuckets.set(fullKey, entry);
      return {
        totalHits: entry.totalHits,
        resetTime: new Date(entry.resetTime),
      };
    },
    async decrement(key) {
      const redis = getRedisClient();
      const fullKey = `${prefix}:${key}`;
      if (redis) {
        try {
          const val = await redis.decr(fullKey);
          if (val <= 0) await redis.del(fullKey);
          return;
        } catch {
          // Fallback to memory
        }
      }
      const entry = memoryBuckets.get(fullKey);
      if (entry && entry.totalHits > 0) {
        entry.totalHits -= 1;
      }
    },
    async resetKey(key) {
      const redis = getRedisClient();
      const fullKey = `${prefix}:${key}`;
      if (redis) {
        try {
          await redis.del(fullKey);
        } catch {
          // Ignore
        }
      }
      memoryBuckets.delete(fullKey);
    },
  };
}

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    store: createHybridRateLimitStore('veylo:rl:api'),
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    },
  });
}

export function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    store: createHybridRateLimitStore('veylo:rl:auth'),
    message: {
      success: false,
      error: {
        code: 'AUTH_RATE_LIMITED',
        message: 'Too many authentication attempts. Please wait a few minutes and try again.',
      },
    },
  });
}
