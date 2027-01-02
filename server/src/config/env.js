import dotenv from 'dotenv';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseCsvList(raw, fallback = []) {
  if (!raw || typeof raw !== 'string') return fallback;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST),
  port: Number(process.env.PORT || 5050),
  instanceId: process.env.INSTANCE_ID || os.hostname(),
  strictProdSecrets: process.env.STRICT_PROD_SECRETS === 'true',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  apiPrefix: process.env.API_PREFIX || '/api/v1',

  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/veylo',
  useMemoryDb: process.env.USE_MEMORY_DB === 'true',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',

  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ||
    'veylo_dev_access_secret_change_in_production_64chars_minimum_key',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ||
    'veylo_dev_refresh_secret_change_in_production_64chars_minimum_key',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  identityHashPepper:
    process.env.IDENTITY_HASH_PEPPER ||
    'veylo_dev_identity_pepper_change_in_production_never_expose',
  cookieSecure: process.env.COOKIE_SECURE === 'true',

  sumsub: {
    appToken: process.env.SUMSUB_APP_TOKEN || '',
    secretKey: process.env.SUMSUB_SECRET_KEY || '',
    webhookSecret: process.env.SUMSUB_WEBHOOK_SECRET || 'veylo_dev_sumsub_webhook_secret',
    levelName: process.env.SUMSUB_LEVEL_NAME || 'basic-kyc-level',
    baseUrl: process.env.SUMSUB_BASE_URL || 'https://api.sumsub.com',
  },

  storageProvider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  s3: {
    endpoint: process.env.S3_ENDPOINT || '',
    region: process.env.S3_REGION || 'us-east-1',
    bucket: process.env.S3_BUCKET || '',
    accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    publicBaseUrl: process.env.S3_PUBLIC_BASE_URL || '',
  },
  ai: {
    provider: (process.env.AI_PROVIDER || 'local').toLowerCase(),
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',
    baseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
  },

  providers: {
    email: (process.env.EMAIL_PROVIDER || 'console').toLowerCase(),
    sms: (process.env.SMS_PROVIDER || 'console').toLowerCase(),
    push: (process.env.PUSH_PROVIDER || 'console').toLowerCase(),
    ai: (process.env.AI_PROVIDER || 'local').toLowerCase(),
    payment: (process.env.PAYMENT_PROVIDER || 'mock').toLowerCase(),
  },

  payments: {
    provider: (process.env.PAYMENT_PROVIDER || 'mock').toLowerCase(),
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    moyasarSecretKey: process.env.MOYASAR_SECRET_KEY || '',
    tapSecretKey: process.env.TAP_SECRET_KEY || '',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || 'veylo_dev_payment_webhook_secret',
    platformFeeRate: Number(process.env.PLATFORM_FEE_RATE || 0.10),
  },

  delivery: {
    email: {
      provider: (process.env.EMAIL_PROVIDER || 'console').toLowerCase(),
      apiKey: process.env.EMAIL_API_KEY || process.env.RESEND_API_KEY || '',
      from: process.env.EMAIL_FROM || 'VEYLO <no-reply@veylo.app>',
    },
    sms: {
      provider: (process.env.SMS_PROVIDER || 'console').toLowerCase(),
      accountSid: process.env.TWILIO_ACCOUNT_SID || '',
      authToken: process.env.TWILIO_AUTH_TOKEN || '',
      fromNumber: process.env.TWILIO_FROM_NUMBER || '',
    },
    push: {
      provider: (process.env.PUSH_PROVIDER || 'console').toLowerCase(),
      vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
      vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
      vapidSubject: process.env.VAPID_SUBJECT || 'mailto:security@veylo.app',
    },
  },

  features: {
    payments: process.env.FEATURE_PAYMENTS === 'true',
    webrtcCalls: process.env.FEATURE_WEBRTC_CALLS !== 'false',
    aiTranslation: process.env.FEATURE_AI_TRANSLATION !== 'false',
    e2eeMessaging: process.env.FEATURE_E2EE_MESSAGING !== 'false',
    marketplace: process.env.FEATURE_MARKETPLACE !== 'false',
    knowledgeRooms: process.env.FEATURE_KNOWLEDGE_ROOMS !== 'false',
  },

  webrtc: {
    stunUrls: parseCsvList(
      process.env.STUN_URLS,
      ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']
    ),
    turnUrls: parseCsvList(process.env.TURN_URLS, []),
    turnSharedSecret: process.env.TURN_SHARED_SECRET || '',
    turnUsername: process.env.TURN_USERNAME || '',
    turnCredential: process.env.TURN_CREDENTIAL || '',
    turnTtlSeconds: Number(process.env.TURN_CREDENTIAL_TTL_SECONDS || 43200),
  },
};

/**
 * Checks production secret hygiene so default dev secrets never silently ship live.
 */
export function validateProductionEnv(targetEnv = env) {
  const warnings = [];
  if (targetEnv.isProd) {
    if (String(targetEnv.jwtAccessSecret).includes('veylo_dev_')) {
      warnings.push('JWT_ACCESS_SECRET is using the default development secret');
    }
    if (String(targetEnv.jwtRefreshSecret).includes('veylo_dev_')) {
      warnings.push('JWT_REFRESH_SECRET is using the default development secret');
    }
    if (String(targetEnv.identityHashPepper).includes('veylo_dev_')) {
      warnings.push('IDENTITY_HASH_PEPPER is using the default development pepper');
    }
    if (String(targetEnv.sumsub?.webhookSecret).includes('veylo_dev_')) {
      warnings.push('SUMSUB_WEBHOOK_SECRET is using the default development secret');
    }
  }
  if (warnings.length > 0 && targetEnv.strictProdSecrets) {
    throw new Error(`Unsafe production environment configuration:\n- ${warnings.join('\n- ')}`);
  }
  return { ok: warnings.length === 0, warnings };
}

/**
 * Returns non-secret third-party integration readiness metadata for /health and Admin Overview.
 */
export function getProvidersStatus() {
  const sumsubConfigured = Boolean(env.sumsub.appToken && env.sumsub.secretKey);
  const cloudinaryConfigured = Boolean(
    env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
  );
  const s3Configured = Boolean(
    env.s3.endpoint && env.s3.bucket && env.s3.accessKeyId && env.s3.secretAccessKey
  );

  let activeStorage = 'local';
  let storageConfigured = false;
  if (env.storageProvider === 'cloudinary' && cloudinaryConfigured) {
    activeStorage = 'cloudinary';
    storageConfigured = true;
  } else if (env.storageProvider === 's3' && s3Configured) {
    activeStorage = 's3';
    storageConfigured = true;
  }

  const aiConfigured = env.ai.provider !== 'local' && Boolean(env.ai.apiKey);
  const emailConfigured =
    env.delivery.email.provider !== 'console' && Boolean(env.delivery.email.apiKey);
  const smsConfigured =
    env.delivery.sms.provider === 'twilio' &&
    Boolean(
      env.delivery.sms.accountSid &&
        env.delivery.sms.authToken &&
        env.delivery.sms.fromNumber
    );
  const pushConfigured =
    env.delivery.push.provider === 'webpush' &&
    Boolean(env.delivery.push.vapidPublicKey && env.delivery.push.vapidPrivateKey);

  return {
    sumsub: {
      provider: 'sumsub',
      mode: sumsubConfigured ? 'live' : 'sandbox',
      configured: sumsubConfigured,
      levelName: env.sumsub.levelName,
    },
    storage: {
      provider: activeStorage,
      requestedProvider: env.storageProvider,
      mode: storageConfigured ? 'live' : 'local',
      configured: storageConfigured,
    },
    ai: {
      provider: env.ai.provider,
      mode: aiConfigured ? 'live' : 'local-fallback',
      configured: aiConfigured,
    },
    delivery: {
      email: env.providers.email,
      sms: env.providers.sms,
      push: env.providers.push,
    },
    deliveryDetails: {
      email: {
        provider: env.delivery.email.provider,
        mode: emailConfigured ? 'live' : 'console',
        configured: emailConfigured,
      },
      sms: {
        provider: env.delivery.sms.provider,
        mode: smsConfigured ? 'live' : 'console',
        configured: smsConfigured,
      },
      push: {
        provider: env.delivery.push.provider,
        mode: pushConfigured ? 'live' : 'console',
        configured: pushConfigured,
      },
    },
    payments: {
      provider: env.payments.provider,
      enabled: env.features.payments,
      configured: Boolean(
        (env.payments.provider === 'stripe' && env.payments.stripeSecretKey) ||
          (env.payments.provider === 'moyasar' && env.payments.moyasarSecretKey) ||
          (env.payments.provider === 'tap' && env.payments.tapSecretKey)
      ),
      mode:
        env.features.payments &&
        ((env.payments.provider === 'stripe' && env.payments.stripeSecretKey) ||
          (env.payments.provider === 'moyasar' && env.payments.moyasarSecretKey) ||
          (env.payments.provider === 'tap' && env.payments.tapSecretKey))
          ? 'live'
          : 'sandbox',
      platformFeeRate: env.payments.platformFeeRate,
      supportedCurrencies: ['USD', 'SAR', 'AED', 'EGP', 'EUR', 'GBP'],
    },
    webrtc: {
      mode:
        env.webrtc.turnUrls.length > 0 &&
        (env.webrtc.turnSharedSecret || (env.webrtc.turnUsername && env.webrtc.turnCredential))
          ? 'turn+stun'
          : 'stun-only',
      turnConfigured: Boolean(
        env.webrtc.turnUrls.length > 0 &&
          (env.webrtc.turnSharedSecret || (env.webrtc.turnUsername && env.webrtc.turnCredential))
      ),
      ephemeralAuth: Boolean(env.webrtc.turnUrls.length > 0 && env.webrtc.turnSharedSecret),
      stunCount: env.webrtc.stunUrls.length,
      turnCount: env.webrtc.turnUrls.length,
    },
  };
}
