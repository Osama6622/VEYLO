import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { createApp } from '../app.js';
import { signWebhookPayload } from '../services/sumsub.service.js';
import { User, IdentityVerification } from '../models/index.js';

let app;

beforeAll(async () => {
  await connectDatabase();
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
});
