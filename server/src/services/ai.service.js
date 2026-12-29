import crypto from 'crypto';
import { env } from '../config/env.js';
import { cache } from '../config/redis.js';
import { logger } from '../config/logger.js';

// Modular AI service for Universal Language translation, moderation signals, and feed transparency.

const COMMON_PHRASES_EN_TO_AR = [
  ['welcome to veylo', 'مرحباً بك في فيلو'],
  ['good morning', 'صباح الخير'],
  ['thank you', 'شكراً لك'],
  ['verified human', 'إنسان موثّق'],
  ['digital wellbeing', 'الرفاهية الرقمية'],
  ['knowledge room', 'غرفة المعرفة'],
  ['privacy', 'الخصوصية'],
  ['community', 'مجتمع'],
  ['technology', 'التكنولوجيا'],
  ['design', 'التصميم'],
  ['hello', 'مرحباً'],
];

const COMMON_PHRASES_AR_TO_EN = [
  ['أهلاً بكم في فيلو', 'Welcome to VEYLO'],
  ['الرفاهية الرقمية', 'Digital Wellbeing'],
  ['غرفة المعرفة', 'Knowledge Room'],
  ['صباح الخير', 'Good morning'],
  ['مرحباً', 'Hello'],
  ['مرحبا', 'Hello'],
  ['شكراً', 'Thank you'],
  ['مجتمع', 'Community'],
  ['التكنولوجيا', 'Technology'],
  ['الخصوصية', 'Privacy'],
  ['التصميم', 'Design'],
];

const LOCAL_MODERATION_PATTERNS = [
  { regex: /\b(i will kill you|bomb threat|mass shooting|execute them all)\b/i, reason: 'violence', category: 'violence' },
  { regex: /\b(free crypto giveaway click here|send your seed phrase|urgent bank password verify)\b/i, reason: 'spam', category: 'scam_phishing' },
];

const REEL_NUDITY_PATTERNS_EN = /\b(porn|porno|pornography|xxx|nsfw|nude|nudity|naked|onlyfans|stripper|striptease|erotic|explicit sex|hentai|sex video|adult content|boobs|topless)\b/i;
const REEL_NUDITY_PATTERNS_AR = /(إباحي|إباحية|عري|عاري|عارية|تعري|سكس|أفلام جنسية|محتوى للكبار|مقطع إباحي|مشاهد خادشة)/i;

const REEL_DANCE_PATTERNS_EN = /\b(dance|dancing|dancer|dancers|twerk|twerking|bellydance|belly dance|pole dance|dance challenge|tiktok dance|choreography)\b/i;
const REEL_DANCE_PATTERNS_AR = /(رقص|ترقص|يرقص|رقصة|راقصة|رقص شرقي|تحدي رقص|مقاطع رقص|فيديو رقص)/i;

/**
 * Multi-signal Reel content safety check (nudity/pornography, dance, custom keywords, optional OpenAI Moderation).
 * Controlled dynamically by Admin PlatformPolicy (`reel_safety`).
 */
export async function moderateReelContent({
  caption = '',
  hashtags = [],
  audioTitle = '',
  filename = '',
  policy = {},
}) {
  const blockNudity = policy.blockNudityAndPorn !== false;
  const blockDance = policy.blockDanceContent !== false;
  const enforcementMode = policy.enforcementMode === 'review' ? 'review' : 'block';
  const requireManualReviewAll = Boolean(policy.requireManualReviewAll);
  const customKeywords = Array.isArray(policy.customBlockedKeywords)
    ? policy.customBlockedKeywords
    : [];

  const combined = [
    String(caption || ''),
    Array.isArray(hashtags) ? hashtags.join(' ') : String(hashtags || ''),
    String(audioTitle || ''),
    String(filename || '').replace(/[-_.]/g, ' '),
  ]
    .join(' ')
    .trim();

  const categories = [];
  const matchedTerms = [];
  let provider = 'local-policy';

  if (blockNudity) {
    const enMatch = combined.match(REEL_NUDITY_PATTERNS_EN);
    const arMatch = combined.match(REEL_NUDITY_PATTERNS_AR);
    if (enMatch || arMatch) {
      categories.push('nudity_or_porn');
      if (enMatch) matchedTerms.push(enMatch[0].toLowerCase());
      if (arMatch) matchedTerms.push(arMatch[0]);
    }
  }

  if (blockDance) {
    const enMatch = combined.match(REEL_DANCE_PATTERNS_EN);
    const arMatch = combined.match(REEL_DANCE_PATTERNS_AR);
    if (enMatch || arMatch) {
      categories.push('dance_content');
      if (enMatch) matchedTerms.push(enMatch[0].toLowerCase());
      if (arMatch) matchedTerms.push(arMatch[0]);
    }
  }

  const lowerCombined = combined.toLowerCase();
  for (const kw of customKeywords) {
    const term = String(kw || '').trim().toLowerCase();
    if (term && lowerCombined.includes(term)) {
      if (!categories.includes('custom_blocked_keyword')) {
        categories.push('custom_blocked_keyword');
      }
      matchedTerms.push(term);
    }
  }

  // Optional live OpenAI Moderation API check for sexual / explicit content
  if (blockNudity && combined && env.ai.provider === 'openai' && env.ai.apiKey) {
    try {
      const baseUrl = (env.ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${baseUrl}/moderations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ai.apiKey}`,
        },
        body: JSON.stringify({ input: combined }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        const modResult = data?.results?.[0];
        if (
          modResult?.categories?.sexual ||
          modResult?.categories?.['sexual/minors']
        ) {
          provider = 'openai-moderation';
          if (!categories.includes('nudity_or_porn')) {
            categories.push('nudity_or_porn');
          }
        }
      }
    } catch (err) {
      logger.warn({ err: err.message }, 'OpenAI reel moderation check failed; using local policy');
    }
  }

  if (categories.length > 0) {
    const humanLabels = categories.map((c) =>
      c === 'nudity_or_porn'
        ? 'nudity or pornographic content'
        : c === 'dance_content'
          ? 'dance content'
          : 'restricted keyword'
    );
    return {
      allowed: enforcementMode === 'review',
      decision: enforcementMode,
      categories,
      matchedTerms: [...new Set(matchedTerms)],
      reason: `Reel violates VEYLO Reel safety policy: ${humanLabels.join(', ')}.`,
      provider,
    };
  }

  if (requireManualReviewAll) {
    return {
      allowed: true,
      decision: 'review',
      categories: ['manual_review_policy'],
      matchedTerms: [],
      reason: 'Held for pre-publication safety review per platform policy.',
      provider,
    };
  }

  return {
    allowed: true,
    decision: 'allow',
    categories: [],
    matchedTerms: [],
    reason: '',
    provider,
  };
}

/**
 * Vision AI video frame safety screening (runs asynchronously in BullMQ worker).
 * Supports OpenAI & Gemini multimodal endpoints when AI_API_KEY is configured.
 */
export async function moderateVideoFrames({ frameBuffers = [], policy = {} }) {
  if (!Array.isArray(frameBuffers) || frameBuffers.length === 0) {
    return { checked: false, flagged: false, decision: 'allow', categories: [], reason: '', provider: 'vision-unconfigured' };
  }
  if (env.ai.provider === 'local' || !env.ai.apiKey) {
    return { checked: false, flagged: false, decision: 'allow', categories: [], reason: '', provider: 'vision-unconfigured' };
  }

  const threshold = Number(policy.visionModerationThreshold ?? 0.7);
  const blockNudity = policy.blockNudityAndPorn !== false;
  const blockDance = policy.blockDanceContent !== false;
  const enforcementMode = policy.enforcementMode === 'review' ? 'review' : 'block';

  const prompt =
    'Analyze these sampled video frames for content safety. Return ONLY strict JSON with keys: ' +
    '{"nudity_or_porn": number between 0 and 1, "dance": number between 0 and 1, "reason": "short explanation"}. ' +
    'Score nudity_or_porn high for explicit sexual content, pornography, or nudity. ' +
    'Score dance high for dancing, belly dance, twerking, or dance choreography.';

  try {
    let rawJson = '';
    if (env.ai.provider === 'openai') {
      const baseUrl = (env.ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const contentParts = [
        { type: 'text', text: prompt },
        ...frameBuffers.slice(0, 3).map((buf) => ({
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${buf.toString('base64')}` },
        })),
      ];
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ai.apiKey}`,
        },
        body: JSON.stringify({
          model: env.ai.model || 'gpt-4o-mini',
          temperature: 0,
          messages: [{ role: 'user', content: contentParts }],
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`OpenAI vision check failed (${res.status})`);
      const data = await res.json();
      rawJson = data?.choices?.[0]?.message?.content || '';
    } else if (env.ai.provider === 'gemini') {
      const model = env.ai.model || 'gemini-2.0-flash';
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.ai.apiKey)}`;
      const parts = [
        { text: prompt },
        ...frameBuffers.slice(0, 3).map((buf) => ({
          inline_data: { mime_type: 'image/jpeg', data: buf.toString('base64') },
        })),
      ];
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts }] }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`Gemini vision check failed (${res.status})`);
      const data = await res.json();
      rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }

    const jsonMatch = rawJson.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {};
    const nudityScore = Number(parsed.nudity_or_porn || 0);
    const danceScore = Number(parsed.dance || 0);
    const categories = [];
    if (blockNudity && nudityScore >= threshold) categories.push('nudity_or_porn');
    if (blockDance && danceScore >= threshold) categories.push('dance_content');

    if (categories.length > 0) {
      return {
        checked: true,
        flagged: true,
        decision: enforcementMode,
        categories,
        reason: parsed.reason || `Automated video frame screening flagged: ${categories.join(', ')}`,
        provider: `${env.ai.provider}-vision`,
      };
    }

    return {
      checked: true,
      flagged: false,
      decision: 'allow',
      categories: [],
      reason: '',
      provider: `${env.ai.provider}-vision`,
    };
  } catch (err) {
    logger.warn({ err: err.message }, 'Video frame vision moderation skipped due to error');
    return { checked: false, flagged: false, decision: 'allow', categories: [], reason: '', provider: 'vision-error' };
  }
}

export function detectLanguage(text = '') {
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  return arabicChars > text.length * 0.2 ? 'ar' : 'en';
}

async function translateViaOpenAI({ text, sourceLang, targetLang }) {
  const baseUrl = (env.ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = env.ai.model || 'gpt-4o-mini';
  const targetName = targetLang === 'ar' ? 'Modern Standard Arabic' : 'English';
  const sourceName = sourceLang === 'ar' ? 'Arabic' : 'English';

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.ai.apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            `Translate the user's social post accurately from ${sourceName} to ${targetName}. ` +
            'Preserve #hashtags, @mentions, URLs, and emojis. Return only the translated text with no quotes or commentary.',
        },
        { role: 'user', content: text },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`OpenAI translation failed (${res.status})`);
  }
  const data = await res.json();
  const translated = data?.choices?.[0]?.message?.content?.trim();
  if (!translated) throw new Error('OpenAI returned empty translation');
  return translated;
}

async function translateViaGemini({ text, sourceLang, targetLang }) {
  const model = env.ai.model || 'gemini-2.0-flash';
  const targetName = targetLang === 'ar' ? 'Modern Standard Arabic' : 'English';
  const sourceName = sourceLang === 'ar' ? 'Arabic' : 'English';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.ai.apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text:
                `Translate the following social post from ${sourceName} to ${targetName}. ` +
                `Preserve #hashtags, @mentions, URLs, and emojis. Output only the translation:\n\n${text}`,
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Gemini translation failed (${res.status})`);
  }
  const data = await res.json();
  const translated = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!translated) throw new Error('Gemini returned empty translation');
  return translated;
}

function translateLocalFallback(text, targetLang) {
  let translated = text;
  const dict = targetLang === 'ar' ? COMMON_PHRASES_EN_TO_AR : COMMON_PHRASES_AR_TO_EN;
  let matched = false;
  for (const [src, dst] of dict) {
    const regex = new RegExp(src, 'gi');
    if (regex.test(translated)) {
      translated = translated.replace(regex, dst);
      matched = true;
    }
  }
  if (!matched) {
    translated =
      targetLang === 'ar'
        ? `[ترجمة تلقائية إلى العربية] ${text}`
        : `[Auto-translated to English] ${text}`;
  }
  return translated;
}

export async function translateText({ text, targetLang = 'en', sourceLang = null }) {
  const detected = sourceLang || detectLanguage(text);
  if (!text || detected === targetLang || !env.features.aiTranslation) {
    return {
      originalText: text,
      translatedText: text,
      sourceLang: detected,
      targetLang,
      provider: 'veylo-universal-language',
      unchanged: true,
    };
  }

  const hash = crypto.createHash('sha1').update(text).digest('hex');
  const cacheKey = `tr:v1:${env.ai.provider}:${detected}:${targetLang}:${hash}`;
  const cached = await cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  let translatedText;
  let provider = 'veylo-universal-language-local';

  if (env.ai.provider === 'openai' && env.ai.apiKey) {
    try {
      translatedText = await translateViaOpenAI({ text, sourceLang: detected, targetLang });
      provider = 'openai';
    } catch (err) {
      logger.warn({ err: err.message }, 'OpenAI translation failed; falling back to local dictionary');
      translatedText = translateLocalFallback(text, targetLang);
    }
  } else if (env.ai.provider === 'gemini' && env.ai.apiKey) {
    try {
      translatedText = await translateViaGemini({ text, sourceLang: detected, targetLang });
      provider = 'gemini';
    } catch (err) {
      logger.warn({ err: err.message }, 'Gemini translation failed; falling back to local dictionary');
      translatedText = translateLocalFallback(text, targetLang);
    }
  } else {
    translatedText = translateLocalFallback(text, targetLang);
  }

  const result = {
    originalText: text,
    translatedText,
    sourceLang: detected,
    targetLang,
    provider,
    unchanged: false,
  };

  await cache.set(cacheKey, result, 3600);
  return result;
}

/**
 * Automated content moderation assistance.
 * Never auto-censors opinions — returns signals so severe issues can be routed to human review.
 */
export async function moderateContent({ text = '' }) {
  const clean = String(text || '').trim();
  if (!clean) {
    return { flagged: false, reason: null, categories: [], provider: 'local-safety' };
  }

  if (env.ai.provider === 'openai' && env.ai.apiKey) {
    try {
      const baseUrl = (env.ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${baseUrl}/moderations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ai.apiKey}`,
        },
        body: JSON.stringify({ input: clean }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        const modResult = data?.results?.[0];
        if (modResult?.flagged) {
          const categories = Object.entries(modResult.categories || {})
            .filter(([, val]) => Boolean(val))
            .map(([key]) => key);
          const reason = categories.some((c) => c.includes('violence'))
            ? 'violence'
            : categories.some((c) => c.includes('hate'))
              ? 'hate_speech'
              : categories.some((c) => c.includes('harassment'))
                ? 'harassment'
                : 'other';
          return { flagged: true, reason, categories, provider: 'openai-moderation' };
        }
        return { flagged: false, reason: null, categories: [], provider: 'openai-moderation' };
      }
    } catch (err) {
      logger.warn({ err: err.message }, 'OpenAI moderation check failed; falling back to local scan');
    }
  }

  const matched = LOCAL_MODERATION_PATTERNS.filter((p) => p.regex.test(clean));
  if (matched.length > 0) {
    return {
      flagged: true,
      reason: matched[0].reason,
      categories: matched.map((m) => m.category),
      provider: 'local-safety',
    };
  }

  return { flagged: false, reason: null, categories: [], provider: 'local-safety' };
}

export async function recordTranslationFeedback({ userId, postId, sourceLang, targetLang, rating, notes = '' }) {
  const stats = (await cache.get('tr:feedback:stats')) || { helpful: 0, needs_improvement: 0 };
  if (rating === 'helpful') stats.helpful += 1;
  else stats.needs_improvement += 1;
  await cache.set('tr:feedback:stats', stats, 86400 * 30);

  logger.info(
    { userId: String(userId), postId: String(postId), sourceLang, targetLang, rating, notes: String(notes).slice(0, 200) },
    'Universal Language translation feedback recorded'
  );
  return stats;
}

export function explainRecommendation(post, user, lang = 'en') {
  const isAr = lang === 'ar';
  const reasons = [];
  if (post.author?.isVerifiedHuman) {
    reasons.push(
      isAr
        ? 'نُشر بواسطة شخص موثّق عبر هوية فيلو الإنسانية'
        : 'Published by a VEYLO Human ID verified person'
    );
  }
  const userInterests = new Set((user?.interests || []).map((i) => i.toLowerCase()));
  const matchedTags = (post.hashtags || []).filter((t) => userInterests.has(t.toLowerCase()));
  if (matchedTags.length > 0) {
    reasons.push(
      isAr
        ? `يطابق اهتماماتك: #${matchedTags.join('، #')}`
        : `Matches your interests: #${matchedTags.join(', #')}`
    );
  }
  if ((post.stats?.likesCount || 0) > 5) {
    reasons.push(
      isAr
        ? 'يشهد نقاشاً مجتمعياً نشطاً'
        : 'Receiving active community discussion'
    );
  }
  if (reasons.length === 0) {
    reasons.push(
      isAr
        ? 'منشور عام حديث يطابق تفضيلات «محتواي، بقواعدي»'
        : 'Recent public post matching your My Feed, My Rules preferences'
    );
  }
  return reasons;
}
