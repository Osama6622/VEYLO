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
