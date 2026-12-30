import crypto from 'crypto';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';
import { UserSettings, PushSubscription, Notification } from '../models/index.js';

export function buildVeyloEmailHtml({ title, body, ctaUrl = '', ctaLabel = 'Open VEYLO' }) {
  const safeTitle = String(title || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeBody = String(body || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>');
  const ctaBlock = ctaUrl
    ? `<p style="margin-top:24px"><a href="${ctaUrl}" style="background:linear-gradient(135deg,#4F46E5,#7C3AED);color:#fff;padding:10px 22px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${ctaLabel}</a></p>`
    : '';
  return `<!DOCTYPE html>
<html>
  <body style="font-family:Inter,system-ui,sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:32px;border:1px solid #e2e8f0">
      <div style="font-size:20px;font-weight:800;color:#4F46E5;letter-spacing:0.06em;margin-bottom:16px">VEYLO</div>
      <h2 style="margin:0 0 12px;font-size:19px">${safeTitle}</h2>
      <p style="margin:0;line-height:1.6;color:#334155">${safeBody}</p>
      ${ctaBlock}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 16px"/>
      <p style="margin:0;font-size:12px;color:#64748b">VEYLO — Connect. Share. Belong.</p>
    </div>
  </body>
</html>`;
}

export function isWithinQuietHours(wellbeing = {}, now = new Date()) {
  if (!wellbeing?.quietHoursEnabled) return false;
  const parseMinutes = (hhmm) => {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const start = parseMinutes(wellbeing.quietHoursStart || '22:00');
  const end = parseMinutes(wellbeing.quietHoursEnd || '07:00');
  const current = now.getHours() * 60 + now.getMinutes();

  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  // Overnight quiet window (e.g. 22:00 -> 07:00)
  return current >= start || current < end;
}

function buildVapidAuthHeader(endpoint) {
  try {
    const { vapidPublicKey, vapidPrivateKey, vapidSubject } = env.delivery.push;
    if (!vapidPublicKey || !vapidPrivateKey) return null;
    const origin = new URL(endpoint).origin;
    const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
    const header = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ aud: origin, exp, sub: vapidSubject })).toString('base64url');
    const unsigned = `${header}.${payload}`;
    const privKeyObj = crypto.createPrivateKey({
      key: Buffer.from(vapidPrivateKey, 'base64url'),
      format: 'der',
      type: 'pkcs8',
    });
    const sig = crypto.sign('sha256', Buffer.from(unsigned), { key: privKeyObj, dsaEncoding: 'ieee-p1363' });
    return `vapid t=${unsigned}.${sig.toString('base64url')}, k=${vapidPublicKey}`;
  } catch {
    return null;
  }
}

export const deliveryService = {
  async sendEmail({ to, subject, text, html = '', ctaUrl = '' }) {
    const { provider, apiKey, from } = env.delivery.email;
    const finalHtml = html || buildVeyloEmailHtml({ title: subject, body: text, ctaUrl });

    if (provider === 'resend' && apiKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, text, html: finalHtml }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        return { delivered: true, provider: 'resend', id: data.id || null };
      } catch (err) {
        logger.warn({ err: err.message, to }, 'Resend email failed; falling back to console log');
      }
    } else if (provider === 'postmark' && apiKey) {
      try {
        const res = await fetch('https://api.postmarkapp.com/email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Postmark-Server-Token': apiKey,
          },
          body: JSON.stringify({ From: from, To: to, Subject: subject, TextBody: text, HtmlBody: finalHtml }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`Postmark HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        return { delivered: true, provider: 'postmark', id: data.MessageID || null };
      } catch (err) {
        logger.warn({ err: err.message, to }, 'Postmark email failed; falling back to console log');
      }
    }

    logger.info({ provider: 'console', to, subject }, 'Email dispatched (console driver)');
    return { delivered: true, provider: 'console', preview: String(text || '').slice(0, 120) };
  },

  async sendSms({ to, message }) {
    const { provider, accountSid, authToken, fromNumber } = env.delivery.sms;

    if (provider === 'twilio' && accountSid && authToken && fromNumber) {
      try {
        const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
        const params = new URLSearchParams({ To: to, From: fromNumber, Body: message });
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
            signal: AbortSignal.timeout(8000),
          }
        );
        if (!res.ok) throw new Error(`Twilio HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        return { delivered: true, provider: 'twilio', sid: data.sid || null };
      } catch (err) {
        logger.warn({ err: err.message, to }, 'Twilio SMS failed; falling back to console log');
      }
    }

    logger.info({ provider: 'console', to }, 'SMS dispatched (console driver)');
    return { delivered: true, provider: 'console', preview: String(message || '').slice(0, 80) };
  },

  async sendPush({ userId, title, body, link = '/notifications', isSecurityAlert = false }) {
    const settings = await UserSettings.findOne({ user: userId }).select('wellbeing notifications').lean();

    if (!isSecurityAlert) {
      if (settings?.notifications?.pushEnabled === false) {
        return { delivered: false, skipped: true, reason: 'push_disabled', provider: env.delivery.push.provider };
      }
      if (isWithinQuietHours(settings?.wellbeing)) {
        return {
          delivered: false,
          suppressedByQuietHours: true,
          provider: env.delivery.push.provider,
        };
      }
    }

    const subscriptions = await PushSubscription.find({ user: userId }).lean();
    const { provider, vapidPublicKey, vapidPrivateKey } = env.delivery.push;

    if (provider === 'webpush' && vapidPublicKey && vapidPrivateKey && subscriptions.length > 0) {
      let sentCount = 0;
      for (const sub of subscriptions) {
        try {
          const authHeader = buildVapidAuthHeader(sub.endpoint);
          const headers = {
            TTL: '3600',
            'Content-Type': 'application/json',
            ...(authHeader ? { Authorization: authHeader } : {}),
          };
          const res = await fetch(sub.endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title, body, url: link }),
            signal: AbortSignal.timeout(5000),
          });
          if (res.status === 404 || res.status === 410) {
            await PushSubscription.deleteOne({ _id: sub._id });
          } else if (res.ok) {
            sentCount += 1;
          }
        } catch (err) {
          logger.warn({ err: err.message, userId: String(userId) }, 'Web Push endpoint dispatch failed');
        }
      }
      return { delivered: sentCount > 0, sentCount, provider: 'webpush' };
    }

    logger.info(
      { provider: 'console', userId: String(userId), title, subscriptionsCount: subscriptions.length },
      'Push notification dispatched (console driver)'
    );
    return {
      delivered: true,
      provider: 'console',
      subscriptionsCount: subscriptions.length,
      body,
    };
  },
};

export async function sendSecurityAlert({
  user,
  io = null,
  eventType = 'security',
  title,
  body,
  link = '/settings/security',
}) {
  if (!user?._id) return null;
  const notif = await Notification.create({
    recipient: user._id,
    type: 'security',
    title,
    body,
    link,
  });

  if (io) {
    io.to(`user:${user._id}`).emit('notification:new', notif);
  }

  await Promise.allSettled([
    user.email
      ? deliveryService.sendEmail({
          to: user.email,
          subject: `[VEYLO Security] ${title}`,
          text: body,
          ctaUrl: `${env.clientUrl}${link}`,
        })
      : Promise.resolve(),
    deliveryService.sendPush({
      userId: user._id,
      title,
      body,
      link,
      isSecurityAlert: true,
    }),
  ]);

  logger.info({ userId: String(user._id), eventType }, 'Security alert dispatched');
  return notif;
}
