import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { env, getProvidersStatus } from './config/env.js';
import { getDatabaseHealth } from './config/database.js';
import { getRedisHealth } from './config/redis.js';
import { getFeatureFlags } from './config/featureFlags.js';
import { sanitizeRequest } from './middleware/validate.middleware.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  getRateLimitStoreMode,
} from './middleware/rateLimit.middleware.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

import authRoutes from './modules/auth/auth.routes.js';
import identityRoutes from './modules/identity/identity.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import postsRoutes from './modules/posts/posts.routes.js';
import feedRoutes from './modules/feed/feed.routes.js';
import storiesRoutes from './modules/stories/stories.routes.js';
import reelsRoutes from './modules/reels/reels.routes.js';
import messagingRoutes from './modules/messaging/messaging.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import circlesRoutes from './modules/circles/circles.routes.js';
import groupsRoutes from './modules/groups/groups.routes.js';
import knowledgeRoutes from './modules/knowledge/knowledge.routes.js';
import eventsRoutes from './modules/events/events.routes.js';
import exploreRoutes from './modules/explore/explore.routes.js';
import commerceRoutes from './modules/commerce/commerce.routes.js';
import wellbeingRoutes from './modules/wellbeing/wellbeing.routes.js';
import privacyRoutes from './modules/privacy/privacy.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import shareRoutes from './modules/share/share.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(cookieParser());

  // Capture raw body for HMAC webhook signature verification
  app.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  if (!env.isTest) {
    app.use(createApiRateLimiter());
    const authLimiter = createAuthRateLimiter();
    app.use(`${env.apiPrefix}/auth/login`, authLimiter);
    app.use(`${env.apiPrefix}/auth/register`, authLimiter);
    app.use(`${env.apiPrefix}/auth/forgot-password`, authLimiter);
    app.use(`${env.apiPrefix}/auth/phone/request-otp`, authLimiter);
  }

  // Skip XSS sanitization on signed webhook payloads so HMAC stays intact
  app.use((req, res, next) => {
    if (req.path.includes('/webhooks/')) return next();
    return sanitizeRequest(req, res, next);
  });

  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));
  app.use('/share', shareRoutes);

  // Liveness & Readiness Orchestration Probes
  app.get('/health/live', (_req, res) => {
    res.json({ status: 'alive', instanceId: env.instanceId });
  });

  app.get('/health/ready', (_req, res) => {
    const db = getDatabaseHealth();
    const ready = db.status === 'connected';
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      instanceId: env.instanceId,
      database: db,
    });
  });

  // Health & Platform Metadata
  app.get('/health', (_req, res) => {
    const redisHealth = getRedisHealth();
    res.json({
      status: 'ok',
      service: 'veylo-api',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      database: getDatabaseHealth(),
      redis: redisHealth,
      scaling: {
        instanceId: env.instanceId,
        socketAdapter: redisHealth.socketAdapter,
        rateLimitStore: getRateLimitStoreMode(),
      },
      features: getFeatureFlags(),
      providers: getProvidersStatus(),
    });
  });

  const api = env.apiPrefix;
  app.use(`${api}/auth`, authRoutes);
  app.use(`${api}/identity`, identityRoutes);
  app.use(`${api}/users`, usersRoutes);
  app.use(`${api}/posts`, postsRoutes);
  app.use(`${api}/feed`, feedRoutes);
  app.use(`${api}/stories`, storiesRoutes);
  app.use(`${api}/reels`, reelsRoutes);
  app.use(`${api}/messaging`, messagingRoutes);
  app.use(`${api}/notifications`, notificationsRoutes);
  app.use(`${api}/circles`, circlesRoutes);
  app.use(`${api}/groups`, groupsRoutes);
  app.use(`${api}/knowledge`, knowledgeRoutes);
  app.use(`${api}/events`, eventsRoutes);
  app.use(`${api}/explore`, exploreRoutes);
  app.use(`${api}/commerce`, commerceRoutes);
  app.use(`${api}/wellbeing`, wellbeingRoutes);
  app.use(`${api}/privacy`, privacyRoutes);
  app.use(`${api}/admin`, adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
