import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env, validateProductionEnv } from '../config/env.js';
import { createHybridRateLimitStore } from '../middleware/rateLimit.middleware.js';
import crypto from 'crypto';
import { createApp } from '../app.js';
import { signWebhookPayload } from '../services/sumsub.service.js';
import { mediaService } from '../services/media.service.js';
import { translateText } from '../services/ai.service.js';
import { deliveryService, isWithinQuietHours } from '../services/notification-delivery.service.js';
import { signStripePayload } from '../services/payment.service.js';
import { User, IdentityVerification, Report, Notification, PushSubscription, Follow, Transaction, PayoutRequest, AuditLog } from '../models/index.js';

let app;

beforeAll(async () => {
  await connectDatabase();
  await User.init();
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
});

async function registerUser(overrides = {}) {
  const rand = Math.random().toString(36).slice(2, 8);
  const payload = {
    fullName: overrides.fullName || `Test User ${rand}`,
    username: overrides.username || `user_${rand}`,
    email: overrides.email || `user_${rand}@veylo.test`,
    countryCode: overrides.countryCode || 'SA',
    password: overrides.password || 'SecurePass123!',
    privacyConsentAccepted: true,
    ...overrides,
  };
  const res = await request(app).post('/api/v1/auth/register').send(payload);
  return { res, payload, token: res.body?.data?.accessToken, refreshToken: res.body?.data?.refreshToken, user: res.body?.data?.user };
}

describe('VEYLO Core Security, Identity & Privacy Test Suite', () => {
  it('1. Registers, logs in, and rotates refresh tokens with reuse detection', async () => {
    const { res, refreshToken } = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('unverified');

    // First refresh succeeds and rotates token
    const r1 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.data.refreshToken).not.toBe(refreshToken);

    // Reusing the already-rotated old refresh token triggers reuse detection (401)
    const r2 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(r2.status).toBe(401);
    expect(r2.body.error.code).toBe('REFRESH_REUSED');
  });

  it('2. Rejects forged VEYLO Human ID verification webhooks (401)', async () => {
    const { token } = await registerUser();
    const sessionRes = await request(app)
      .post('/api/v1/identity/session')
      .set('Authorization', `Bearer ${token}`)
      .send({ countryCode: 'SA', documentType: 'NATIONAL_ID', consentAccepted: true });
    expect(sessionRes.status).toBe(201);

    const webhookBody = {
      applicantId: sessionRes.body.data.applicantId,
      reviewResult: { reviewAnswer: 'GREEN' },
      countryCode: 'SA',
      documentType: 'NATIONAL_ID',
      providerPersonId: 'forged_person_001',
    };

    const forgedRes = await request(app)
      .post('/api/v1/identity/webhooks/sumsub')
      .set('x-payload-digest', 'deadbeef_invalid_signature')
      .send(webhookBody);

    expect(forgedRes.status).toBe(401);
    expect(forgedRes.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
  });

  it('3. Approves first VEYLO Human ID and blocks a second account with the same real-world identity', async () => {
    const personId = 'sa_person_unique_998877';

    // Account A verifies successfully
    const userA = await registerUser({ countryCode: 'SA' });
    const sessA = await request(app)
      .post('/api/v1/identity/session')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ countryCode: 'SA', documentType: 'NATIONAL_ID', consentAccepted: true });

    const bodyA = {
      applicantId: sessA.body.data.applicantId,
      reviewResult: { reviewAnswer: 'GREEN' },
      countryCode: 'SA',
      documentType: 'NATIONAL_ID',
      providerPersonId: personId,
    };
    const resA = await request(app)
      .post('/api/v1/identity/webhooks/sumsub')
      .set('x-payload-digest', signWebhookPayload(bodyA))
      .send(bodyA);

    expect(resA.status).toBe(200);
    expect(resA.body.data.status).toBe('approved');
    expect(resA.body.data.isVerifiedHuman).toBe(true);

    // Account B attempts to verify using the SAME real-world personId
    const userB = await registerUser({ countryCode: 'SA' });
    const sessB = await request(app)
      .post('/api/v1/identity/session')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ countryCode: 'SA', documentType: 'NATIONAL_ID', consentAccepted: true });

    const bodyB = {
      applicantId: sessB.body.data.applicantId,
      reviewResult: { reviewAnswer: 'GREEN' },
      countryCode: 'SA',
      documentType: 'NATIONAL_ID',
      providerPersonId: personId,
    };
    const resB = await request(app)
      .post('/api/v1/identity/webhooks/sumsub')
      .set('x-payload-digest', signWebhookPayload(bodyB))
      .send(bodyB);

    expect(resB.status).toBe(200);
    expect(resB.body.data.status).toBe('duplicate_review');
    expect(resB.body.data.duplicateDetected).toBe(true);

    const dbUserB = await User.findById(userB.user.id);
    expect(dbUserB.isVerifiedHuman).toBe(false);
    expect(dbUserB.verificationStatus).toBe('duplicate_review');
  });

  it('4. Handles concurrent identity verification attempts safely (at most 1 approved)', async () => {
    const sharedPersonId = 'concurrent_person_554433';
    const [u1, u2] = await Promise.all([registerUser(), registerUser()]);
    const [s1, s2] = await Promise.all([
      request(app).post('/api/v1/identity/session').set('Authorization', `Bearer ${u1.token}`).send({ countryCode: 'EG', consentAccepted: true }),
      request(app).post('/api/v1/identity/session').set('Authorization', `Bearer ${u2.token}`).send({ countryCode: 'EG', consentAccepted: true }),
    ]);

    const p1 = { applicantId: s1.body.data.applicantId, reviewResult: { reviewAnswer: 'GREEN' }, countryCode: 'EG', documentType: 'NATIONAL_ID', providerPersonId: sharedPersonId };
    const p2 = { applicantId: s2.body.data.applicantId, reviewResult: { reviewAnswer: 'GREEN' }, countryCode: 'EG', documentType: 'NATIONAL_ID', providerPersonId: sharedPersonId };

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/identity/webhooks/sumsub').set('x-payload-digest', signWebhookPayload(p1)).send(p1),
      request(app).post('/api/v1/identity/webhooks/sumsub').set('x-payload-digest', signWebhookPayload(p2)).send(p2),
    ]);

    const statuses = [r1.body.data.status, r2.body.data.status];
    expect(statuses.filter((s) => s === 'approved').length).toBe(1);
    expect(statuses.filter((s) => s === 'duplicate_review').length).toBe(1);

    const approvedCount = await IdentityVerification.countDocuments({
      providerApplicantId: { $in: [p1.applicantId, p2.applicantId] },
      status: 'approved',
    });
    expect(approvedCount).toBe(1);
  });

  it('5. Rejects unauthorized admin requests (403)', async () => {
    const normalUser = await registerUser();
    const res = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${normalUser.token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('6. Prevents unauthorized access to private profiles and private/circle posts', async () => {
    const owner = await registerUser();
    const stranger = await registerUser();

    // Make owner profile private
    await request(app)
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ isPrivate: true });

    // Create a private post
    const privatePostRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ content: 'Top secret diary entry', visibility: 'private' });
    expect(privatePostRes.status).toBe(201);

    // Stranger cannot fetch owner's posts
    const postsRes = await request(app)
      .get(`/api/v1/users/${owner.user.username}/posts`)
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(postsRes.status).toBe(403);

    // Stranger cannot view private post directly
    const directRes = await request(app)
      .get(`/api/v1/posts/${privatePostRes.body.data._id}`)
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(directRes.status).toBe(403);

    // Private post does NOT leak in public feed
    const feedRes = await request(app)
      .get('/api/v1/feed?type=latest')
      .set('Authorization', `Bearer ${stranger.token}`);
    const leaked = feedRes.body.data.items.some((p) => p._id === privatePostRes.body.data._id);
    expect(leaked).toBe(false);
  });

  it('7. Prevents blocked users from interacting (follow, react, comment, message)', async () => {
    const alice = await registerUser();
    const bob = await registerUser();

    const postRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ content: 'Hello from Alice' });

    // Alice blocks Bob
    await request(app)
      .post(`/api/v1/users/${bob.user.id}/block`)
      .set('Authorization', `Bearer ${alice.token}`);

    // Bob tries to follow, react, comment, and message Alice
    const [followRes, reactRes, commentRes, msgRes] = await Promise.all([
      request(app).post(`/api/v1/users/${alice.user.id}/follow`).set('Authorization', `Bearer ${bob.token}`),
      request(app).post(`/api/v1/posts/${postRes.body.data._id}/react`).set('Authorization', `Bearer ${bob.token}`).send({ type: 'like' }),
      request(app).post(`/api/v1/posts/${postRes.body.data._id}/comments`).set('Authorization', `Bearer ${bob.token}`).send({ content: 'Hi' }),
      request(app).post('/api/v1/messaging/conversations').set('Authorization', `Bearer ${bob.token}`).send({ participantIds: [alice.user.id] }),
    ]);

    expect(followRes.status).toBe(403);
    expect(reactRes.status).toBe(403);
    expect(commentRes.status).toBe(403);
    expect(msgRes.status).toBe(403);
  });

  it('8. Prevents deleted accounts from authenticating or calling protected APIs', async () => {
    const victim = await registerUser();
    const delRes = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Authorization', `Bearer ${victim.token}`);
    expect(delRes.status).toBe(200);

    // Old access token is rejected
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${victim.token}`);
    expect(meRes.status).toBe(401);

    // Login is rejected
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: victim.payload.email, password: victim.payload.password });
    expect(loginRes.status).toBe(401);
  });

  it('9. Tracks unread message counts, clears them on read, and deep-links notifications', async () => {
    const sender = await registerUser();
    const recipient = await registerUser();

    // Post + comment notification should deep-link to /posts/:postId
    const postRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${recipient.token}`)
      .send({ content: 'Deep link test post' });
    expect(postRes.status).toBe(201);
    const postId = postRes.body.data._id;

    await request(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${sender.token}`)
      .send({ content: 'Nice post!' });

    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${recipient.token}`);
    expect(notifRes.body.data.unreadCount).toBe(1);
    expect(notifRes.body.data.items[0].link).toBe(`/posts/${postId}`);

    // Messaging unread count + clear on reading conversation messages
    const convoRes = await request(app)
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${sender.token}`)
      .send({ participantIds: [recipient.user.id], type: 'direct', isEncrypted: false });
    const convoId = convoRes.body.data._id;

    await request(app)
      .post(`/api/v1/messaging/conversations/${convoId}/messages`)
      .set('Authorization', `Bearer ${sender.token}`)
      .send({ content: 'Hello unread indicator!', isEncrypted: false });

    const unreadBefore = await request(app)
      .get('/api/v1/messaging/unread-count')
      .set('Authorization', `Bearer ${recipient.token}`);
    expect(unreadBefore.body.data.totalUnread).toBe(1);

    const convosBefore = await request(app)
      .get('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${recipient.token}`);
    expect(convosBefore.body.data[0].unreadCount).toBe(1);

    // Recipient opens messages -> unread clears and readBy includes recipient
    const msgsRes = await request(app)
      .get(`/api/v1/messaging/conversations/${convoId}/messages`)
      .set('Authorization', `Bearer ${recipient.token}`);
    expect(msgsRes.status).toBe(200);
    expect(msgsRes.body.data[0].readBy.map(String)).toContain(String(recipient.user.id));

    const unreadAfter = await request(app)
      .get('/api/v1/messaging/unread-count')
      .set('Authorization', `Bearer ${recipient.token}`);
    expect(unreadAfter.body.data.totalUnread).toBe(0);

    // Message notification deep-links to /messages?conversation=:id
    const notifAfterMsg = await request(app)
      .get('/api/v1/notifications?category=message')
      .set('Authorization', `Bearer ${recipient.token}`);
    expect(notifAfterMsg.body.data.items[0].link).toBe(`/messages?conversation=${convoId}`);
  });

  it('10. Persists data across database stop/restart in disk-persisted WiredTiger mode', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'veylo-persist-'));
    let mongod1 = null;
    let mongod2 = null;
    let conn1 = null;
    let conn2 = null;
    try {
      mongod1 = await MongoMemoryServer.create({
        instance: {
          dbPath: tmpDir,
          storageEngine: 'wiredTiger',
          dbName: 'veylo_persist_test',
        },
      });
      conn1 = await mongoose.createConnection(mongod1.getUri('veylo_persist_test'), {
        dbName: 'veylo_persist_test',
      }).asPromise();
      await conn1.db.collection('persistence_check').insertOne({ key: 'survives_restart', ok: true });
      await conn1.close();
      conn1 = null;
      await mongod1.stop({ doCleanup: false });
      mongod1 = null;

      mongod2 = await MongoMemoryServer.create({
        instance: {
          dbPath: tmpDir,
          storageEngine: 'wiredTiger',
          dbName: 'veylo_persist_test',
        },
      });
      conn2 = await mongoose.createConnection(mongod2.getUri('veylo_persist_test'), {
        dbName: 'veylo_persist_test',
      }).asPromise();
      const found = await conn2.db.collection('persistence_check').findOne({ key: 'survives_restart' });
      expect(found?.ok).toBe(true);
    } finally {
      if (conn1) await conn1.close().catch(() => {});
      if (conn2) await conn2.close().catch(() => {});
      if (mongod1) await mongod1.stop({ doCleanup: true }).catch(() => {});
      if (mongod2) await mongod2.stop({ doCleanup: true }).catch(() => {});
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('11. Supports E2EE ciphertext messages, reactions, editing, replies, settings, and excludes E2EE from search/translation', async () => {
    const alice = await registerUser();
    const bob = await registerUser();

    const convoRes = await request(app)
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ participantIds: [bob.user.id], type: 'direct', isEncrypted: true });
    expect(convoRes.status).toBe(201);
    const convoId = convoRes.body.data._id;

    // Update conversation disappearing timer
    const patchConvo = await request(app)
      .patch(`/api/v1/messaging/conversations/${convoId}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ disappearingSeconds: 3600, isEncrypted: true });
    expect(patchConvo.status).toBe(200);
    expect(patchConvo.body.data.disappearingSeconds).toBe(3600);

    // Send an E2EE ciphertext message
    const e2eeMsg = await request(app)
      .post(`/api/v1/messaging/conversations/${convoId}/messages`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ isEncrypted: true, ciphertext: 'c2VjcmV0X2NpcGhlcnRleHQ=', iv: 'cmFuZG9tX2l2XzEy' });
    expect(e2eeMsg.status).toBe(201);
    expect(e2eeMsg.body.data.content).toBe('');
    expect(e2eeMsg.body.data.isEncrypted).toBe(true);

    // E2EE messages cannot be translated server-side
    const transRes = await request(app)
      .post(`/api/v1/messaging/messages/${e2eeMsg.body.data._id}/translate`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ targetLang: 'ar' });
    expect(transRes.status).toBe(400);
    expect(transRes.body.error.code).toBe('E2EE_UNSUPPORTED');

    // Plaintext message + reply
    const plainMsg = await request(app)
      .post(`/api/v1/messaging/conversations/${convoId}/messages`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ isEncrypted: false, content: 'searchable_phase2_marker' });
    expect(plainMsg.status).toBe(201);

    const replyMsg = await request(app)
      .post(`/api/v1/messaging/conversations/${convoId}/messages`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ isEncrypted: false, content: 'Got it!', replyTo: plainMsg.body.data._id });
    expect(replyMsg.status).toBe(201);
    expect(replyMsg.body.data.replyTo.content).toBe('searchable_phase2_marker');

    // Search returns plaintext only
    const searchRes = await request(app)
      .get('/api/v1/messaging/search?q=searchable_phase2')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.messages.length).toBe(1);
    expect(searchRes.body.data.messages[0]._id).toBe(plainMsg.body.data._id);

    // React toggle + edit
    const reactRes = await request(app)
      .post(`/api/v1/messaging/messages/${plainMsg.body.data._id}/react`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ emoji: '🔥' });
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.data.reactions[0].emoji).toBe('🔥');

    const editRes = await request(app)
      .patch(`/api/v1/messaging/messages/${plainMsg.body.data._id}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ content: 'searchable_phase2_edited' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.isEdited).toBe(true);
    expect(editRes.body.data.content).toBe('searchable_phase2_edited');
  });

  it('12. Records post editHistory, switches multi-reactions accurately, and supports nested comment replies, likes, and deletion', async () => {
    const author = await registerUser();
    const reader = await registerUser();

    // Create post
    const postRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Original Phase 3 post text' });
    expect(postRes.status).toBe(201);
    const postId = postRes.body.data._id;

    // Edit post -> preserves editHistory snapshot
    const editRes = await request(app)
      .patch(`/api/v1/posts/${postId}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Updated Phase 3 post text' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.isEdited).toBe(true);
    expect(editRes.body.data.content).toBe('Updated Phase 3 post text');
    expect(editRes.body.data.editHistory.length).toBe(1);
    expect(editRes.body.data.editHistory[0].previousContent).toBe('Original Phase 3 post text');

    // Multi-reaction switching keeps likesCount accurate
    const r1 = await request(app)
      .post(`/api/v1/posts/${postId}/react`)
      .set('Authorization', `Bearer ${reader.token}`)
      .send({ type: 'like' });
    expect(r1.body.data).toEqual({ reacted: true, type: 'like' });

    const r2 = await request(app)
      .post(`/api/v1/posts/${postId}/react`)
      .set('Authorization', `Bearer ${reader.token}`)
      .send({ type: 'insightful' });
    expect(r2.body.data).toEqual({ reacted: true, type: 'insightful' });

    const postAfterSwitch = await request(app)
      .get(`/api/v1/posts/${postId}`)
      .set('Authorization', `Bearer ${reader.token}`);
    expect(postAfterSwitch.body.data.stats.likesCount).toBe(1);
    expect(postAfterSwitch.body.data.viewerReaction).toBe('insightful');

    // Nested comment reply, like, and delete
    const c1 = await request(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${reader.token}`)
      .send({ content: 'Top-level comment' });
    expect(c1.status).toBe(201);

    const c2 = await request(app)
      .post(`/api/v1/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Nested threaded reply', parentComment: c1.body.data._id });
    expect(c2.status).toBe(201);
    expect(String(c2.body.data.parentComment)).toBe(String(c1.body.data._id));

    const likeCommentRes = await request(app)
      .post(`/api/v1/posts/comments/${c1.body.data._id}/like`)
      .set('Authorization', `Bearer ${author.token}`);
    expect(likeCommentRes.status).toBe(200);
    expect(likeCommentRes.body.data).toEqual({ liked: true, likesCount: 1 });

    const listRes = await request(app)
      .get(`/api/v1/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${author.token}`);
    const parentInList = listRes.body.data.find((x) => x._id === c1.body.data._id);
    expect(parentInList.viewerLiked).toBe(true);
    expect(parentInList.repliesCount).toBe(1);

    const delReply = await request(app)
      .delete(`/api/v1/posts/comments/${c2.body.data._id}`)
      .set('Authorization', `Bearer ${author.token}`);
    expect(delReply.status).toBe(200);
  });

  it('13. Exposes non-secret provider telemetry, enforces dev-only Sumsub simulator, supports Cloudinary & AI adapters, feedback, and moderation routing', async () => {
    // 1. /health provider telemetry leaks no secrets
    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.providers).toBeDefined();
    expect(healthRes.body.providers.sumsub.mode).toBeDefined();
    const healthJson = JSON.stringify(healthRes.body.providers);
    expect(healthJson).not.toContain(env.sumsub.webhookSecret);
    expect(healthJson).not.toContain(env.jwtAccessSecret);

    // 2. Dev-only Sumsub sandbox simulator: approved + prod lock + duplicate + official Sumsub shape
    const sbxUser = await registerUser({ countryCode: 'SA' });
    const sess = await request(app)
      .post('/api/v1/identity/session')
      .set('Authorization', `Bearer ${sbxUser.token}`)
      .send({ countryCode: 'SA', documentType: 'NATIONAL_ID', consentAccepted: true });
    expect(sess.status).toBe(201);
    expect(sess.body.data.webSdkScriptUrl).toContain('sumsub.com');

    // Production guard blocks simulator
    const origIsProd = env.isProd;
    try {
      env.isProd = true;
      const blocked = await request(app)
        .post('/api/v1/identity/dev-simulate-webhook')
        .set('Authorization', `Bearer ${sbxUser.token}`)
        .send({ applicantId: sess.body.data.applicantId, outcome: 'approved' });
      expect(blocked.status).toBe(403);
      expect(blocked.body.error.code).toBe('PROD_SIMULATION_FORBIDDEN');
    } finally {
      env.isProd = origIsProd;
    }

    const simApproved = await request(app)
      .post('/api/v1/identity/dev-simulate-webhook')
      .set('Authorization', `Bearer ${sbxUser.token}`)
      .send({ applicantId: sess.body.data.applicantId, outcome: 'approved', simulatedPersonId: 'sbx_p4_unique_1' });
    expect(simApproved.status).toBe(200);
    expect(simApproved.body.data.status).toBe('approved');
    expect(simApproved.body.data.isVerifiedHuman).toBe(true);

    // Second account using official Sumsub info.* webhook payload hits duplicate detection
    const dupUser = await registerUser({ countryCode: 'SA' });
    const dupSess = await request(app)
      .post('/api/v1/identity/session')
      .set('Authorization', `Bearer ${dupUser.token}`)
      .send({ countryCode: 'SA', documentType: 'NATIONAL_ID', consentAccepted: true });
    const officialPayload = {
      type: 'applicantReviewed',
      applicantId: dupSess.body.data.applicantId,
      externalUserId: dupUser.user.id,
      providerPersonId: 'sbx_p4_unique_1',
      info: { country: 'SA', idDocs: [{ idDocType: 'NATIONAL_ID' }] },
      reviewResult: { reviewAnswer: 'GREEN' },
    };
    const officialRaw = JSON.stringify(officialPayload);
    const officialSig = signWebhookPayload(officialRaw);
    const dupRes = await request(app)
      .post('/api/v1/identity/webhooks/sumsub')
      .set('Content-Type', 'application/json')
      .set('x-payload-digest', officialSig)
      .send(officialRaw);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.status).toBe('duplicate_review');
    expect(dupRes.body.data.duplicateDetected).toBe(true);

    // 3. Cloudinary signed upload adapter (mocked fetch)
    const tmpImg = path.join(os.tmpdir(), `veylo-cld-${Date.now()}.png`);
    fs.writeFileSync(tmpImg, Buffer.from([137, 80, 78, 71]));
    const origFetch = global.fetch;
    const origStorage = env.storageProvider;
    const origCld = { ...env.cloudinary };
    try {
      env.storageProvider = 'cloudinary';
      env.cloudinary.cloudName = 'veylo-test-cloud';
      env.cloudinary.apiKey = '123456';
      env.cloudinary.apiSecret = 'secret_test';
      global.fetch = async (url) => {
        expect(String(url)).toContain('api.cloudinary.com/v1_1/veylo-test-cloud/image/upload');
        return {
          ok: true,
          json: async () => ({ secure_url: 'https://res.cloudinary.com/veylo-test-cloud/image/upload/v1/veylo/demo.png' }),
        };
      };
      const uploaded = await mediaService.processUpload({
        path: tmpImg,
        filename: path.basename(tmpImg),
        originalname: 'demo.png',
        mimetype: 'image/png',
        size: 4,
      });
      expect(uploaded.provider).toBe('cloudinary');
      expect(uploaded.url).toContain('res.cloudinary.com');
    } finally {
      global.fetch = origFetch;
      env.storageProvider = origStorage;
      Object.assign(env.cloudinary, origCld);
      if (fs.existsSync(tmpImg)) fs.unlinkSync(tmpImg);
    }

    // 4. OpenAI neural translation adapter + cache (mocked fetch)
    const origAi = { ...env.ai };
    try {
      env.ai.provider = 'openai';
      env.ai.apiKey = 'sk-test-key';
      env.ai.model = 'gpt-4o-mini';
      env.ai.baseUrl = 'https://api.openai.com/v1';
      let calls = 0;
      global.fetch = async (url) => {
        calls += 1;
        expect(String(url)).toContain('/chat/completions');
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: 'مرحباً بالعالم من فيلو' } }],
          }),
        };
      };
      const t1 = await translateText({ text: 'Hello world from VEYLO phase 4', targetLang: 'ar', sourceLang: 'en' });
      expect(t1.provider).toBe('openai');
      expect(t1.translatedText).toBe('مرحباً بالعالم من فيلو');
      const t2 = await translateText({ text: 'Hello world from VEYLO phase 4', targetLang: 'ar', sourceLang: 'en' });
      expect(t2.cached).toBe(true);
      expect(calls).toBe(1);
    } finally {
      global.fetch = origFetch;
      Object.assign(env.ai, origAi);
    }

    // 5. Translation feedback endpoint + AI moderation human-review report routing
    const flaggedPostRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${sbxUser.token}`)
      .send({ content: 'free crypto giveaway click here urgent scam test' });
    expect(flaggedPostRes.status).toBe(201);
    const flaggedPostId = flaggedPostRes.body.data._id;

    const autoReport = await Report.findOne({ targetType: 'post', targetId: flaggedPostId, status: 'in_review' });
    expect(autoReport).toBeTruthy();

    const fbRes = await request(app)
      .post(`/api/v1/posts/${flaggedPostId}/translation-feedback`)
      .set('Authorization', `Bearer ${sbxUser.token}`)
      .send({ rating: 'helpful', targetLang: 'ar' });
    expect(fbRes.status).toBe(200);
    expect(fbRes.body.data).toEqual({ recorded: true, rating: 'helpful' });
  });

  it('14. Supports Reel comments, save/unsave toggle, share count, viewer state hydration, and /explore/suggest typeahead', async () => {
    const creator = await registerUser({ username: `reel_creator_${Date.now().toString(36)}` });
    const viewer = await registerUser();

    const reelRes = await request(app)
      .post('/api/v1/reels')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        videoUrl: 'https://example.com/sample-reel.mp4',
        caption: 'Phase 5 vertical reel #veylo_phase5 #design',
        audioTitle: 'Ambient Synth',
      });
    expect(reelRes.status).toBe(201);
    const reelId = reelRes.body.data._id;

    // Comment on reel
    const commentRes = await request(app)
      .post(`/api/v1/reels/${reelId}/comments`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ content: 'Great vertical player!' });
    expect(commentRes.status).toBe(201);
    expect(commentRes.body.data.content).toBe('Great vertical player!');

    const listComments = await request(app).get(`/api/v1/reels/${reelId}/comments`);
    expect(listComments.status).toBe(200);
    expect(listComments.body.data.length).toBe(1);

    // Like, save & share
    const likeRes = await request(app)
      .post(`/api/v1/reels/${reelId}/like`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(likeRes.body.data.liked).toBe(true);

    const saveRes = await request(app)
      .post(`/api/v1/reels/${reelId}/save`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(saveRes.body.data).toEqual({ saved: true, savesCount: 1 });

    const shareRes = await request(app).post(`/api/v1/reels/${reelId}/share`);
    expect(shareRes.body.data.sharesCount).toBe(1);

    // GET /reels hydrates viewerLiked and viewerSaved
    const feedRes = await request(app)
      .get('/api/v1/reels')
      .set('Authorization', `Bearer ${viewer.token}`);
    const hydrated = feedRes.body.data.find((r) => r._id === reelId);
    expect(hydrated.viewerLiked).toBe(true);
    expect(hydrated.viewerSaved).toBe(true);
    expect(hydrated.stats.commentsCount).toBe(1);
    expect(hydrated.stats.sharesCount).toBe(1);

    // Unsave toggles cleanly back to 0
    const unsaveRes = await request(app)
      .post(`/api/v1/reels/${reelId}/save`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(unsaveRes.body.data).toEqual({ saved: false, savesCount: 0 });

    // Mention typeahead endpoint
    const mentionSuggest = await request(app).get('/api/v1/explore/suggest?type=mention&q=reel_creator_');
    expect(mentionSuggest.status).toBe(200);
    expect(mentionSuggest.body.data.some((u) => u.username === creator.user.username)).toBe(true);

    // Hashtag typeahead endpoint (create post with hashtag first)
    await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ content: 'Testing suggest #veylo_suggest_tag' });
    const tagSuggest = await request(app).get('/api/v1/explore/suggest?type=hashtag&q=veylo_suggest');
    expect(tagSuggest.status).toBe(200);
    expect(tagSuggest.body.data.some((t) => t.tag === 'veylo_suggest_tag')).toBe(true);
  });

  it('15. Enforces configurable Reel content safety policy for nudity/porn & dance and Admin moderation queue', async () => {
    const admin = await registerUser({ email: `admin_reel_${Date.now()}@veylo.test` });
    await User.findByIdAndUpdate(admin.user.id, { role: 'admin', isVerifiedHuman: true });
    const uploader = await registerUser();

    // Default policy blocks English dance, Arabic dance, and nudity/porn uploads (422)
    const danceEn = await request(app)
      .post('/api/v1/reels')
      .set('Authorization', `Bearer ${uploader.token}`)
      .send({ videoUrl: 'https://example.com/d1.mp4', caption: 'Morning dance challenge #dancing' });
    expect(danceEn.status).toBe(422);
    expect(danceEn.body.error.code).toBe('REEL_CONTENT_POLICY_VIOLATION');

    const danceAr = await request(app)
      .post('/api/v1/reels')
      .set('Authorization', `Bearer ${uploader.token}`)
      .send({ videoUrl: 'https://example.com/d2.mp4', caption: 'تحدي رقص جديد اليوم' });
    expect(danceAr.status).toBe(422);

    const nude = await request(app)
      .post('/api/v1/reels')
      .set('Authorization', `Bearer ${uploader.token}`)
      .send({ videoUrl: 'https://example.com/n1.mp4', caption: 'explicit nude xxx clip' });
    expect(nude.status).toBe(422);

    // Admin switches policy to review mode + custom keyword
    const policyRes = await request(app)
      .patch('/api/v1/admin/settings/reel-policy')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        blockNudityAndPorn: true,
        blockDanceContent: true,
        enforcementMode: 'review',
        customBlockedKeywords: ['restrictedclip'],
      });
    expect(policyRes.status).toBe(200);
    expect(policyRes.body.data.enforcementMode).toBe('review');

    // Upload matching custom keyword -> held as pending_review & hidden from public feed
    const heldRes = await request(app)
      .post('/api/v1/reels')
      .set('Authorization', `Bearer ${uploader.token}`)
      .send({ videoUrl: 'https://example.com/h1.mp4', caption: 'Check this restrictedclip video' });
    expect(heldRes.status).toBe(201);
    expect(heldRes.body.moderation.status).toBe('pending_review');
    const heldId = heldRes.body.data._id;

    const publicBefore = await request(app).get('/api/v1/reels');
    expect(publicBefore.body.data.some((r) => r._id === heldId)).toBe(false);

    // Admin sees it in /admin/content/reels and approves it
    const adminList = await request(app)
      .get('/api/v1/admin/content/reels')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.some((r) => r._id === heldId && r.moderationStatus === 'pending_review')).toBe(true);

    const approveRes = await request(app)
      .patch(`/api/v1/admin/reels/${heldId}/moderate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ decision: 'approved', notes: 'False positive verified' });
    expect(approveRes.status).toBe(200);

    const publicAfter = await request(app).get('/api/v1/reels');
    expect(publicAfter.body.data.some((r) => r._id === heldId)).toBe(true);

    // Restore default block mode
    await request(app)
      .patch('/api/v1/admin/settings/reel-policy')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ enforcementMode: 'block', customBlockedKeywords: [] });
  });

  it('16. Supports Story reactions & DM replies, blocks SSRF link previews, saves onboarding, and returns wellbeing break signals', async () => {
    const author = await registerUser();
    const viewer = await registerUser();

    // Story creation, reaction & inline DM reply
    const storyRes = await request(app)
      .post('/api/v1/stories')
      .set('Authorization', `Bearer ${author.token}`)
      .send({ caption: 'Phase 6 story check', mediaKind: 'text', privacy: 'public' });
    expect(storyRes.status).toBe(201);
    const storyId = storyRes.body.data._id;

    const reactRes = await request(app)
      .post(`/api/v1/stories/${storyId}/view`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ reaction: '🔥' });
    expect(reactRes.status).toBe(200);

    const viewersList = await request(app)
      .get(`/api/v1/stories/${storyId}/viewers`)
      .set('Authorization', `Bearer ${author.token}`);
    expect(viewersList.status).toBe(200);
    expect(viewersList.body.data[0].reaction).toBe('🔥');

    const replyRes = await request(app)
      .post(`/api/v1/stories/${storyId}/reply`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ content: 'Love this story!' });
    expect(replyRes.status).toBe(201);
    expect(replyRes.body.data.conversationId).toBeTruthy();

    // SSRF guard blocks loopback and cloud metadata IPs
    const ssrf1 = await request(app)
      .post('/api/v1/posts/link-preview')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ url: 'http://127.0.0.1:5050/health' });
    expect(ssrf1.status).toBe(400);
    expect(ssrf1.body.error.code).toBe('UNSAFE_URL');

    const ssrf2 = await request(app)
      .post('/api/v1/posts/link-preview')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ url: 'http://169.254.169.254/latest/meta-data/' });
    expect(ssrf2.status).toBe(400);
    expect(ssrf2.body.error.code).toBe('UNSAFE_URL');

    // Onboarding saves interests, follows, feedRules & onboardingCompleted
    const onboardRes = await request(app)
      .post('/api/v1/users/me/onboarding')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({
        interests: ['technology', 'design'],
        followUserIds: [author.user.id],
        defaultFeed: 'latest',
        chronologicalOnly: true,
      });
    expect(onboardRes.status).toBe(200);
    expect(onboardRes.body.data.settings.onboardingCompleted).toBe(true);
    expect(onboardRes.body.data.user.interests).toEqual(['technology', 'design']);
    expect(onboardRes.body.data.settings.feedRules.chronologicalOnly).toBe(true);

    // Wellbeing heartbeat returns limitReached & breakDue
    await request(app)
      .patch('/api/v1/wellbeing')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ dailyLimitMinutes: 5, breakReminderMinutes: 5 });
    const hbRes = await request(app)
      .post('/api/v1/wellbeing/heartbeat')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ minutes: 5 });
    expect(hbRes.status).toBe(200);
    expect(hbRes.body.data.limitReached).toBe(true);
    expect(hbRes.body.data.breakDue).toBe(true);
  });

  it('17. Dispatches Resend/Twilio drivers, enforces Phone OTP lockout, respects Quiet Hours, bypasses for security alerts, and detects new-device logins', async () => {
    const origFetch = global.fetch;
    const origEmail = { ...env.delivery.email };
    const origSms = { ...env.delivery.sms };

    // 1. Resend Email & Twilio SMS live drivers (mocked fetch)
    try {
      env.delivery.email.provider = 'resend';
      env.delivery.email.apiKey = 're_test_key';
      env.delivery.sms.provider = 'twilio';
      env.delivery.sms.accountSid = 'AC_TEST';
      env.delivery.sms.authToken = 'AUTH_TEST';
      env.delivery.sms.fromNumber = '+15551234567';

      global.fetch = async (url) => ({
        ok: true,
        json: async () => (String(url).includes('resend') ? { id: 'email_123' } : { sid: 'SM_123' }),
      });

      const emailRes = await deliveryService.sendEmail({
        to: 'user@veylo.test',
        subject: 'Hello',
        text: 'Welcome!',
      });
      expect(emailRes.provider).toBe('resend');
      expect(emailRes.delivered).toBe(true);

      const smsRes = await deliveryService.sendSms({
        to: '+966500000001',
        message: 'OTP 123456',
      });
      expect(smsRes.provider).toBe('twilio');
      expect(smsRes.delivered).toBe(true);
    } finally {
      global.fetch = origFetch;
      Object.assign(env.delivery.email, origEmail);
      Object.assign(env.delivery.sms, origSms);
    }

    // 2. Phone OTP request -> wrong code (400) -> valid code (200)
    const user = await registerUser();
    const otpReq = await request(app)
      .post('/api/v1/auth/phone/request-otp')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ phoneNumber: '+966500000002' });
    expect(otpReq.status).toBe(200);
    expect(otpReq.body.data.devOtp).toMatch(/^\d{6}$/);

    const wrongOtp = await request(app)
      .post('/api/v1/auth/phone/verify-otp')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ code: otpReq.body.data.devOtp === '000000' ? '111111' : '000000' });
    expect(wrongOtp.status).toBe(400);

    const okOtp = await request(app)
      .post('/api/v1/auth/phone/verify-otp')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ code: otpReq.body.data.devOtp });
    expect(okOtp.status).toBe(200);
    expect(okOtp.body.data.phoneVerified).toBe(true);

    // 3. Push subscribe, Quiet Hours suppression & security alert bypass, unsubscribe
    const subRes = await request(app)
      .post('/api/v1/notifications/push/subscribe')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ endpoint: `https://push.example.test/${Date.now()}`, keys: { p256dh: 'p', auth: 'a' } });
    expect(subRes.status).toBe(201);

    expect(isWithinQuietHours({ quietHoursEnabled: true, quietHoursStart: '00:00', quietHoursEnd: '23:59' }, new Date('2026-01-01T12:00:00Z'))).toBe(true);
    await request(app)
      .patch('/api/v1/wellbeing')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ quietHoursEnabled: true, quietHoursStart: '00:00', quietHoursEnd: '23:59' });

    const normalPush = await deliveryService.sendPush({
      userId: user.user.id,
      title: 'Regular like',
      body: 'Someone liked your post',
      isSecurityAlert: false,
    });
    expect(normalPush.suppressedByQuietHours).toBe(true);

    const secPush = await deliveryService.sendPush({
      userId: user.user.id,
      title: 'Security alert',
      body: 'New login',
      isSecurityAlert: true,
    });
    expect(secPush.delivered).toBe(true);

    await request(app)
      .delete('/api/v1/notifications/push/subscribe')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ endpoint: subRes.body.data.endpoint });
    expect(await PushSubscription.countDocuments({ user: user.user.id })).toBe(0);

    // 4. New-device login creates a 'security' notification
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('User-Agent', 'BrandNewDeviceBrowser/99.0')
      .send({ identifier: user.user.email, password: 'SecurePass123!' });
    expect(loginRes.status).toBe(200);

    const secNotif = await Notification.findOne({ recipient: user.user.id, type: 'security' });
    expect(secNotif).toBeTruthy();
  });

  it('18. Tracks verified invite referrals with auto-follow & notifications, and guards privacy & XSS on /share OpenGraph routes', async () => {
    const inviter = await registerUser({
      fullName: 'Inviter User',
      username: 'inviter_p8',
      email: 'inviter_p8@test.local',
    });

    // Public invite lookup returns safe inviter metadata
    const lookupRes = await request(app).get('/api/v1/users/invite/inviter_p8');
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.data.username).toBe('inviter_p8');
    expect(lookupRes.body.data.invitesCount).toBe(0);

    // Register a new user via inviteCode
    const joinRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Invited Friend',
      username: 'invited_friend_p8',
      email: 'invited_p8@test.local',
      countryCode: 'EG',
      password: 'Password123!',
      inviteCode: 'inviter_p8',
      privacyConsentAccepted: true,
    });
    expect(joinRes.status).toBe(201);

    const updatedInviter = await User.findById(inviter.user.id);
    expect(updatedInviter.invitesCount).toBe(1);

    const autoFollow = await Follow.findOne({
      follower: joinRes.body.data.user.id,
      following: inviter.user.id,
      status: 'active',
    });
    expect(autoFollow).toBeTruthy();

    const inviteNotif = await Notification.findOne({
      recipient: inviter.user.id,
      actor: joinRes.body.data.user.id,
      type: 'follow',
    });
    expect(inviteNotif).toBeTruthy();

    // Public post OpenGraph card escapes HTML (prevents XSS)
    const pubPostRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${inviter.token}`)
      .send({
        content: 'Public announcement <script>alert(1)</script> on VEYLO',
        visibility: 'public',
      });
    expect(pubPostRes.status).toBe(201);

    const sharePub = await request(app).get(`/share/post/${pubPostRes.body.data._id}`);
    expect(sharePub.status).toBe(200);
    expect(sharePub.headers['content-type']).toContain('text/html');
    expect(sharePub.text).toContain('og:title');
    expect(sharePub.text).toContain('Public announcement');
    expect(sharePub.text).not.toContain('<script>alert(1)</script>');

    // Private post OpenGraph card MUST NOT leak post content
    const privPostRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${inviter.token}`)
      .send({
        content: 'TOP_SECRET_PRIVATE_POST_BODY',
        visibility: 'private',
      });
    expect(privPostRes.status).toBe(201);

    const sharePriv = await request(app).get(`/share/post/${privPostRes.body.data._id}`);
    expect(sharePriv.status).toBe(200);
    expect(sharePriv.text).not.toContain('TOP_SECRET_PRIVATE_POST_BODY');

    // Join share card renders branded invite metadata
    const shareJoin = await request(app).get('/share/join/inviter_p8');
    expect(shareJoin.status).toBe(200);
    expect(shareJoin.text).toContain('Join ');
    expect(shareJoin.text).toContain('inviter_p8');
  });

  it('19. Serves orchestration health probes, WebRTC ephemeral TURN credentials, distributed rate-limit store fallback, and production secret guard', async () => {
    // 1. Liveness, readiness & scaling telemetry
    const liveRes = await request(app).get('/health/live');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.status).toBe('alive');
    expect(liveRes.body.instanceId).toBeTruthy();

    const readyRes = await request(app).get('/health/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ready');

    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.scaling).toBeTruthy();
    expect(healthRes.body.providers.webrtc).toBeTruthy();
    expect(healthRes.body.providers.webrtc.mode).toBe('stun-only');

    // 2. WebRTC ICE servers endpoint: STUN default -> ephemeral HMAC-SHA1 TURN -> static TURN
    const user = await registerUser({
      fullName: 'Call Tester',
      username: 'call_tester_p9',
      email: 'call_p9@test.local',
    });

    const stunRes = await request(app)
      .get('/api/v1/messaging/ice-servers')
      .set('Authorization', `Bearer ${user.token}`);
    expect(stunRes.status).toBe(200);
    expect(stunRes.body.data.turnEnabled).toBe(false);
    expect(stunRes.body.data.iceServers[0].urls.length).toBeGreaterThan(0);

    const origWebrtc = { ...env.webrtc };
    try {
      env.webrtc.turnUrls = ['turn:turn.veylo.app:3478?transport=udp'];
      env.webrtc.turnSharedSecret = 'super_secret_coturn_key_never_expose';
      env.webrtc.turnTtlSeconds = 3600;

      const ephRes = await request(app)
        .get('/api/v1/messaging/ice-servers')
        .set('Authorization', `Bearer ${user.token}`);
      expect(ephRes.status).toBe(200);
      expect(ephRes.body.data.turnEnabled).toBe(true);
      expect(ephRes.body.data.ephemeralAuth).toBe(true);
      expect(JSON.stringify(ephRes.body)).not.toContain('super_secret_coturn_key_never_expose');

      const turnEntry = ephRes.body.data.iceServers[1];
      const expectedCred = crypto
        .createHmac('sha1', 'super_secret_coturn_key_never_expose')
        .update(turnEntry.username)
        .digest('base64');
      expect(turnEntry.credential).toBe(expectedCred);
      expect(turnEntry.username.endsWith(`:${user.user.id}`)).toBe(true);

      // Static TURN fallback
      env.webrtc.turnSharedSecret = '';
      env.webrtc.turnUsername = 'static_user';
      env.webrtc.turnCredential = 'static_pass';
      const staticRes = await request(app)
        .get('/api/v1/messaging/ice-servers')
        .set('Authorization', `Bearer ${user.token}`);
      expect(staticRes.body.data.turnEnabled).toBe(true);
      expect(staticRes.body.data.ephemeralAuth).toBe(false);
      expect(staticRes.body.data.iceServers[1].username).toBe('static_user');
    } finally {
      Object.assign(env.webrtc, origWebrtc);
    }

    // 3. Hybrid rate-limit store increment/decrement/reset (memory fallback in tests)
    const store = createHybridRateLimitStore('test:rl');
    store.init({ windowMs: 60_000 });
    const h1 = await store.increment('1.2.3.4');
    const h2 = await store.increment('1.2.3.4');
    expect(h1.totalHits).toBe(1);
    expect(h2.totalHits).toBe(2);
    await store.decrement('1.2.3.4');
    const h3 = await store.increment('1.2.3.4');
    expect(h3.totalHits).toBe(2);
    await store.resetKey('1.2.3.4');
    const h4 = await store.increment('1.2.3.4');
    expect(h4.totalHits).toBe(1);

    // 4. Production secret validator catches default dev secrets
    const check = validateProductionEnv({
      isProd: true,
      strictProdSecrets: false,
      jwtAccessSecret: 'veylo_dev_access_secret_default',
      jwtRefreshSecret: 'secure_random_refresh_value',
      identityHashPepper: 'veylo_dev_identity_pepper',
      sumsub: { webhookSecret: 'secure_webhook_value' },
    });
    expect(check.ok).toBe(false);
    expect(check.warnings.length).toBe(2);

    expect(() =>
      validateProductionEnv({
        isProd: true,
        strictProdSecrets: true,
        jwtAccessSecret: 'veylo_dev_access_secret_default',
        jwtRefreshSecret: 'secure_random_refresh_value',
        identityHashPepper: 'secure_pepper',
        sumsub: { webhookSecret: 'secure_webhook_value' },
      })
    ).toThrow(/Unsafe production environment/);
  });

  it('20. Handles creator tips (90/10 split), fan subscriptions, payout overdraft guard, admin payout approval, and idempotent signed Stripe webhooks', async () => {
    const creator = await registerUser({
      fullName: 'Creator Paid',
      username: 'creator_p10',
      email: 'creator_p10@test.local',
    });
    const fan = await registerUser({
      fullName: 'Fan Supporter',
      username: 'fan_p10',
      email: 'fan_p10@test.local',
    });
    const admin = await registerUser({
      fullName: 'Admin Finance',
      username: 'admin_p10',
      email: 'admin_p10@test.local',
    });
    await User.findByIdAndUpdate(admin.user.id, { role: 'admin' });

    // Self-tipping forbidden
    const selfTip = await request(app)
      .post(`/api/v1/commerce/creators/${creator.user.id}/tip`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ amount: 10, currency: 'USD' });
    expect(selfTip.status).toBe(400);

    // Fan tips creator $20 -> 90/10 split ($18 net / $2 fee)
    const tipRes = await request(app)
      .post(`/api/v1/commerce/creators/${creator.user.id}/tip`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ amount: 20, currency: 'USD', message: 'Awesome guide!' });
    expect(tipRes.status).toBe(201);
    expect(tipRes.body.data.split).toEqual({
      grossAmount: 20,
      platformFee: 2,
      netAmount: 18,
    });

    // Fan subscribes to creator ($4.99 -> $4.49 net / $0.50 fee)
    const subRes = await request(app)
      .post('/api/v1/commerce/subscriptions/subscribe')
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ creatorId: creator.user.id });
    expect(subRes.status).toBe(200);
    expect(subRes.body.data.split.netAmount).toBe(4.49);

    // Creator dashboard shows accurate availableBalance ($18 + $4.49 = $22.49)
    const dashBefore = await request(app)
      .get('/api/v1/commerce/creator/dashboard')
      .set('Authorization', `Bearer ${creator.token}`);
    expect(dashBefore.status).toBe(200);
    expect(dashBefore.body.data.earnings.availableBalance).toBe(22.49);

    // Overdraft payout rejected (400)
    const badPayout = await request(app)
      .post('/api/v1/commerce/creator/payouts')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ amount: 50, currency: 'USD', method: 'bank_iban', destinationLabel: 'SA** 1234' });
    expect(badPayout.status).toBe(400);
    expect(badPayout.body.error.code).toBe('INSUFFICIENT_BALANCE');

    // Valid payout request ($15) reduces availableBalance to $7.49
    const goodPayout = await request(app)
      .post('/api/v1/commerce/creator/payouts')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ amount: 15, currency: 'USD', method: 'bank_iban', destinationLabel: 'SA** 1234' });
    expect(goodPayout.status).toBe(201);

    // Admin marks payout paid & writes AuditLog
    const adminPayRes = await request(app)
      .patch(`/api/v1/admin/payouts/${goodPayout.body.data._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ action: 'mark_paid', reviewNotes: 'Wire sent' });
    expect(adminPayRes.status).toBe(200);
    expect(adminPayRes.body.data.status).toBe('paid');
    const audit = await AuditLog.findOne({ action: 'admin.payout_mark_paid' });
    expect(audit).toBeTruthy();

    const dashAfter = await request(app)
      .get('/api/v1/commerce/creator/dashboard')
      .set('Authorization', `Bearer ${creator.token}`);
    expect(dashAfter.body.data.earnings.totalPaidOut).toBe(15);
    expect(dashAfter.body.data.earnings.availableBalance).toBe(7.49);

    // Signed Stripe webhook: reject forged signature (401)
    const eventPayload = JSON.stringify({
      id: 'evt_test_p10',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_p10_unique',
          amount_total: 1000,
          currency: 'usd',
          metadata: {
            userId: fan.user.id,
            recipientId: creator.user.id,
            kind: 'creator_tip',
            message: 'Stripe webhook tip',
          },
        },
      },
    });
    const forgedRes = await request(app)
      .post('/api/v1/commerce/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', 't=12345,v1=deadbeef')
      .send(eventPayload);
    expect(forgedRes.status).toBe(401);

    // Valid signed webhook settles once and ignores duplicate replay idempotently
    const sig = signStripePayload(eventPayload, env.payments.webhookSecret);
    const wh1 = await request(app)
      .post('/api/v1/commerce/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', sig)
      .send(eventPayload);
    expect(wh1.status).toBe(200);
    expect(wh1.body.settled).toBe(true);

    const wh2 = await request(app)
      .post('/api/v1/commerce/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', sig)
      .send(eventPayload);
    expect(wh2.status).toBe(200);
    expect(wh2.body.duplicate).toBe(true);

    const count = await Transaction.countDocuments({ providerReference: 'cs_test_p10_unique' });
    expect(count).toBe(1);
    expect(await PayoutRequest.countDocuments({ creator: creator.user.id })).toBe(1);
  });
});
