import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import {
  User,
  UserSettings,
  IdentityVerification,
  Post,
  PostMedia,
  Comment,
  Reaction,
  Follow,
  Circle,
  CircleMember,
  Story,
  Reel,
  Conversation,
  Message,
  Notification,
  Group,
  GroupMember,
  KnowledgeRoom,
  KnowledgeContribution,
  Event,
  SharedMemory,
  BusinessPage,
  MarketplaceListing,
  Hashtag,
  Report,
  Subscription,
} from '../models/index.js';
import { computeIdentityHash } from '../services/sumsub.service.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';

const DEMO_PASSWORD = 'VeyloDev2026!';

const SEED_USERS = [
  { fullName: 'Amira Al-Mansoor', username: 'amira_admin', email: 'admin@veylo.app', role: 'admin', countryCode: 'AE', accountType: 'personal', verified: true, bio: 'Trust & Safety Lead at VEYLO. Building authentic global spaces.', interests: ['trust', 'technology', 'design'] },
  { fullName: 'Khaled Al-Harbi', username: 'khaled_mod', email: 'mod@veylo.app', role: 'moderator', countryCode: 'SA', accountType: 'personal', verified: true, bio: 'Community Moderator • Arabic & English Trust Operations.', interests: ['community', 'policy', 'tech'] },
  { fullName: 'Layla Hassan', username: 'layla_creates', email: 'layla@veylo.app', role: 'creator', countryCode: 'EG', accountType: 'creator', verified: true, bio: 'Product designer, photographer & storyteller across Cairo & London.', interests: ['design', 'photography', 'travel', 'technology'] },
  { fullName: 'Tariq Al-Otaibi', username: 'tariq_dev', email: 'tariq@veylo.app', role: 'verified', countryCode: 'SA', accountType: 'personal', verified: true, bio: 'Full-stack architect • Building open knowledge communities in Riyadh.', interests: ['technology', 'ai', 'startups', 'arabtech'] },
  { fullName: 'Nadia Vance', username: 'nadia_unverified', email: 'unverified@veylo.app', role: 'unverified', countryCode: 'US', accountType: 'personal', verified: false, bio: 'New to VEYLO — ready to complete Human ID verification!', interests: ['art', 'music'] },
  { fullName: 'Omar Farouk', username: 'omar_biz', email: 'omar@veylo.app', role: 'business', countryCode: 'AE', accountType: 'business', verified: true, bio: 'Founder of Crescent Roasters & Artisan Goods.', interests: ['coffee', 'business', 'design'] },
];

const EXTRA_NAMES = [
  ['Sara Al-Qahtani', 'sara_q', 'SA', ['design', 'wellbeing']],
  ['Youssef Ibrahim', 'youssef_ib', 'EG', ['technology', 'football']],
  ['Elena Rostova', 'elena_r', 'GB', ['science', 'books']],
  ['Marcus Chen', 'marcus_c', 'US', ['ai', 'startups']],
  ['Fatima Al-Zahra', 'fatima_z', 'AE', ['architecture', 'art']],
  ['Liam OConnor', 'liam_oc', 'GB', ['music', 'travel']],
  ['Huda Al-Suwaidi', 'huda_s', 'AE', ['education', 'science']],
  ['Daniel Park', 'daniel_p', 'US', ['photography', 'tech']],
  ['Mona El-Sayed', 'mona_es', 'EG', ['food', 'culture']],
  ['Faisal Al-Dossary', 'faisal_d', 'SA', ['gaming', 'technology']],
  ['Chloe Martin', 'chloe_m', 'GB', ['fashion', 'design']],
  ['Zaid Al-Khatib', 'zaid_k', 'SA', ['finance', 'startups']],
  ['Aisha Rahman', 'aisha_r', 'GB', ['medicine', 'wellbeing']],
  ['Noah Alvarez', 'noah_a', 'US', ['cinema', 'music']],
  ['Reem Al-Maktoum', 'reem_m', 'AE', ['innovation', 'design']],
  ['Karim Nassar', 'karim_n', 'EG', ['engineering', 'ai']],
  ['Sofia Lindqvist', 'sofia_l', 'GB', ['sustainability', 'travel']],
  ['Hassan Al-Ghamdi', 'hassan_g', 'SA', ['history', 'books']],
  ['Maya Patel', 'maya_p', 'US', ['biotech', 'science']],
  ['Rania Khoury', 'rania_k', 'AE', ['art', 'photography']],
  ['Ethan Brooks', 'ethan_b', 'US', ['sports', 'wellbeing']],
  ['Salma Mansour', 'salma_m', 'EG', ['literature', 'culture']],
  ['Abdullah Al-Shammari', 'abdullah_s', 'SA', ['cloud', 'technology']],
  ['Hannah Kim', 'hannah_k', 'US', ['ux', 'design']],
  ['Walid Haddad', 'walid_h', 'AE', ['architecture', 'photography']],
  ['Noor Al-Hashimi', 'noor_h', 'SA', ['ai', 'education']],
  ['Lucas Moreau', 'lucas_m', 'GB', ['coffee', 'travel']],
  ['Dina Tawfik', 'dina_t', 'EG', ['startups', 'wellbeing']],
];

const SAMPLE_POSTS = [
  { content: 'Just switched my feed to Chronological-Only with My Feed, My Rules. Zero noise, 100% real people verified by VEYLO Human ID! #veylo #technology #wellbeing', lang: 'en', tags: ['veylo', 'technology', 'wellbeing'], image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=900' },
  { content: 'أهلاً بكم في فيلو! منصة اجتماعية عالمية موثوقة بهوية إنسانية حقيقية وتحكم كامل في المحتوى والخصوصية. #فيلو #التكنولوجيا #المجتمع', lang: 'ar', tags: ['فيلو', 'التكنولوجيا', 'المجتمع'] },
  { content: 'Why we designed VEYLO Circles: you should never need three separate accounts just to share family photos, work insights, and travel stories with different audiences. #design #privacy #veylo', lang: 'en', tags: ['design', 'privacy', 'veylo'], context: { summary: 'VEYLO Circles enforce audience scoping at the API and database query level so Circle posts never leak into public feeds.', sources: ['https://veylo.app/docs/circles'] } },
  { content: 'Morning espresso over the Dubai skyline before diving into Knowledge Room Q&A on distributed systems. #coffee #architecture #travel', lang: 'en', tags: ['coffee', 'architecture', 'travel'], image: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=900' },
  { content: 'التصميم الهادئ والرفاهية الرقمية ليسا رفاهية — إخفاء عدادات الإعجاب وتفعيل ساعات الهدوء غيّر تجربتي تماماً. #الرفاهية_الرقمية #التصميم', lang: 'ar', tags: ['الرفاهية_الرقمية', 'التصميم'] },
  { content: 'What matters most to you in a next-generation social network?', lang: 'en', tags: ['veylo', 'community'], isPoll: true, pollOptions: ['Verified real humans (no bots)', 'Full feed algorithm control', 'Privacy & Circles', 'Bilingual translation'] },
  { content: 'Long-form reflection: Building trustworthy digital townsquares requires privacy-preserving identity verification without ever storing raw biometric documents in application databases. #privacy #security #technology', lang: 'en', tags: ['privacy', 'security', 'technology'], type: 'article', articleTitle: 'Privacy-Preserving Human Verification at Global Scale' },
  { content: 'Golden hour photography walk along the Nile in Cairo. Shared the full album in our Shared Memories timeline! #photography #travel #cairo', lang: 'en', tags: ['photography', 'travel', 'cairo'], image: 'https://images.unsplash.com/photo-1572252009286-268acec5ca0a?w=900' },
];

export async function seedDatabase({ force = false } = {}) {
  if (force && env.isProd) {
    throw new Error('Refusing force-seed in production');
  }

  const existingCount = await User.countDocuments();
  if (existingCount > 0 && !force) {
    return { skipped: true, existingUsers: existingCount };
  }
  if (existingCount > 0 && force) {
    logger.info({ existingCount }, 'Force-seeding: dropping existing database before re-seed');
    await mongoose.connection.db.dropDatabase();
  }

  logger.info('Seeding VEYLO local development dataset...');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const createdUsers = [];
  const allUserSpecs = [
    ...SEED_USERS,
    ...EXTRA_NAMES.map(([fullName, username, countryCode, interests], idx) => ({
      fullName,
      username,
      email: `${username}@veylo.local`,
      role: idx % 5 === 0 ? 'creator' : 'verified',
      countryCode,
      accountType: idx % 5 === 0 ? 'creator' : 'personal',
      verified: true,
      bio: `Verified VEYLO member from ${countryCode}. Passionate about ${interests.join(' & ')}.`,
      interests,
    })),
  ];

  for (let i = 0; i < allUserSpecs.length; i++) {
    const spec = allUserSpecs[i];
    const identityHash = spec.verified
      ? computeIdentityHash({
          countryCode: spec.countryCode,
          documentType: 'DEV_SEED_DOC',
          providerPersonId: `dev_seed_person_${spec.username}`,
        })
      : undefined;

    const user = await User.create({
      fullName: spec.fullName,
      username: spec.username,
      email: spec.email,
      countryCode: spec.countryCode,
      passwordHash,
      role: spec.role,
      accountType: spec.accountType,
      isVerifiedHuman: spec.verified,
      verificationStatus: spec.verified ? 'approved' : 'not_started',
      identityHash,
      verifiedAt: spec.verified ? new Date() : null,
      privacyConsentAcceptedAt: new Date(),
      avatarUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${spec.username}`,
      bio: spec.bio,
      location: spec.countryCode === 'SA' ? 'Riyadh, SA' : spec.countryCode === 'AE' ? 'Dubai, AE' : spec.countryCode === 'EG' ? 'Cairo, EG' : 'London, UK',
      interests: spec.interests,
      reputation: {
        enabled: true,
        score: spec.verified ? 40 + (i * 7) % 180 : 0,
        helpfulAnswers: (i * 3) % 15,
        citedSources: (i * 2) % 10,
        constructiveContributions: 5 + (i % 20),
      },
    });

    await UserSettings.create({ user: user._id });
    await Subscription.create({
      user: user._id,
      tier: spec.role === 'creator' ? 'creator_pro' : spec.role === 'business' ? 'business' : 'free',
      status: 'active',
    });

    if (spec.verified) {
      await IdentityVerification.create({
        user: user._id,
        provider: 'sumsub',
        providerApplicantId: `dev_seed_app_${spec.username}`,
        countryCode: spec.countryCode,
        documentType: spec.countryCode === 'SA' ? 'NATIONAL_ID' : spec.countryCode === 'AE' ? 'EMIRATES_ID' : 'PASSPORT',
        status: 'approved',
        identityHash,
        livenessPassed: true,
        documentAuthentic: true,
        consentAcceptedAt: new Date(),
        reviewedAt: new Date(),
      });
    }

    createdUsers.push(user);
  }

  const [adminUser, modUser, layla, tariq, _unverified, omar] = createdUsers;

  // Create social graph follows
  for (let i = 0; i < createdUsers.length; i++) {
    const follower = createdUsers[i];
    for (let j = 1; j <= 4; j++) {
      const target = createdUsers[(i + j) % createdUsers.length];
      if (String(follower._id) !== String(target._id)) {
        await Follow.create({ follower: follower._id, following: target._id, status: 'active' }).catch(() => {});
        await User.findByIdAndUpdate(follower._id, { $inc: { 'stats.followingCount': 1 } });
        await User.findByIdAndUpdate(target._id, { $inc: { 'stats.followersCount': 1 } });
      }
    }
  }

  // Create VEYLO Circles for Layla & Tariq
  const familyCircle = await Circle.create({
    owner: layla._id,
    name: 'Close Friends & Family',
    description: 'Private moments shared only with family and closest friends.',
    color: '#7C3AED',
    membersCount: 3,
  });
  for (const m of [tariq, adminUser, omar]) {
    await CircleMember.create({ circle: familyCircle._id, member: m._id, addedBy: layla._id });
  }

  // Create Groups
  const groups = await Group.insertMany([
    { name: 'VEYLO Product & Design Collective', slug: 'veylo-design-collective', description: 'Human-centered interface design, typography, RTL craft, and accessible web systems.', category: 'Design', privacy: 'public', creator: layla._id, membersCount: 18, pinnedAnnouncement: 'Welcome! Share your work-in-progress mockups with constructive critique.' },
    { name: 'MENA Founders & Builders', slug: 'mena-founders-builders', description: 'Engineers, founders, and researchers building global technology from Riyadh, Cairo, and Dubai.', category: 'Technology', privacy: 'public', creator: tariq._id, membersCount: 24, pinnedAnnouncement: 'Weekly demo day every Thursday at 7 PM GST.' },
    { name: 'Digital Minimalism & Wellbeing', slug: 'digital-wellbeing', description: 'Mindful technology habits, calm feeds, and healthy screen routines.', category: 'Wellbeing', privacy: 'public', creator: adminUser._id, membersCount: 14 },
  ]);
  for (const g of groups) {
    await GroupMember.create({ group: g._id, user: g.creator, role: 'admin', status: 'active' });
    await GroupMember.create({ group: g._id, user: layla._id, role: 'member', status: 'active' }).catch(() => {});
    await GroupMember.create({ group: g._id, user: tariq._id, role: 'member', status: 'active' }).catch(() => {});
  }

  // Create 105+ posts (mix of curated templates + generated realistic posts)
  const createdPosts = [];
  for (let i = 0; i < 108; i++) {
    const author = createdUsers[i % createdUsers.length];
    const tpl = SAMPLE_POSTS[i % SAMPLE_POSTS.length];
    const mediaIds = [];
    if (tpl.image && i < 24) {
      const m = await PostMedia.create({
        owner: author._id,
        kind: 'image',
        url: tpl.image,
        thumbnailUrl: tpl.image,
      });
      mediaIds.push(m._id);
    }

    const post = await Post.create({
      author: author._id,
      type: tpl.isPoll ? 'poll' : tpl.type || (mediaIds.length ? 'image' : 'text'),
      articleTitle: tpl.articleTitle || '',
      content: i < SAMPLE_POSTS.length ? tpl.content : `${tpl.content} (Community Note #${i + 1})`,
      language: tpl.lang,
      media: mediaIds,
      hashtags: tpl.tags,
      visibility: 'public',
      group: i % 15 === 0 ? groups[i % groups.length]._id : null,
      poll: tpl.isPoll
        ? {
            question: tpl.content,
            options: tpl.pollOptions.map((text, idx) => ({
              id: `opt_${idx}_${uuidv4().slice(0, 4)}`,
              text,
              votesCount: 3 + ((i + idx * 5) % 25),
            })),
            expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
            voterIds: [],
          }
        : undefined,
      contextNotes: tpl.context
        ? [{ author: modUser._id, summary: tpl.context.summary, sources: tpl.context.sources, status: 'approved' }]
        : [],
      stats: {
        likesCount: 4 + ((i * 7) % 65),
        commentsCount: i % 4 === 0 ? 2 : 0,
        repostsCount: (i * 3) % 18,
        viewsCount: 80 + ((i * 23) % 900),
      },
      createdAt: new Date(Date.now() - i * 25 * 60 * 1000),
    });
    createdPosts.push(post);
    await User.findByIdAndUpdate(author._id, { $inc: { 'stats.postsCount': 1 } });

    if (i < 15) {
      await Comment.create({
        post: post._id,
        author: createdUsers[(i + 2) % createdUsers.length]._id,
        content: i % 2 === 0 ? 'Completely agree! Having real verified people changes the entire tone of discussion.' : 'رأي رائع جداً ومفيد للمجتمع!',
      });
      await Reaction.create({
        user: createdUsers[(i + 1) % createdUsers.length]._id,
        targetType: 'post',
        targetId: post._id,
        type: 'insightful',
      }).catch(() => {});
    }
  }

  // Hashtags
  const tagCounts = { veylo: 42, technology: 38, design: 29, privacy: 24, wellbeing: 21, travel: 18, photography: 16, التكنولوجيا: 15, التصميم: 12 };
  for (const [tag, count] of Object.entries(tagCounts)) {
    await Hashtag.findOneAndUpdate({ tag }, { postsCount: count, recentCount: count }, { upsert: true });
  }

  // Stories
  await Story.insertMany([
    { author: layla._id, mediaKind: 'image', mediaUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600', caption: 'Designing VEYLO dark mode tokens ✨', privacy: 'public', viewsCount: 24 },
    { author: tariq._id, mediaKind: 'text', caption: 'Shipping our Knowledge Rooms Q&A tonight! 🚀', backgroundColor: '#4F46E5', privacy: 'public', viewsCount: 19 },
    { author: omar._id, mediaKind: 'image', mediaUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600', caption: 'Fresh single-origin roast in Dubai ☕', privacy: 'public', viewsCount: 31 },
    { author: adminUser._id, mediaKind: 'text', caption: 'VEYLO Human ID now supports 50+ countries 🌍', backgroundColor: '#7C3AED', privacy: 'public', viewsCount: 47 },
  ]);

  // Reels
  await Reel.insertMany([
    { author: layla._id, videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', coverUrl: 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=600', caption: '60-second UI motion principles for calm apps #design #veylo', audioTitle: 'Ambient Studio Beat', hashtags: ['design', 'veylo'], stats: { viewsCount: 1420, likesCount: 214, commentsCount: 19 } },
    { author: tariq._id, videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', coverUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600', caption: 'How VEYLO Human ID prevents bots without storing your ID photos #privacy #tech', audioTitle: 'Original Audio - Tariq', hashtags: ['privacy', 'tech'], stats: { viewsCount: 2890, likesCount: 412, commentsCount: 34 } },
  ]);

  // Knowledge Rooms & Contributions
  const kRoom = await KnowledgeRoom.create({
    title: 'Trustworthy AI & Privacy Engineering',
    slug: 'trustworthy-ai-privacy',
    topic: 'Technology',
    description: 'Source-backed Q&A on GDPR, PDPL, zero-knowledge identity, and ethical recommendation engines.',
    creator: tariq._id,
    experts: [tariq._id, adminUser._id],
    membersCount: 19,
    contributionsCount: 2,
    tags: ['privacy', 'ai', 'security'],
  });
  await KnowledgeContribution.insertMany([
    { room: kRoom._id, author: layla._id, kind: 'question', title: 'How does VEYLO prevent duplicate accounts without storing raw passport numbers?', content: 'Curious about the cryptographic pattern used to enforce 1 person = 1 account while respecting GDPR & Saudi PDPL.', votesCount: 14 },
    { room: kRoom._id, author: tariq._id, kind: 'answer', title: 'Server-peppered HMAC-SHA256 + MongoDB Unique Partial Index', content: 'After Sumsub verifies document authenticity and liveness, VEYLO computes an irreversible server-peppered HMAC digest from the provider reference and stores it under a unique partial index. Raw ID images and biometrics never touch MongoDB.', sources: [{ title: 'VEYLO Privacy Impact Assessment', url: '/about' }], votesCount: 28, isAcceptedAnswer: true },
  ]);

  // Events & Shared Memories
  await Event.insertMany([
    { title: 'VEYLO Global Community Townhall (EN / AR)', description: 'Live Q&A with the VEYLO product & trust team on upcoming roadmap and creator transparency.', organizer: adminUser._id, startsAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), location: 'VEYLO Live Stage (Online)', isOnline: true, attendees: [adminUser._id, layla._id, tariq._id], attendeesCount: 3 },
    { title: 'Riyadh Product Builders Meetup', description: 'In-person evening meetup for designers and engineers in Riyadh.', organizer: tariq._id, startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), location: 'KAFD, Riyadh', isOnline: false, attendees: [tariq._id, modUser._id], attendeesCount: 2 },
  ]);

  await SharedMemory.create({
    title: 'Cairo & Dubai Creator Summit 2026',
    description: 'Collaborative photo timeline from our inaugural creator meetup.',
    creator: layla._id,
    contributors: [layla._id, tariq._id, omar._id, adminUser._id],
    privacy: 'public',
    items: [
      { author: layla._id, caption: 'Opening keynote with verified creators from 12 countries.', mediaUrl: 'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=800', mediaKind: 'image' },
      { author: omar._id, caption: 'Specialty coffee tasting bar at the summit.', mediaUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800', mediaKind: 'image' },
    ],
  });

  // Business Pages & Marketplace
  const biz = await BusinessPage.create({
    name: 'Crescent Artisan Roasters',
    handle: 'crescent_roasters',
    category: 'Food & Beverage',
    description: 'Small-batch specialty coffee roasted in Dubai and shipped globally.',
    website: 'https://crescentroasters.example',
    location: 'Dubai, UAE',
    owner: omar._id,
    admins: [omar._id],
    followers: [layla._id, tariq._id],
    followersCount: 2,
    isVerifiedBusiness: true,
    analytics: { pageViews: 1240, postReach: 4820, inquiriesCount: 38 },
  });

  await MarketplaceListing.insertMany([
    { seller: omar._id, businessPage: biz._id, title: 'Crescent Signature Espresso Blend (1kg)', description: 'Ethically sourced single-origin Arabica beans roasted fresh to order.', price: 34, currency: 'USD', category: 'Food & Coffee', condition: 'new', location: 'Dubai, AE', images: ['https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=700'], verifiedSeller: true },
    { seller: layla._id, title: 'Minimalist Ergonomic Desk Lamp', description: 'Matte anodized aluminum studio lamp with warm/cool dimming.', price: 89, currency: 'USD', category: 'Home & Studio', condition: 'like_new', location: 'Cairo, EG', images: ['https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=700'], verifiedSeller: true },
    { seller: tariq._id, title: 'Mechanical Split Keyboard (Tactile)', description: 'Custom-built wireless split keyboard with PBT keycaps.', price: 165, currency: 'USD', category: 'Electronics', condition: 'good', location: 'Riyadh, SA', images: ['https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=700'], verifiedSeller: true },
  ]);

  // Conversations & Messages
  const convo = await Conversation.create({
    type: 'direct',
    participants: [layla._id, tariq._id],
    admins: [layla._id],
    isEncrypted: false,
  });
  const msg1 = await Message.create({
    conversation: convo._id,
    sender: tariq._id,
    content: 'Hey Layla! Loved your new VEYLO Circle design walkthrough.',
    readBy: [tariq._id],
  });
  const msg2 = await Message.create({
    conversation: convo._id,
    sender: layla._id,
    content: 'Thank you Tariq! Let us collaborate on the Arabic RTL polish this week.',
    readBy: [layla._id, tariq._id],
  });
  convo.lastMessage = msg2._id;
  convo.lastMessageAt = msg2.createdAt;
  await convo.save();

  // Second conversations with unread welcome messages so unread indicators appear immediately
  const welcomeTariqConvo = await Conversation.create({
    type: 'direct',
    participants: [adminUser._id, tariq._id],
    admins: [adminUser._id],
    isEncrypted: false,
  });
  const welcomeTariqMsg = await Message.create({
    conversation: welcomeTariqConvo._id,
    sender: adminUser._id,
    content: 'Welcome to VEYLO, Tariq! Let us know if you have feedback on Knowledge Rooms.',
    readBy: [adminUser._id],
  });
  welcomeTariqConvo.lastMessage = welcomeTariqMsg._id;
  welcomeTariqConvo.lastMessageAt = welcomeTariqMsg.createdAt;
  await welcomeTariqConvo.save();

  const welcomeLaylaConvo = await Conversation.create({
    type: 'direct',
    participants: [adminUser._id, layla._id],
    admins: [adminUser._id],
    isEncrypted: false,
  });
  const welcomeLaylaMsg = await Message.create({
    conversation: welcomeLaylaConvo._id,
    sender: adminUser._id,
    content: 'Welcome to VEYLO, Layla! Your Creator Studio is ready.',
    readBy: [adminUser._id],
  });
  welcomeLaylaConvo.lastMessage = welcomeLaylaMsg._id;
  welcomeLaylaConvo.lastMessageAt = welcomeLaylaMsg.createdAt;
  await welcomeLaylaConvo.save();

  // Notifications & Sample Report
  await Notification.insertMany([
    {
      recipient: layla._id,
      actor: tariq._id,
      type: 'comment',
      title: 'Tariq Al-Otaibi commented on your post',
      body: 'Loved the Privacy-Preserving Human ID breakdown!',
      link: `/posts/${createdPosts[0]._id}`,
    },
    {
      recipient: layla._id,
      actor: adminUser._id,
      type: 'message',
      title: 'New message from Amira Al-Mansoor',
      body: 'Welcome to VEYLO, Layla! Your Creator Studio is ready.',
      link: `/messages?conversation=${welcomeLaylaConvo._id}`,
    },
    {
      recipient: tariq._id,
      actor: layla._id,
      type: 'comment',
      title: 'Layla Hassan commented on your post',
      body: 'Great thoughts on calm feeds and Human ID!',
      link: `/posts/${createdPosts[1]._id}`,
    },
    {
      recipient: tariq._id,
      actor: adminUser._id,
      type: 'message',
      title: 'New message from Amira Al-Mansoor',
      body: 'Welcome to VEYLO, Tariq! Let us know if you have feedback on Knowledge Rooms.',
      link: `/messages?conversation=${welcomeTariqConvo._id}`,
    },
  ]);
  await Report.create({
    reporter: tariq._id,
    targetType: 'post',
    targetId: createdPosts[0]._id,
    reason: 'misleading_context',
    details: 'Sample moderation queue item for local admin dashboard testing.',
    status: 'open',
  });

  logger.info(
    { users: createdUsers.length, posts: createdPosts.length },
    'VEYLO local dev seed complete. Dev login: layla@veylo.app / admin@veylo.app (password: VeyloDev2026!)'
  );
  return { seeded: true, users: createdUsers.length, posts: createdPosts.length };
}

export async function seedIfEmpty() {
  return seedDatabase({ force: false });
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  connectDatabase()
    .then(() => seedDatabase({ force: true }))
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
