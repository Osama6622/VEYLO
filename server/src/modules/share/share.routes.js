import express from 'express';
import mongoose from 'mongoose';
import { Post, User } from '../../models/index.js';
import { env } from '../../config/env.js';

const router = express.Router();

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getClientBaseUrl() {
  const first = (env.clientUrl || 'http://localhost:5173').split(',')[0].trim();
  return first.replace(/\/+$/, '');
}

function renderSharePage({
  title,
  description,
  image = '',
  url,
  redirectUrl,
  ogType = 'website',
}) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description.slice(0, 220));
  const safeUrl = escapeHtml(url);
  const safeRedirect = escapeHtml(redirectUrl);
  const safeImage = image ? escapeHtml(image) : '';
  const safeType = escapeHtml(ogType);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <meta property="og:site_name" content="VEYLO" />
  <meta property="og:type" content="${safeType}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeUrl}" />
  ${safeImage ? `<meta property="og:image" content="${safeImage}" />` : ''}
  <meta name="twitter:card" content="${safeImage ? 'summary_large_image' : 'summary'}" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  ${safeImage ? `<meta name="twitter:image" content="${safeImage}" />` : ''}
  <meta http-equiv="refresh" content="0;url=${safeRedirect}" />
</head>
<body style="font-family: system-ui, sans-serif; padding: 2rem; text-align: center; background: #0b0e14; color: #f1f5f9;">
  <h1 style="font-size: 1.25rem; margin-bottom: 0.75rem;">${safeTitle}</h1>
  <p style="color: #94a3b8; max-width: 480px; margin: 0 auto 1.25rem;">${safeDesc}</p>
  <a href="${safeRedirect}" style="display: inline-block; padding: 0.65rem 1.4rem; border-radius: 999px; background: #4f46e5; color: #fff; text-decoration: none; font-weight: 600;">Open on VEYLO</a>
</body>
</html>`;
}

// GET /share/post/:id — Dynamic OpenGraph card for public posts only
router.get('/post/:id', async (req, res) => {
  const clientBase = getClientBaseUrl();
  const postId = String(req.params.id || '').trim();
  const shareUrl = `${clientBase}/share/post/${encodeURIComponent(postId)}`;
  const redirectUrl = `${clientBase}/posts/${encodeURIComponent(postId)}`;

  const generic = () =>
    res
      .status(200)
      .type('html')
      .send(
        renderSharePage({
          title: 'VEYLO — Connect. Share. Belong.',
          description: 'Join the trusted global social network powered by VEYLO Human ID.',
          image: `${clientBase}/favicon.svg`,
          url: shareUrl,
          redirectUrl,
          ogType: 'website',
        })
      );

  if (!mongoose.Types.ObjectId.isValid(postId)) {
    return generic();
  }

  try {
    const post = await Post.findById(postId)
      .populate('author', 'fullName username avatarUrl isPrivate status')
      .populate('media', 'kind url thumbnailUrl');

    // Privacy guard: NEVER leak private, circle, followers-only, deleted, or private-account posts
    if (
      !post ||
      post.isDeleted ||
      post.visibility !== 'public' ||
      !post.author ||
      post.author.isPrivate ||
      post.author.status !== 'active'
    ) {
      return generic();
    }

    const firstImg = (post.media || []).find((m) => m.kind === 'image' && m.url);
    const rawImage = firstImg?.url || post.linkPreview?.image || post.author.avatarUrl || `${clientBase}/favicon.svg`;
    const absoluteImage = /^https?:\/\//i.test(rawImage)
      ? rawImage
      : `${clientBase}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;

    const headline = post.articleTitle
      ? `${post.articleTitle} — ${post.author.fullName}`
      : `${post.author.fullName} (@${post.author.username}) on VEYLO`;
    const body = post.content?.trim() || 'View this post on VEYLO.';

    return res
      .status(200)
      .type('html')
      .send(
        renderSharePage({
          title: headline,
          description: body,
          image: absoluteImage,
          url: shareUrl,
          redirectUrl,
          ogType: 'article',
        })
      );
  } catch {
    return generic();
  }
});

// GET /share/profile/:username — Dynamic OpenGraph card for profiles
router.get('/profile/:username', async (req, res) => {
  const clientBase = getClientBaseUrl();
  const username = String(req.params.username || '').trim().toLowerCase();
  const shareUrl = `${clientBase}/share/profile/${encodeURIComponent(username)}`;
  const redirectUrl = `${clientBase}/profile/${encodeURIComponent(username)}`;

  try {
    const user = await User.findOne({ username, status: 'active' }).select(
      'fullName username avatarUrl bio isPrivate isVerifiedHuman'
    );
    if (!user) {
      return res
        .status(200)
        .type('html')
        .send(
          renderSharePage({
            title: 'VEYLO — Connect. Share. Belong.',
            description: 'The trusted global social network powered by VEYLO Human ID.',
            image: `${clientBase}/favicon.svg`,
            url: shareUrl,
            redirectUrl,
          })
        );
    }

    const rawAvatar = user.avatarUrl || `${clientBase}/favicon.svg`;
    const absoluteImage = /^https?:\/\//i.test(rawAvatar)
      ? rawAvatar
      : `${clientBase}${rawAvatar.startsWith('/') ? '' : '/'}${rawAvatar}`;

    const description = user.isPrivate
      ? `Connect with @${user.username} on VEYLO — Connect. Share. Belong.`
      : user.bio?.trim() || `Follow ${user.fullName} (@${user.username}) on VEYLO.`;

    return res
      .status(200)
      .type('html')
      .send(
        renderSharePage({
          title: `${user.fullName} (@${user.username}) on VEYLO`,
          description,
          image: absoluteImage,
          url: shareUrl,
          redirectUrl,
          ogType: 'profile',
        })
      );
  } catch {
    return res.redirect(redirectUrl);
  }
});

// GET /share/join/:username — Branded invite OpenGraph card
router.get('/join/:username', async (req, res) => {
  const clientBase = getClientBaseUrl();
  const username = String(req.params.username || '').trim().toLowerCase();
  const shareUrl = `${clientBase}/share/join/${encodeURIComponent(username)}`;
  const redirectUrl = `${clientBase}/join/${encodeURIComponent(username)}`;

  try {
    const user = await User.findOne({ username, status: 'active' }).select(
      'fullName username avatarUrl isVerifiedHuman'
    );
    const title = user
      ? `Join ${user.fullName} on VEYLO — 1 Person = 1 Verified Human`
      : 'Join VEYLO — Connect. Share. Belong.';
    const description = user
      ? `${user.fullName} (@${user.username}) invited you to VEYLO, the bot-free global social network with full feed control and bilingual EN/AR support.`
      : 'The trusted global social network powered by VEYLO Human ID.';
    const rawAvatar = user?.avatarUrl || `${clientBase}/favicon.svg`;
    const absoluteImage = /^https?:\/\//i.test(rawAvatar)
      ? rawAvatar
      : `${clientBase}${rawAvatar.startsWith('/') ? '' : '/'}${rawAvatar}`;

    return res
      .status(200)
      .type('html')
      .send(
        renderSharePage({
          title,
          description,
          image: absoluteImage,
          url: shareUrl,
          redirectUrl,
          ogType: 'website',
        })
      );
  } catch {
    return res.redirect(redirectUrl);
  }
});

export default router;
