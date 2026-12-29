const RECENT_KEY = 'veylo_recent_emojis';
const MAX_RECENT = 16;

export const EMOJI_CATEGORIES = [
  {
    id: 'smileys',
    icon: '😊',
    items: [
      { char: '😀', keywords: 'grin smile happy سعيد ابتسامة' },
      { char: '😊', keywords: 'smile blush warm سعيد لطيف' },
      { char: '😂', keywords: 'laugh lol joy funny ضحك مضحك' },
      { char: '🤣', keywords: 'rofl laugh funny ضحك هستيري' },
      { char: '😍', keywords: 'love heart eyes حب اعجاب' },
      { char: '🥰', keywords: 'hearts adore love حب مودة' },
      { char: '🤩', keywords: 'star wow excited مبهر حماس' },
      { char: '😎', keywords: 'cool sunglasses رائع' },
      { char: '🤔', keywords: 'think hmm question تفكير سؤال' },
      { char: '🤗', keywords: 'hug warm عناق دافئ' },
      { char: '😌', keywords: 'relief calm peaceful راحة هدوء' },
      { char: '🥳', keywords: 'party celebrate احتفال حفلة' },
      { char: '😮', keywords: 'wow surprised مندهش' },
      { char: '😢', keywords: 'sad cry tear حزين دمعة' },
      { char: '😭', keywords: 'cry sob بكاء' },
      { char: '😅', keywords: 'sweat laugh nervous ابتسامة توتر' },
      { char: '😉', keywords: 'wink غمزة' },
      { char: '🙏', keywords: 'thanks please pray شكرا دعاء' },
      { char: '😇', keywords: 'angel good ملاك' },
      { char: '🫡', keywords: 'salute respect تحية احترام' },
      { char: '🤯', keywords: 'mind blown shocked مذهول' },
      { char: '😴', keywords: 'sleep tired نوم نعاس' },
      { char: '😬', keywords: 'awkward cringe محرج' },
      { char: '🙃', keywords: 'upside down playful مقلوب' },
    ],
  },
  {
    id: 'gestures',
    icon: '👍',
    items: [
      { char: '👍', keywords: 'thumbs up like yes موافق اعجاب' },
      { char: '👎', keywords: 'thumbs down no رفض' },
      { char: '👏', keywords: 'clap bravo applause تصفيق احسنت' },
      { char: '🙌', keywords: 'hands celebrate praise احتفال' },
      { char: '🤝', keywords: 'handshake deal agree مصافحة اتفاق' },
      { char: '👌', keywords: 'ok perfect تمام ممتاز' },
      { char: '✌️', keywords: 'peace victory سلام نصر' },
      { char: '💪', keywords: 'strong muscle gym قوة عضلة' },
      { char: '☝️', keywords: 'point one idea نقطة فكرة' },
      { char: '👋', keywords: 'wave hi hello مرحبا وداع' },
      { char: '🫶', keywords: 'heart hands love قلب' },
      { char: '🤞', keywords: 'fingers crossed luck حظ' },
      { char: '👊', keywords: 'fist bump قوة' },
      { char: '✍️', keywords: 'write note author كتابة' },
      { char: '🫡', keywords: 'respect salute احترام' },
      { char: '🙋', keywords: 'raise hand question سؤال' },
    ],
  },
  {
    id: 'celebration',
    icon: '❤️',
    items: [
      { char: '❤️', keywords: 'heart love red قلب حب' },
      { char: '💜', keywords: 'purple heart veylo قلب بنفسجي' },
      { char: '💙', keywords: 'blue heart trust قلب ازرق' },
      { char: '💚', keywords: 'green heart قلب اخضر' },
      { char: '💛', keywords: 'yellow heart قلب اصفر' },
      { char: '🧡', keywords: 'orange heart قلب برتقالي' },
      { char: '✨', keywords: 'sparkles shine magic لمعان سحر' },
      { char: '🔥', keywords: 'fire hot trending نار رائج' },
      { char: '🎉', keywords: 'party confetti congrats مبروك احتفال' },
      { char: '🎊', keywords: 'confetti celebration احتفال' },
      { char: '🏆', keywords: 'trophy win award كأس فوز' },
      { char: '⭐', keywords: 'star favorite نجمة مفضل' },
      { char: '🌟', keywords: 'glow star نجمة لامعة' },
      { char: '💯', keywords: 'hundred perfect مئة كامل' },
      { char: '✅', keywords: 'check done verified صح موثق' },
      { char: '🚀', keywords: 'rocket launch fast صاروخ انطلاق' },
    ],
  },
  {
    id: 'objects',
    icon: '💡',
    items: [
      { char: '💡', keywords: 'idea light bulb فكرة ضوء' },
      { char: '📌', keywords: 'pin important دبوس مهم' },
      { char: '📚', keywords: 'books study knowledge كتب معرفة' },
      { char: '💻', keywords: 'laptop tech code حاسوب برمجة' },
      { char: '📱', keywords: 'phone mobile هاتف جوال' },
      { char: '📷', keywords: 'camera photo كاميرا صورة' },
      { char: '🎥', keywords: 'video film reel فيديو ريل' },
      { char: '🎧', keywords: 'audio headphones music صوت' },
      { char: '🌍', keywords: 'world globe earth عالم كرة ارضية' },
      { char: '🛡️', keywords: 'shield security privacy درع حماية' },
      { char: '🔒', keywords: 'lock secure encrypted قفل مشفر' },
      { char: '🎯', keywords: 'target goal focus هدف تركيز' },
      { char: '⚡', keywords: 'lightning fast energy برق طاقة' },
      { char: '⏰', keywords: 'time clock reminder وقت منبه' },
      { char: '📝', keywords: 'memo note writing ملاحظة' },
      { char: '🔗', keywords: 'link url رابط' },
    ],
  },
  {
    id: 'food',
    icon: '☕',
    items: [
      { char: '☕', keywords: 'coffee espresso morning قهوة صباح' },
      { char: '🍵', keywords: 'tea green شاي' },
      { char: '🍕', keywords: 'pizza food بيتزا طعام' },
      { char: '🍔', keywords: 'burger برجر' },
      { char: '🥗', keywords: 'salad healthy سلطة صحي' },
      { char: '🍰', keywords: 'cake dessert حلوى كيك' },
      { char: '🍫', keywords: 'chocolate شوكولاتة' },
      { char: '🌴', keywords: 'palm tree travel نخلة سفر' },
      { char: '🌅', keywords: 'sunrise morning شروق صباح' },
      { char: '🌙', keywords: 'moon night ramadan قمر ليل' },
      { char: '☀️', keywords: 'sun sunny شمس' },
      { char: '🌸', keywords: 'flower spring زهرة ورد' },
      { char: '🌿', keywords: 'leaf nature wellbeing طبيعة' },
      { char: '🏔️', keywords: 'mountain travel جبل سفر' },
      { char: '✈️', keywords: 'plane travel flight طائرة سفر' },
      { char: '🏡', keywords: 'home family بيت عائلة' },
    ],
  },
];

export function getRecentEmojis() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function pushRecentEmoji(char) {
  if (!char) return [];
  const next = [char, ...getRecentEmojis().filter((c) => c !== char)].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function insertTextAtCursor(inputEl, currentValue = '', snippet = '') {
  const value = String(currentValue ?? '');
  if (!inputEl || typeof inputEl.selectionStart !== 'number') {
    return { value: value + snippet, cursor: value.length + snippet.length };
  }
  const start = inputEl.selectionStart;
  const end = inputEl.selectionEnd ?? start;
  const nextVal = value.slice(0, start) + snippet + value.slice(end);
  return { value: nextVal, cursor: start + snippet.length };
}
