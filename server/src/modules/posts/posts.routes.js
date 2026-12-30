import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  Post,
  PostMedia,
  Comment,
  Reaction,
  Bookmark,
  Collection,
  Hashtag,
  User,
  Circle,
  CircleMember,
  Notification,
  Report,
} from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { upload } from '../../middleware/upload.middleware.js';
import { mediaService } from '../../services/media.service.js';
import {
  detectLanguage,
  translateText,
  moderateContent,
  recordTranslationFeedback,
  explainRecommendation,
} from '../../services/ai.service.js';
import { fetchSafeLinkPreview } from '../../services/linkPreview.service.js';
import { canViewProfile, isBlockedBetween } from '../users/users.routes.js';

const router = express.Router();

function extractHashtags(text = '') {
  const matches = text.match(/#([\p{L}\p{N}_]+)/gu) || [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

// POST /api/v1/posts — Create post (supports multipart media uploads or JSON)
router.post(
  '/',
  authenticate,
  upload.array('media', 10),
  asyncHandler(async (req, res) => {
    const {
      type = 'text',
      content = '',
      articleTitle = '',
      visibility = 'public',
      circleId = null,
      groupId = null,
      replyRestriction = 'everyone',
      locationName = '',
      linkUrl = '',
      pollQuestion = '',
      pollOptions = null,
      repostOf = null,
      isQuoteRepost = false,
      isSponsored = false,
      sponsorLabel = '',
      mediaUrls = [],
      linkPreview = null,
    } = req.body || {};

    if (!content && (!req.files || req.files.length === 0) && !repostOf && !pollQuestion && (!mediaUrls || mediaUrls.length === 0)) {
      throw new ApiError(400, 'Post must include text, media, poll, or repost reference', 'EMPTY_POST');
    }

    if (visibility === 'circle' && circleId) {
      const circle = await Circle.findOne({ _id: circleId, owner: req.user._id });
      if (!circle) throw new ApiError(403, 'Invalid or unauthorized circle', 'INVALID_CIRCLE');
    }

    const uploadedMediaIds = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const processed = await mediaService.processUpload(file);
        const mediaDoc = await PostMedia.create({
          owner: req.user._id,
          kind: processed.kind,
          url: processed.url,
          thumbnailUrl: processed.thumbnailUrl || '',
          mimeType: processed.mimeType,
          size: processed.size,
          processingStatus: processed.processingStatus,
          provider: processed.provider,
        });
        uploadedMediaIds.push(mediaDoc._id);
      }
    }

    if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
      for (const url of mediaUrls) {
        if (typeof url === 'string' && url.trim()) {
          const mediaDoc = await PostMedia.create({
            owner: req.user._id,
            kind: url.endsWith('.mp4') ? 'video' : 'image',
            url: url.trim(),
            thumbnailUrl: url.trim(),
          });
          uploadedMediaIds.push(mediaDoc._id);
        }
      }
    }

    const hashtags = extractHashtags(`${articleTitle} ${content}`);
    const language = detectLanguage(content || articleTitle);

    let poll = undefined;
    const parsedOptions = typeof pollOptions === 'string' ? JSON.parse(pollOptions) : pollOptions;
    if (pollQuestion && Array.isArray(parsedOptions) && parsedOptions.length >= 2) {
      poll = {
        question: pollQuestion,
        options: parsedOptions.slice(0, 6).map((opt) => ({
          id: uuidv4().slice(0, 8),
          text: String(opt).trim(),
          votesCount: 0,
        })),
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        voterIds: [],
      };
    }

    const hasAudioUpload = (req.files || []).some((f) => f.mimetype?.startsWith('audio/'));
    let parsedLinkPreview = undefined;
    if (linkPreview) {
      try {
        const obj = typeof linkPreview === 'string' ? JSON.parse(linkPreview) : linkPreview;
        if (obj?.url) {
          parsedLinkPreview = {
            url: String(obj.url).slice(0, 500),
            title: String(obj.title || obj.domain || '').slice(0, 140),
            description: String(obj.description || '').slice(0, 240),
            image: String(obj.image || '').slice(0, 500),
          };
        }
      } catch {
        // ignore invalid linkPreview JSON
      }
    } else if (linkUrl) {
      parsedLinkPreview = { url: linkUrl, title: linkUrl };
    }

    const resolvedType =
      poll
        ? 'poll'
        : hasAudioUpload && type === 'text'
          ? 'voice'
          : uploadedMediaIds.length > 1
            ? 'carousel'
            : uploadedMediaIds.length === 1 && type === 'text'
              ? 'image'
              : parsedLinkPreview && type === 'text'
                ? 'link'
                : type;

    const post = await Post.create({
      author: req.user._id,
      type: resolvedType,
      content,
      articleTitle,
      language,
      media: uploadedMediaIds,
      hashtags,
      visibility,
      circle: visibility === 'circle' ? circleId : null,
      group: groupId || null,
      replyRestriction,
      location: locationName ? { name: locationName, countryCode: req.user.countryCode } : undefined,
      linkPreview: parsedLinkPreview,
      poll,
      repostOf: repostOf || null,
      isQuoteRepost: Boolean(isQuoteRepost),
      isSponsored: Boolean(isSponsored),
      sponsorLabel: isSponsored ? sponsorLabel || 'Sponsored' : '',
    });

    if (uploadedMediaIds.length > 0) {
      await PostMedia.updateMany({ _id: { $in: uploadedMediaIds } }, { post: post._id });
    }

    await User.findByIdAndUpdate(req.user._id, { $inc: { 'stats.postsCount': 1 } });

    if (repostOf) {
      const orig = await Post.findByIdAndUpdate(repostOf, { $inc: { 'stats.repostsCount': 1 } });
      if (orig && String(orig.author) !== String(req.user._id)) {
        const notif = await Notification.create({
          recipient: orig.author,
          actor: req.user._id,
          type: 'repost',
          title: `${req.user.fullName} reposted your post`,
          link: `/posts/${repostOf}`,
        });
        req.app.get('io')?.to(`user:${orig.author}`).emit('notification:new', notif);
      }
    }

    for (const tag of hashtags) {
      await Hashtag.findOneAndUpdate(
        { tag },
        { $inc: { postsCount: 1, recentCount: 1 }, lastUsedAt: new Date() },
        { upsert: true }
      );
    }

    // AI moderation assist: never auto-censor opinions — route flagged signals to human review
    const modSignal = await moderateContent({ text: `${articleTitle} ${content}` });
    if (modSignal.flagged) {
      await Report.create({
        reporter: req.user._id,
        targetType: 'post',
        targetId: post._id,
        reason: modSignal.reason || 'other',
        status: 'in_review',
        details: `[AI Moderation Assist - ${modSignal.provider}] Routed for human review: ${modSignal.categories.join(', ')}`,
      });
    }

    const populated = await Post.findById(post._id)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role reputation')
      .populate('media')
      .populate({
        path: 'repostOf',
        populate: { path: 'author', select: 'fullName username avatarUrl isVerifiedHuman' },
      });

    if (populated && populated.visibility === 'public') {
      req.app.get('io')?.emit('post:new', {
        post: populated,
        authorId: String(req.user._id),
      });
    }

    res.status(201).json({ success: true, data: populated });
  })
);

// POST /api/v1/posts/link-preview — SSRF-safe OpenGraph metadata unfurling
router.post(
  '/link-preview',
  authenticate,
  asyncHandler(async (req, res) => {
    const preview = await fetchSafeLinkPreview(req.body?.url);
    res.json({ success: true, data: preview });
  })
);

// GET /api/v1/posts/:postId
router.get(
  '/:postId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const post = await Post.findOne({ _id: req.params.postId, isDeleted: false })
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role isPrivate')
      .populate('media')
      .populate('contextNotes.author', 'fullName username isVerifiedHuman')
      .populate({
        path: 'repostOf',
        populate: { path: 'author', select: 'fullName username avatarUrl isVerifiedHuman' },
      });

    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');

    // Enforce visibility & privacy boundaries
    if (post.visibility === 'private' && (!req.user || String(req.user._id) !== String(post.author._id))) {
      throw new ApiError(403, 'This post is private', 'PRIVATE_POST');
    }
    if (post.visibility === 'circle' && post.circle) {
      const isOwner = req.user && String(req.user._id) === String(post.author._id);
      const isMember =
        req.user &&
        (await CircleMember.exists({ circle: post.circle, member: req.user._id }));
      if (!isOwner && !isMember) {
        throw new ApiError(403, 'This post is restricted to a VEYLO Circle', 'CIRCLE_RESTRICTED');
      }
    }
    if (!(await canViewProfile(req.user, post.author))) {
      throw new ApiError(403, 'Author profile is private', 'PRIVATE_PROFILE');
    }

    await Post.findByIdAndUpdate(post._id, { $inc: { 'stats.viewsCount': 1 } });

    let viewerReaction = null;
    let viewerBookmarked = false;
    if (req.user) {
      const [reactionDoc, bookmarkDoc] = await Promise.all([
        Reaction.findOne({ user: req.user._id, targetType: 'post', targetId: post._id }),
        Bookmark.findOne({ user: req.user._id, post: post._id }),
      ]);
      viewerReaction = reactionDoc?.type || null;
      viewerBookmarked = Boolean(bookmarkDoc);
    }

    res.json({
      success: true,
      data: {
        ...post.toObject(),
        viewerReaction,
        viewerBookmarked,
      },
    });
  })
);

// PATCH /api/v1/posts/:postId — Edit post (preserves editHistory for Context Before Sharing)
router.patch(
  '/:postId',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findOne({ _id: req.params.postId, isDeleted: false });
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    if (String(post.author) !== String(req.user._id)) {
      throw new ApiError(403, 'You can only edit your own posts', 'FORBIDDEN');
    }

    const contentChanged = req.body.content !== undefined && req.body.content !== post.content;
    const titleChanged = req.body.articleTitle !== undefined && req.body.articleTitle !== post.articleTitle;

    if (contentChanged || titleChanged) {
      const previousSnapshot = post.articleTitle
        ? `[${post.articleTitle}]\n${post.content}`
        : post.content;
      post.editHistory.push({ previousContent: previousSnapshot, editedAt: new Date() });
      if (contentChanged) post.content = req.body.content;
      if (titleChanged) post.articleTitle = req.body.articleTitle;
      post.hashtags = extractHashtags(`${post.articleTitle} ${post.content}`);
      post.language = detectLanguage(post.content || post.articleTitle);
      post.isEdited = true;
    }
    if (req.body.visibility) post.visibility = req.body.visibility;
    if (req.body.replyRestriction) post.replyRestriction = req.body.replyRestriction;
    await post.save();

    const populated = await Post.findById(post._id)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role reputation')
      .populate('media')
      .populate('circle', 'name color')
      .populate('group', 'name slug')
      .populate('contextNotes.author', 'fullName username isVerifiedHuman')
      .populate({
        path: 'repostOf',
        populate: { path: 'author', select: 'fullName username avatarUrl isVerifiedHuman' },
      });

    res.json({ success: true, data: populated });
  })
);

// DELETE /api/v1/posts/:postId
router.delete(
  '/:postId',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.postId);
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    const isOwner = String(post.author) === String(req.user._id);
    const isMod = ['admin', 'moderator'].includes(req.user.role);
    if (!isOwner && !isMod) {
      throw new ApiError(403, 'Not authorized to delete this post', 'FORBIDDEN');
    }
    post.isDeleted = true;
    await post.save();
    await User.findByIdAndUpdate(post.author, { $inc: { 'stats.postsCount': -1 } });
    res.json({ success: true, message: 'Post deleted' });
  })
);

// POST /api/v1/posts/:postId/react
router.post(
  '/:postId/react',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findOne({ _id: req.params.postId, isDeleted: false });
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    if (await isBlockedBetween(req.user._id, post.author)) {
      throw new ApiError(403, 'Cannot interact with a blocked user', 'USER_BLOCKED');
    }

    const type = req.body?.type || 'like';
    const existing = await Reaction.findOne({
      user: req.user._id,
      targetType: 'post',
      targetId: post._id,
    });

    if (existing) {
      if (existing.type === type) {
        await existing.deleteOne();
        await Post.findByIdAndUpdate(post._id, { $inc: { 'stats.likesCount': -1 } });
        return res.json({ success: true, data: { reacted: false, type: null } });
      }
      existing.type = type;
      await existing.save();
      return res.json({ success: true, data: { reacted: true, type } });
    }

    await Reaction.create({
      user: req.user._id,
      targetType: 'post',
      targetId: post._id,
      type,
    });
    await Post.findByIdAndUpdate(post._id, { $inc: { 'stats.likesCount': 1 } });

    if (String(post.author) !== String(req.user._id)) {
      const notif = await Notification.create({
        recipient: post.author,
        actor: req.user._id,
        type: 'like',
        title: `${req.user.fullName} reacted (${type}) to your post`,
        link: `/posts/${post._id}`,
      });
      req.app.get('io')?.to(`user:${post.author}`).emit('notification:new', notif);
    }

    res.json({ success: true, data: { reacted: true, type } });
  })
);

// POST /api/v1/posts/link-preview — SSRF-safe OpenGraph metadata unfurling
router.post(
  '/link-preview',
  authenticate,
  asyncHandler(async (req, res) => {
    const preview = await fetchSafeLinkPreview(req.body?.url);
    res.json({ success: true, data: preview });
  })
);

// GET /api/v1/posts/:postId/comments
router.get(
  '/:postId/comments',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const comments = await Comment.find({ post: req.params.postId, isDeleted: false })
      .sort({ createdAt: 1 })
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role');

    const likedSet = new Set();
    if (req.user && comments.length > 0) {
      const likes = await Reaction.find({
        user: req.user._id,
        targetType: 'comment',
        targetId: { $in: comments.map((c) => c._id) },
      }).select('targetId');
      likes.forEach((l) => likedSet.add(String(l.targetId)));
    }

    const enriched = comments.map((c) => ({
      ...c.toObject(),
      viewerLiked: likedSet.has(String(c._id)),
    }));
    res.json({ success: true, data: enriched });
  })
);

// POST /api/v1/posts/:postId/comments
router.post(
  '/:postId/comments',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findOne({ _id: req.params.postId, isDeleted: false });
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    if (await isBlockedBetween(req.user._id, post.author)) {
      throw new ApiError(403, 'Cannot comment on a blocked user post', 'USER_BLOCKED');
    }
    if (post.replyRestriction === 'nobody' && String(post.author) !== String(req.user._id)) {
      throw new ApiError(403, 'Replies are disabled on this post', 'REPLIES_DISABLED');
    }

    const content = String(req.body?.content || '').trim();
    if (!content) throw new ApiError(400, 'Comment text is required', 'EMPTY_COMMENT');

    const parentCommentId = req.body?.parentComment || null;
    let parentDoc = null;
    if (parentCommentId) {
      parentDoc = await Comment.findOne({
        _id: parentCommentId,
        post: post._id,
        isDeleted: false,
      });
      if (!parentDoc) {
        throw new ApiError(404, 'Parent comment not found', 'COMMENT_NOT_FOUND');
      }
    }

    const comment = await Comment.create({
      post: post._id,
      author: req.user._id,
      parentComment: parentDoc ? parentDoc._id : null,
      content,
      language: detectLanguage(content),
    });

    await Post.findByIdAndUpdate(post._id, { $inc: { 'stats.commentsCount': 1 } });
    if (parentDoc) {
      await Comment.findByIdAndUpdate(parentDoc._id, { $inc: { repliesCount: 1 } });
    }

    if (String(post.author) !== String(req.user._id)) {
      const notif = await Notification.create({
        recipient: post.author,
        actor: req.user._id,
        type: parentDoc ? 'reply' : 'comment',
        title: `${req.user.fullName} commented on your post`,
        body: content.slice(0, 120),
        link: `/posts/${post._id}`,
      });
      req.app.get('io')?.to(`user:${post.author}`).emit('notification:new', notif);
    }

    if (
      parentDoc &&
      String(parentDoc.author) !== String(req.user._id) &&
      String(parentDoc.author) !== String(post.author)
    ) {
      const replyNotif = await Notification.create({
        recipient: parentDoc.author,
        actor: req.user._id,
        type: 'reply',
        title: `${req.user.fullName} replied to your comment`,
        body: content.slice(0, 120),
        link: `/posts/${post._id}`,
      });
      req.app.get('io')?.to(`user:${parentDoc.author}`).emit('notification:new', replyNotif);
    }

    const populated = await Comment.findById(comment._id).populate(
      'author',
      'fullName username avatarUrl isVerifiedHuman role'
    );
    res.status(201).json({
      success: true,
      data: { ...populated.toObject(), viewerLiked: false },
    });
  })
);

// POST /api/v1/posts/comments/:commentId/like
router.post(
  '/comments/:commentId/like',
  authenticate,
  asyncHandler(async (req, res) => {
    const comment = await Comment.findOne({ _id: req.params.commentId, isDeleted: false });
    if (!comment) throw new ApiError(404, 'Comment not found', 'COMMENT_NOT_FOUND');

    const existing = await Reaction.findOne({
      user: req.user._id,
      targetType: 'comment',
      targetId: comment._id,
    });

    if (existing) {
      await existing.deleteOne();
      comment.likesCount = Math.max(0, (comment.likesCount || 0) - 1);
      await comment.save();
      return res.json({ success: true, data: { liked: false, likesCount: comment.likesCount } });
    }

    await Reaction.create({
      user: req.user._id,
      targetType: 'comment',
      targetId: comment._id,
      type: 'like',
    });
    comment.likesCount = (comment.likesCount || 0) + 1;
    await comment.save();
    res.json({ success: true, data: { liked: true, likesCount: comment.likesCount } });
  })
);

// DELETE /api/v1/posts/comments/:commentId
router.delete(
  '/comments/:commentId',
  authenticate,
  asyncHandler(async (req, res) => {
    const comment = await Comment.findOne({ _id: req.params.commentId, isDeleted: false });
    if (!comment) throw new ApiError(404, 'Comment not found', 'COMMENT_NOT_FOUND');

    const post = await Post.findById(comment.post);
    const isCommentAuthor = String(comment.author) === String(req.user._id);
    const isPostAuthor = post && String(post.author) === String(req.user._id);
    const isMod = ['admin', 'moderator'].includes(req.user.role);
    if (!isCommentAuthor && !isPostAuthor && !isMod) {
      throw new ApiError(403, 'Not authorized to delete this comment', 'FORBIDDEN');
    }

    comment.isDeleted = true;
    await comment.save();

    if (post && (post.stats?.commentsCount || 0) > 0) {
      await Post.findByIdAndUpdate(post._id, { $inc: { 'stats.commentsCount': -1 } });
    }
    if (comment.parentComment) {
      await Comment.findOneAndUpdate(
        { _id: comment.parentComment, repliesCount: { $gt: 0 } },
        { $inc: { repliesCount: -1 } }
      );
    }

    res.json({ success: true });
  })
);

// POST /api/v1/posts/:postId/poll/vote
router.post(
  '/:postId/poll/vote',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.postId);
    if (!post || !post.poll) throw new ApiError(404, 'Poll not found', 'POLL_NOT_FOUND');
    if (post.poll.voterIds.some((id) => String(id) === String(req.user._id))) {
      throw new ApiError(400, 'You have already voted in this poll', 'ALREADY_VOTED');
    }
    const opt = post.poll.options.find((o) => o.id === req.body?.optionId);
    if (!opt) throw new ApiError(400, 'Invalid poll option', 'INVALID_OPTION');

    opt.votesCount += 1;
    post.poll.voterIds.push(req.user._id);
    await post.save();
    res.json({ success: true, data: post.poll });
  })
);

// POST /api/v1/posts/:postId/bookmark
router.post(
  '/:postId/bookmark',
  authenticate,
  asyncHandler(async (req, res) => {
    const existing = await Bookmark.findOne({ user: req.user._id, post: req.params.postId });
    if (existing) {
      await existing.deleteOne();
      await Post.findByIdAndUpdate(req.params.postId, { $inc: { 'stats.bookmarksCount': -1 } });
      return res.json({ success: true, data: { bookmarked: false } });
    }
    await Bookmark.create({
      user: req.user._id,
      post: req.params.postId,
      collectionRef: req.body?.collectionId || null,
    });
    await Post.findByIdAndUpdate(req.params.postId, { $inc: { 'stats.bookmarksCount': 1 } });
    res.json({ success: true, data: { bookmarked: true } });
  })
);

// GET /api/v1/posts/bookmarks/list
router.get(
  '/bookmarks/list',
  authenticate,
  asyncHandler(async (req, res) => {
    const bookmarks = await Bookmark.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'post',
        populate: [
          { path: 'author', select: 'fullName username avatarUrl isVerifiedHuman role' },
          { path: 'media' },
        ],
      });
    res.json({ success: true, data: bookmarks.filter((b) => b.post && !b.post.isDeleted) });
  })
);

// Collections CRUD
router.get(
  '/collections/list',
  authenticate,
  asyncHandler(async (req, res) => {
    const cols = await Collection.find({
      $or: [{ owner: req.user._id }, { contributors: req.user._id }],
    }).sort({ createdAt: -1 });
    res.json({ success: true, data: cols });
  })
);

router.post(
  '/collections',
  authenticate,
  asyncHandler(async (req, res) => {
    const col = await Collection.create({
      owner: req.user._id,
      name: req.body.name,
      description: req.body.description || '',
      isPublic: Boolean(req.body.isPublic),
    });
    res.status(201).json({ success: true, data: col });
  })
);

// POST /api/v1/posts/:postId/context-notes (Context Before Sharing)
router.post(
  '/:postId/context-notes',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.postId);
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    const summary = String(req.body?.summary || '').trim();
    if (summary.length < 10) {
      throw new ApiError(400, 'Context summary must be at least 10 characters', 'INVALID_CONTEXT');
    }
    const sources = Array.isArray(req.body?.sources) ? req.body.sources.filter(Boolean) : [];
    post.contextNotes.push({
      author: req.user._id,
      summary,
      sources,
      status: 'approved',
    });
    await post.save();

    // Reward contribution reputation for citing reliable sources
    if (sources.length > 0) {
      await User.findByIdAndUpdate(req.user._id, {
        $inc: { 'reputation.citedSources': 1, 'reputation.score': 5 },
      });
    }

    res.status(201).json({ success: true, data: post.contextNotes });
  })
);

// POST /api/v1/posts/:postId/translate (Universal Language — never mutates original text)
router.post(
  '/:postId/translate',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.postId);
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    const targetLang = req.body?.targetLang || 'en';
    const result = await translateText({
      text: post.content,
      targetLang,
      sourceLang: post.language,
    });
    res.json({ success: true, data: result });
  })
);

// POST /api/v1/posts/:postId/translation-feedback (Universal Language quality tuning)
router.post(
  '/:postId/translation-feedback',
  authenticate,
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.postId).select('language');
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    const rating = req.body?.rating === 'helpful' ? 'helpful' : req.body?.rating === 'needs_improvement' ? 'needs_improvement' : null;
    if (!rating) {
      throw new ApiError(400, 'Rating must be helpful or needs_improvement', 'INVALID_RATING');
    }
    await recordTranslationFeedback({
      userId: req.user._id,
      postId: post._id,
      sourceLang: post.language,
      targetLang: req.body?.targetLang || 'en',
      rating,
      notes: req.body?.notes || '',
    });
    res.json({ success: true, data: { recorded: true, rating } });
  })
);

// POST /api/v1/posts/link-preview — SSRF-safe OpenGraph metadata unfurling
router.post(
  '/link-preview',
  authenticate,
  asyncHandler(async (req, res) => {
    const preview = await fetchSafeLinkPreview(req.body?.url);
    res.json({ success: true, data: preview });
  })
);

// GET /api/v1/posts/:postId/why-recommended (My Feed, My Rules transparency)
router.get(
  '/:postId/why-recommended',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.postId).populate('author', 'isVerifiedHuman username');
    if (!post) throw new ApiError(404, 'Post not found', 'POST_NOT_FOUND');
    const lang = req.query.lang === 'ar' ? 'ar' : 'en';
    const reasons = explainRecommendation(post, req.user, lang);
    res.json({ success: true, data: { reasons } });
  })
);

export default router;
