import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

export const deliveryService = {
  async sendEmail({ to, subject, text }) {
    logger.info({ provider: env.providers.email, to, subject }, 'Email dispatched');
    return { delivered: true, provider: env.providers.email, preview: text.slice(0, 120) };
  },

  async sendSms({ to, message }) {
    logger.info({ provider: env.providers.sms, to }, 'SMS dispatched');
    return { delivered: true, provider: env.providers.sms, preview: message.slice(0, 80) };
  },

  async sendPush({ userId, title, body }) {
    logger.info({ provider: env.providers.push, userId, title }, 'Push notification dispatched');
    return { delivered: true, provider: env.providers.push, body };
  },
};
