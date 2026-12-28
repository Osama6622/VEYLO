import crypto from 'crypto';
import { env } from '../config/env.js';

export const COUNTRY_DOCUMENT_REQUIREMENTS = {
  SA: {
    country: 'Saudi Arabia',
    documents: ['NATIONAL_ID', 'IQAMA', 'PASSPORT'],
    labels: { en: 'National ID or Iqama', ar: 'الهوية الوطنية أو الإقامة' },
  },
  EG: {
    country: 'Egypt',
    documents: ['NATIONAL_ID', 'PASSPORT'],
    labels: { en: 'Egyptian National ID', ar: 'بطاقة الرقم القومي' },
  },
  AE: {
    country: 'United Arab Emirates',
    documents: ['EMIRATES_ID', 'PASSPORT'],
    labels: { en: 'Emirates ID', ar: 'الهوية الإماراتية' },
  },
  US: {
    country: 'United States',
    documents: ['DRIVERS_LICENSE', 'STATE_ID', 'PASSPORT'],
    labels: { en: 'Government-Issued ID or Passport', ar: 'هوية حكومية أو جواز سفر' },
  },
  GB: {
    country: 'United Kingdom',
    documents: ['PASSPORT', 'DRIVERS_LICENSE'],
    labels: { en: 'UK Passport or Driving Licence', ar: 'جواز سفر بريطاني أو رخصة قيادة' },
  },
  DEFAULT: {
    country: 'International',
    documents: ['PASSPORT', 'NATIONAL_ID'],
    labels: { en: 'National ID or Passport', ar: 'الهوية الوطنية أو جواز السفر' },
  },
};

export function getCountryDocumentSpec(countryCode = 'US') {
  const code = String(countryCode || 'US').toUpperCase();
  return {
    countryCode: code,
    ...(COUNTRY_DOCUMENT_REQUIREMENTS[code] || COUNTRY_DOCUMENT_REQUIREMENTS.DEFAULT),
  };
}

/**
 * Computes an irreversible, server-peppered privacy-preserving identity hash
 * from provider-verified identity attributes (never storing raw ID numbers).
 */
export function computeIdentityHash({ countryCode, documentType, providerPersonId }) {
  const normalized = `${String(countryCode).toUpperCase()}:${String(documentType).toUpperCase()}:${String(providerPersonId).trim()}`;
  return crypto
    .createHmac('sha256', env.identityHashPepper)
    .update(normalized)
    .digest('hex');
}

/**
 * Verifies Sumsub webhook HMAC-SHA256 signature using timing-safe comparison.
 */
export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!signatureHeader || !rawBody) return false;
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expected = crypto
    .createHmac('sha256', env.sumsub.webhookSecret)
    .update(payload)
    .digest('hex');

  const provided = String(signatureHeader).replace(/^sha256=/i, '').trim();
  if (expected.length !== provided.length) return false;

  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'));
}

/**
 * Generates an HMAC-SHA256 signature for testing or internal webhook dispatch.
 */
export function signWebhookPayload(payloadObj) {
  const raw = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
  return crypto.createHmac('sha256', env.sumsub.webhookSecret).update(raw).digest('hex');
}

const SUMSUB_WEBSDK_SCRIPT_URL = 'https://static.sumsub.com/idensic/static/sns-websdk-builder.js';

/**
 * Creates a Sumsub applicant verification session.
 * Uses live Sumsub API when credentials are configured, or a sandbox session token for local dev.
 */
export async function createVerificationSession({ userId, countryCode, levelName }) {
  const spec = getCountryDocumentSpec(countryCode);
  const externalUserId = String(userId);
  const level = levelName || env.sumsub.levelName;

  if (env.sumsub.appToken && env.sumsub.secretKey) {
    // Production Sumsub SDK access token flow
    const ts = Math.floor(Date.now() / 1000).toString();
    const endpoint = `/resources/accessTokens?userId=${encodeURIComponent(externalUserId)}&levelName=${encodeURIComponent(level)}&ttlInSecs=1800`;
    const sig = crypto
      .createHmac('sha256', env.sumsub.secretKey)
      .update(`${ts}POST${endpoint}`)
      .digest('hex');

    const res = await fetch(`${env.sumsub.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'X-App-Token': env.sumsub.appToken,
        'X-App-Access-Ts': ts,
        'X-App-Access-Sig': sig,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`Sumsub session creation failed (${res.status})`);
    }
    const data = await res.json();
    return {
      provider: 'sumsub',
      mode: 'live',
      applicantId: data.userId || externalUserId,
      sdkToken: data.token,
      webSdkScriptUrl: SUMSUB_WEBSDK_SCRIPT_URL,
      levelName: level,
      countrySpec: spec,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };
  }

  // Sandbox / local development session (requires signed webhook to finalize)
  const applicantId = `sbx_app_${crypto.randomBytes(8).toString('hex')}`;
  const sdkToken = `sbx_tok_${crypto.randomBytes(20).toString('hex')}`;
  return {
    provider: 'sumsub',
    mode: 'sandbox',
    applicantId,
    sdkToken,
    webSdkScriptUrl: SUMSUB_WEBSDK_SCRIPT_URL,
    levelName: level,
    countrySpec: spec,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  };
}
