// Modular AI service for Universal Language translation, moderation signals, and feed transparency.

const COMMON_PHRASES_EN_TO_AR = [
  ['hello', 'مرحباً'],
  ['welcome to veylo', 'مرحباً بك في فيلو'],
  ['good morning', 'صباح الخير'],
  ['thank you', 'شكراً لك'],
  ['verified human', 'إنسان موثّق'],
  ['community', 'مجتمع'],
  ['technology', 'التكنولوجيا'],
  ['design', 'التصميم'],
  ['privacy', 'الخصوصية'],
];

const COMMON_PHRASES_AR_TO_EN = [
  ['مرحبا', 'Hello'],
  ['مرحباً', 'Hello'],
  ['أهلاً بكم في فيلو', 'Welcome to VEYLO'],
  ['صباح الخير', 'Good morning'],
  ['شكراً', 'Thank you'],
  ['مجتمع', 'Community'],
  ['التكنولوجيا', 'Technology'],
  ['الخصوصية', 'Privacy'],
];

export function detectLanguage(text = '') {
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  return arabicChars > text.length * 0.2 ? 'ar' : 'en';
}

export async function translateText({ text, targetLang = 'en', sourceLang = null }) {
  const detected = sourceLang || detectLanguage(text);
  if (!text || detected === targetLang) {
    return {
      originalText: text,
      translatedText: text,
      sourceLang: detected,
      targetLang,
      provider: 'veylo-universal-language',
      unchanged: true,
    };
  }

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

  return {
    originalText: text,
    translatedText: translated,
    sourceLang: detected,
    targetLang,
    provider: 'veylo-universal-language',
    unchanged: false,
  };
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
