import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { cache } from '../config/redis.js';
import { ApiError } from '../middleware/error.middleware.js';

export function isPrivateOrReservedIp(ip = '') {
  const addr = String(ip).trim().toLowerCase();
  if (!addr) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const v4Mapped = addr.startsWith('::ffff:') ? addr.slice(7) : null;
  const target = v4Mapped || addr;

  if (net.isIPv4(target)) {
    const parts = target.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (net.isIPv6(addr)) {
    if (addr === '::1' || addr === '::') return true;
    if (addr.startsWith('fc') || addr.startsWith('fd')) return true;
    if (addr.startsWith('fe80:')) return true;
    return false;
  }

  return true;
}

export async function validatePublicUrl(rawUrl = '') {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new ApiError(400, 'Please provide a valid HTTP/HTTPS URL', 'INVALID_URL');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ApiError(400, 'Only http:// and https:// URLs are supported', 'UNSAFE_URL');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new ApiError(400, 'Unsafe or private URL is not allowed', 'UNSAFE_URL');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new ApiError(400, 'Unsafe or private URL is not allowed', 'UNSAFE_URL');
    }
    return parsed;
  }

  let addresses = [];
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    return parsed;
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new ApiError(400, 'Unsafe or private URL is not allowed', 'UNSAFE_URL');
    }
  }

  return parsed;
}

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractMeta(html = '', names = []) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`,
      'i'
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
      'i'
    );
    const m = html.match(re1) || html.match(re2);
    if (m?.[1]) return decodeHtmlEntities(m[1]);
  }
  return '';
}

export async function fetchSafeLinkPreview(rawUrl) {
  const parsed = await validatePublicUrl(rawUrl);
  const normalizedUrl = parsed.toString();
  const domain = parsed.hostname.replace(/^www\./, '');
  const cacheKey = `lp:v1:${crypto.createHash('sha1').update(normalizedUrl).digest('hex')}`;

  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  let preview = {
    url: normalizedUrl,
    title: domain,
    description: '',
    image: '',
    domain,
  };

  try {
    const res = await fetch(normalizedUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(4000),
      headers: {
        'User-Agent': 'VEYLO-LinkPreview/1.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('text/html')) {
      const fullText = await res.text();
      const html = fullText.slice(0, 256 * 1024);

      const ogTitle = extractMeta(html, ['og:title', 'twitter:title']);
      const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
      const title = ogTitle || decodeHtmlEntities(titleTag || domain);

      const description = extractMeta(html, ['og:description', 'twitter:description', 'description']).slice(0, 240);
      let image = extractMeta(html, ['og:image', 'twitter:image']);
      if (image && !image.startsWith('http://') && !image.startsWith('https://')) {
        try {
          image = new URL(image, normalizedUrl).toString();
        } catch {
          image = '';
        }
      }

      preview = {
        url: normalizedUrl,
        title: title.slice(0, 140) || domain,
        description,
        image,
        domain,
      };
    }
  } catch {
    // Graceful fallback to domain metadata on network timeout/offline
  }

  await cache.set(cacheKey, preview, 3600);
  return preview;
}
