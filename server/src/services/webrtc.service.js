import crypto from 'crypto';
import { env } from '../config/env.js';

/**
 * Generates WebRTC ICE server configuration (STUN + optional TURN).
 * When TURN_SHARED_SECRET is set, issues short-lived RFC 5766 Coturn ephemeral
 * HMAC-SHA1 credentials so the shared secret is never exposed to clients.
 */
export function buildIceServersConfig(userId = 'anon', nowSeconds = Math.floor(Date.now() / 1000)) {
  const stunUrls = env.webrtc.stunUrls.length
    ? env.webrtc.stunUrls
    : ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];

  const iceServers = [{ urls: stunUrls }];
  const ttlSeconds = env.webrtc.turnTtlSeconds || 43200;
  let turnEnabled = false;
  let ephemeralAuth = false;

  if (env.webrtc.turnUrls.length > 0 && env.webrtc.turnSharedSecret) {
    const expiry = nowSeconds + ttlSeconds;
    const username = `${expiry}:${String(userId)}`;
    const credential = crypto
      .createHmac('sha1', env.webrtc.turnSharedSecret)
      .update(username)
      .digest('base64');

    iceServers.push({
      urls: env.webrtc.turnUrls,
      username,
      credential,
    });
    turnEnabled = true;
    ephemeralAuth = true;
  } else if (
    env.webrtc.turnUrls.length > 0 &&
    env.webrtc.turnUsername &&
    env.webrtc.turnCredential
  ) {
    iceServers.push({
      urls: env.webrtc.turnUrls,
      username: env.webrtc.turnUsername,
      credential: env.webrtc.turnCredential,
    });
    turnEnabled = true;
  }

  return {
    iceServers,
    turnEnabled,
    ephemeralAuth,
    ttlSeconds,
  };
}
