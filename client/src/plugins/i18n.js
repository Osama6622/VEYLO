export const messages = {
  en: {
    tagline: 'Connect. Share. Belong.',
    nav: {
      feed: 'Home Feed',
      explore: 'Explore',
      search: 'Search',
      stories: 'Stories',
      reels: 'Reels',
      messages: 'Messages',
      notifications: 'Notifications',
      circles: 'Circles',
      groups: 'Communities',
      knowledge: 'Knowledge Rooms',
      events: 'Events & Memories',
      business: 'Business Pages',
      marketplace: 'Marketplace',
      bookmarks: 'Bookmarks',
      creator: 'Creator Studio',
      wellbeing: 'Digital Wellbeing',
      settings: 'Settings',
      admin: 'Admin Console',
      verify: 'Human ID',
      login: 'Sign In',
      register: 'Join VEYLO',
      logout: 'Sign Out',
    },
    feed: {
      title: 'My Feed, My Rules',
      placeholder: 'Share an insight, story, poll, or ask a question...',
      publish: 'Publish',
      translate: 'Translate',
      showOriginal: 'Show Original',
      whyRecommended: 'Why this post?',
      addContext: 'Add Context',
    },
  },
  ar: {
    tagline: 'تواصل. شارك. انتمِ.',
    nav: {
      feed: 'الرئيسية',
      explore: 'استكشف',
      search: 'بحث',
      stories: 'القصص',
      reels: 'ريلز',
      messages: 'الرسائل',
      notifications: 'الإشعارات',
      circles: 'الدوائر',
      groups: 'المجتمعات',
      knowledge: 'غرف المعرفة',
      events: 'الفعاليات والذكريات',
      business: 'صفحات الأعمال',
      marketplace: 'السوق',
      bookmarks: 'المحفوظات',
      creator: 'لوحة المبدعين',
      wellbeing: 'الرفاهية الرقمية',
      settings: 'الإعدادات',
      admin: 'لوحة الإدارة',
      verify: 'الهوية الإنسانية',
      login: 'تسجيل الدخول',
      register: 'انضم إلى فيلو',
      logout: 'تسجيل الخروج',
    },
    feed: {
      title: 'محتواي، بقواعدي',
      placeholder: 'شارك فكرة، قصة، استطلاع رأي، أو اطرح سؤالاً...',
      publish: 'نشر',
      translate: 'ترجمة',
      showOriginal: 'عرض الأصل',
      whyRecommended: 'لماذا هذا المنشور؟',
      addContext: 'إضافة سياق',
    },
  },
};

export function translateKey(lang, key) {
  const parts = key.split('.');
  let cur = messages[lang] || messages.en;
  for (const p of parts) {
    cur = cur?.[p];
  }
  return cur || key;
}

export function applyLanguageDirection(lang) {
  const isRtl = lang === 'ar';
  document.documentElement.lang = isRtl ? 'ar' : 'en';
  document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
}
