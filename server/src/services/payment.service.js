import { isFeatureEnabled } from '../config/featureFlags.js';
import { env } from '../config/env.js';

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

export const paymentService = {
  async createCheckoutSession({ userId, tierId }) {
    const tier = SUBSCRIPTION_TIERS.find((t) => t.id === tierId);
    if (!tier) throw new Error('Invalid subscription tier');

    if (!isFeatureEnabled('payments')) {
      return {
        provider: env.providers.payment,
        mode: 'sandbox_free_activation',
        tier,
        checkoutUrl: null,
        activatedImmediately: true,
        userId,
      };
    }

    return {
      provider: env.providers.payment,
      mode: 'live',
      tier,
      checkoutUrl: `/billing/checkout/${tierId}`,
      activatedImmediately: false,
      userId,
    };
  },
};
