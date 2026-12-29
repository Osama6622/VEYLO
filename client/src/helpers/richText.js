/**
 * Tokenizes plain text into XSS-safe segments for Unicode #hashtags and @mentions.
 * Never outputs raw HTML.
 */
const RICH_TOKEN_REGEX = /(#[\p{L}\p{N}_]{1,60})|(@[A-Za-z0-9_]{2,30})/gu;

export function parseRichTextSegments(text = '') {
  const input = String(text ?? '');
  if (!input) return [];

  const segments = [];
  let lastIndex = 0;

  for (const match of input.matchAll(RICH_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    const raw = match[0];

    // Guard against matching email addresses like user@domain.com
    if (raw.startsWith('@') && idx > 0 && /[A-Za-z0-9._-]/.test(input[idx - 1])) {
      continue;
    }

    if (idx > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, idx), raw: input.slice(lastIndex, idx) });
    }

    if (raw.startsWith('#')) {
      segments.push({ type: 'hashtag', value: raw.slice(1), raw });
    } else {
      segments.push({ type: 'mention', value: raw.slice(1), raw });
    }

    lastIndex = idx + raw.length;
  }

  if (lastIndex < input.length) {
    const tail = input.slice(lastIndex);
    segments.push({ type: 'text', value: tail, raw: tail });
  }

  return segments;
}
