import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { isFeatureEnabled } from '../config/featureFlags.js';
import { env } from '../config/env.js';

export const CREATOR_FAN_PRICE_USD = 4.99;
export const SUPPORTED_CURRENCIES = ['USD', 'SAR', 'AED', 'EGP', 'EUR', 'GBP'];

export const SUBSCRIPTION_TIERS = [
  {
    id: 'free',
    name: 'VEYLO Standard',
    priceMonthly: 0,
    currency: 'USD',
    features: [
      'VEYLO Human ID verification',
      'Full My Feed, My Rules controls',
      'Unlimited VEYLO Circles',
      'Universal Language translation',
      'Digital Wellbeing dashboard',
    ],
  },
  {
    id: 'premium',
    name: 'VEYLO Premium',
    priceMonthly: 7.99,
    currency: 'USD',
    features: [
      'Everything in Standard',
      'Extended long-form articles & 4K media uploads',
      'Advanced creator analytics & audience insights',
      'Priority identity support & custom profile themes',
      'Zero sponsored posts in personal feeds',
    ],
  },
  {
    id: 'creator_pro',
    name: 'VEYLO Creator Pro',
    priceMonthly: 19.99,
    currency: 'USD',
    features: [
      'Creator subscriptions & fan tiers',
      'Transparent revenue reporting & payout tools',
      'Brand collaboration & sponsored disclosure kit',
      'Paid events & Knowledge Room hosting',
    ],
  },
  {
    id: 'business',
    name: 'VEYLO Business',
    priceMonthly: 49.0,
    currency: 'USD',
    features: [
      'Verified Business Page & multi-admin seats',
      'Verified Marketplace seller badge & inventory tools',
      'Ethical contextual promotions (never targeting private data)',
      'Dedicated business analytics',
    ],
  },
];

export function calculateSplit(grossAmount, feeRate = env.payments.platformFeeRate) {
  const gross = Number(Number(grossAmount || 0).toFixed(2));
  const clampedRate = Math.max(0, Math.min(0.5, Number(feeRate ?? 0.1)));
  const platformFee = Number((gross * clampedRate).toFixed(2));
  const netAmount = Number(Math.max(0, gross - platformFee).toFixed(2));
  return { grossAmount: gross, platformFee, netAmount };
}

export function signStripePayload(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const payload = `${timestamp}.${Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `t=${timestamp},v1=${sig}`;
}

export function verifyStripeWebhookSignature(rawBody, sigHeader, secret, toleranceSeconds = 300) {
  if (!sigHeader || !secret) return false;
  const parts = String(sigHeader)
    .split(',')
    .map((p) => p.trim());
  const tPart = parts.find((p) => p.startsWith('t='));
  const v1Parts = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!tPart || v1Parts.length === 0) return false;

  const timestamp = Number(tPart.slice(2));
  if (!Number.isFinite(timestamp)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > toleranceSeconds) return false;

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${bodyStr}`).digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');

  return v1Parts.some((candidate) => {
    try {
      const candidateBuf = Buffer.from(candidate, 'hex');
      if (candidateBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(candidateBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

export function signGenericPaymentPayload(rawBody, secret) {
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
  return crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');
}

export function verifyPaymentWebhookSignature({ rawBody, headers = {} }) {
  const stripeSig = headers['stripe-signature'];
  if (stripeSig) {
    const secret = env.payments.stripeWebhookSecret || env.payments.webhookSecret;
    return verifyStripeWebhookSignature(rawBody, stripeSig, secret);
  }

  const genericSig = headers['x-veylo-payment-signature'];
  if (!genericSig) return false;

  const secret = env.payments.webhookSecret;
  if (!secret) return false;

  const expected = signGenericPaymentPayload(rawBody, secret);
  try {
    const expectedBuf = Buffer.from(expected, 'hex');
    const actualBuf = Buffer.from(String(genericSig), 'hex');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}

export const paymentService = {
  async createCheckoutSession({
    userId,
    tierId = null,
    amount = null,
    currency = 'USD',
    kind = 'platform_subscription',
    description = 'VEYLO Checkout',
    metadata = {},
    successUrl = `${env.clientUrl}/creator?payment=success`,
    cancelUrl = `${env.clientUrl}/creator?payment=cancelled`,
  }) {
    const tier = tierId ? SUBSCRIPTION_TIERS.find((t) => t.id === tierId) : null;
    if (tierId && !tier) throw new Error('Invalid subscription tier');

    const resolvedAmount = amount !== null ? Number(amount) : Number(tier?.priceMonthly || 0);
    const resolvedCurrency = SUPPORTED_CURRENCIES.includes(currency) ? currency : 'USD';
    const provider = env.payments.provider || 'mock';

    // Free plans and sandbox mode settle immediately without external keys
    if (!isFeatureEnabled('payments') || resolvedAmount <= 0 || provider === 'mock') {
      return {
        provider: resolvedAmount <= 0 ? 'mock' : provider,
        mode: 'sandbox_instant',
        sessionId: `sim_${uuidv4().slice(0, 12)}`,
        tier,
        amount: resolvedAmount,
        currency: resolvedCurrency,
        checkoutUrl: null,
        activatedImmediately: true,
        userId,
      };
    }

    // Live Stripe Checkout Session
    if (provider === 'stripe' && env.payments.stripeSecretKey) {
      const params = new URLSearchParams();
      params.set('mode', kind.includes('subscription') ? 'subscription' : 'payment');
      params.set('success_url', successUrl);
      params.set('cancel_url', cancelUrl);
      params.set('line_items[0][price_data][currency]', resolvedCurrency.toLowerCase());
      params.set('line_items[0][price_data][product_data][name]', tier?.name || description);
      params.set('line_items[0][price_data][unit_amount]', String(Math.round(resolvedAmount * 100)));
      if (kind.includes('subscription')) {
        params.set('line_items[0][price_data][recurring][interval]', 'month');
      }
      params.set('line_items[0][quantity]', '1');
      params.set('metadata[userId]', String(userId));
      params.set('metadata[kind]', kind);
      for (const [k, v] of Object.entries(metadata || {})) {
        params.set(`metadata[${k}]`, String(v ?? ''));
      }

      const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.payments.stripeSecretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => 'Stripe checkout error');
        throw new Error(`Stripe checkout failed (${res.status}): ${errText.slice(0, 200)}`);
      }
      const data = await res.json();
      return {
        provider: 'stripe',
        mode: 'live',
        sessionId: data.id,
        tier,
        amount: resolvedAmount,
        currency: resolvedCurrency,
        checkoutUrl: data.url,
        activatedImmediately: false,
        userId,
      };
    }

    // Live Moyasar Invoice (Saudi Arabia / GCC mada, Apple Pay, Visa/MC)
    if (provider === 'moyasar' && env.payments.moyasarSecretKey) {
      const auth = Buffer.from(`${env.payments.moyasarSecretKey}:`).toString('base64');
      const res = await fetch('https://api.moyasar.com/v1/invoices', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(resolvedAmount * 100),
          currency: resolvedCurrency,
          description: tier?.name || description,
          callback_url: successUrl,
          metadata: { userId: String(userId), kind, ...metadata },
        }),
      });
      if (!res.ok) {
        throw new Error(`Moyasar invoice failed (${res.status})`);
      }
      const data = await res.json();
      return {
        provider: 'moyasar',
        mode: 'live',
        sessionId: data.id,
        tier,
        amount: resolvedAmount,
        currency: resolvedCurrency,
        checkoutUrl: data.url,
        activatedImmediately: false,
        userId,
      };
    }

    // Live Tap Payments Charge (MENA regional cards / KNET / Mada)
    if (provider === 'tap' && env.payments.tapSecretKey) {
      const res = await fetch('https://api.tap.company/v2/charges', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.payments.tapSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: resolvedAmount,
          currency: resolvedCurrency,
          description: tier?.name || description,
          metadata: { userId: String(userId), kind, ...metadata },
          redirect: { url: successUrl },
        }),
      });
      if (!res.ok) {
        throw new Error(`Tap charge failed (${res.status})`);
      }
      const data = await res.json();
      return {
        provider: 'tap',
        mode: 'live',
        sessionId: data.id,
        tier,
        amount: resolvedAmount,
        currency: resolvedCurrency,
        checkoutUrl: data.transaction?.url || null,
        activatedImmediately: false,
        userId,
      };
    }

    // Unconfigured provider safely degrades to sandbox_instant
    return {
      provider,
      mode: 'sandbox_instant',
      sessionId: `sim_${uuidv4().slice(0, 12)}`,
      tier,
      amount: resolvedAmount,
      currency: resolvedCurrency,
      checkoutUrl: null,
      activatedImmediately: true,
      userId,
    };
  },
};
