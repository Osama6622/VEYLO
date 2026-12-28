import express from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { User, IdentityVerification, Notification } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import {
  COUNTRY_DOCUMENT_REQUIREMENTS,
  getCountryDocumentSpec,
  createVerificationSession,
  verifyWebhookSignature,
  signWebhookPayload,
  computeIdentityHash,
} from '../../services/sumsub.service.js';

const router = express.Router();

const startSessionSchema = z.object({
  countryCode: z.string().min(2).max(3).optional(),
  documentType: z.string().max(40).optional().default(''),
  consentAccepted: z.boolean().refine((v) => v === true, 'Identity verification consent is required'),
});

const disputeSchema = z.object({
  reason: z.string().min(10).max(1500),
});

const devSimulateSchema = z.object({
  applicantId: z.string().max(120).optional(),
  outcome: z.enum(['approved', 'rejected', 'duplicate']).default('approved'),
  documentType: z.string().max(40).optional(),
  simulatedPersonId: z.string().max(120).optional(),
});

function emitIdentityEvent(io, userId, payload, notificationDoc) {
  if (!io) return;
  const room = `user:${String(userId)}`;
  io.to(room).emit('identity:updated', payload);
  if (notificationDoc) {
    io.to(room).emit('notification:new', notificationDoc);
  }
}

/**
 * Shared webhook processing pipeline supporting both official Sumsub webhook payloads
 * (`info.country`, `info.idDocs[0].idDocType`, `reviewResult.moderationComment`/`rejectLabels`)
 * and direct normalized payloads.
 */
async function processSumsubWebhookPayload(payload, io = null) {
  const {
    applicantId,
    externalUserId,
    reviewResult,
    info,
    countryCode,
    documentType,
    providerPersonId,
    livenessPassed = true,
    documentAuthentic = true,
  } = payload || {};

  const resolvedCountry = countryCode || info?.country || 'US';
  const resolvedDocType = documentType || info?.idDocs?.[0]?.idDocType || 'NATIONAL_ID';

  const verification = await IdentityVerification.findOne(
    applicantId
      ? { providerApplicantId: applicantId }
      : { user: externalUserId }
  ).sort({ createdAt: -1 });

  if (!verification) {
    throw new ApiError(404, 'Verification record not found', 'VERIFICATION_NOT_FOUND');
  }

  const user = await User.findById(verification.user);
  if (!user || user.status === 'deleted') {
    throw new ApiError(404, 'Associated user not found', 'USER_NOT_FOUND');
  }

  const reviewAnswer = reviewResult?.reviewAnswer || 'RED';
  const rejectReason =
    reviewResult?.rejectReason ||
    reviewResult?.moderationComment ||
    (Array.isArray(reviewResult?.rejectLabels) && reviewResult.rejectLabels.length
      ? reviewResult.rejectLabels.join(', ')
      : '') ||
    'Document or liveness check failed';

  if (reviewAnswer !== 'GREEN' || !livenessPassed || !documentAuthentic) {
    verification.status = 'rejected';
    verification.livenessPassed = Boolean(livenessPassed);
    verification.documentAuthentic = Boolean(documentAuthentic);
    verification.reviewNotes = rejectReason;
    await verification.save();

    user.verificationStatus = 'rejected';
    await user.save();

    const notif = await Notification.create({
      recipient: user._id,
      type: 'identity',
      title: 'VEYLO Human ID verification needs attention',
      body: verification.reviewNotes,
      link: '/verify-identity',
    });

    emitIdentityEvent(
      io,
      user._id,
      { status: 'rejected', isVerifiedHuman: false, role: user.role },
      notif
    );

    return { status: 'rejected' };
  }

  // Compute privacy-preserving identity hash (NEVER raw national ID or biometrics)
  const identityHash = computeIdentityHash({
    countryCode: resolvedCountry || verification.countryCode,
    documentType: resolvedDocType || verification.documentType || 'NATIONAL_ID',
    providerPersonId: providerPersonId || applicantId,
  });

  // Check for an existing verified account with the same real-world identity
  const existingOwner = await User.findOne({
    identityHash,
    _id: { $ne: user._id },
  });

  if (existingOwner) {
    verification.status = 'duplicate_review';
    verification.identityHash = identityHash;
    verification.duplicateOfUser = existingOwner._id;
    verification.livenessPassed = true;
    verification.documentAuthentic = true;
    verification.reviewNotes = 'Potential duplicate real-world identity detected; routed to manual review.';
    await verification.save();

    user.verificationStatus = 'duplicate_review';
    await user.save();

    const notif = await Notification.create({
      recipient: user._id,
      type: 'identity',
      title: 'Identity verification sent for manual review',
      body: 'VEYLO enforces one verified account per person. Our trust team is reviewing your case.',
      link: '/verify-identity',
    });

    emitIdentityEvent(
      io,
      user._id,
      { status: 'duplicate_review', isVerifiedHuman: false, role: user.role },
      notif
    );

    return { status: 'duplicate_review', duplicateDetected: true };
  }

  // Atomic concurrency-safe activation relying on MongoDB unique partial index on identityHash
  try {
    verification.status = 'approved';
    verification.identityHash = identityHash;
    verification.documentType = resolvedDocType || verification.documentType;
    verification.livenessPassed = true;
    verification.documentAuthentic = true;
    verification.reviewedAt = new Date();
    await verification.save();

    user.identityHash = identityHash;
    user.isVerifiedHuman = true;
    user.verificationStatus = 'approved';
    user.verifiedAt = new Date();
    if (user.role === 'unverified') {
      user.role =
        user.accountType === 'creator'
          ? 'creator'
          : user.accountType === 'business'
            ? 'business'
            : 'verified';
    }
    await user.save();
  } catch (err) {
    // MongoDB E11000 duplicate key caught during concurrent race condition!
    if (err?.code === 11000) {
      verification.status = 'duplicate_review';
      verification.reviewNotes = 'Concurrent duplicate identity attempt intercepted by database constraint.';
      await verification.save();

      user.verificationStatus = 'duplicate_review';
      await user.save();

      emitIdentityEvent(io, user._id, {
        status: 'duplicate_review',
        isVerifiedHuman: false,
        role: user.role,
      });

      return { status: 'duplicate_review', duplicateDetected: true, concurrencyGuard: true };
    }
    throw err;
  }

  const notif = await Notification.create({
    recipient: user._id,
    type: 'identity',
    title: 'VEYLO Human ID Verified!',
    body: 'Your account is now verified with VEYLO Human ID. Welcome to trusted global networking.',
    link: '/feed',
  });

  emitIdentityEvent(
    io,
    user._id,
    { status: 'approved', isVerifiedHuman: true, role: user.role },
    notif
  );

  return {
    status: 'approved',
    isVerifiedHuman: true,
    role: user.role,
  };
}

// GET /api/v1/identity/countries
router.get('/countries', (_req, res) => {
  res.json({
    success: true,
    data: COUNTRY_DOCUMENT_REQUIREMENTS,
  });
});

// GET /api/v1/identity/status
router.get(
  '/status',
  authenticate,
  asyncHandler(async (req, res) => {
    const latest = await IdentityVerification.findOne({ user: req.user._id })
      .sort({ createdAt: -1 })
      .select('-identityHash');
    const countrySpec = getCountryDocumentSpec(req.user.countryCode);

    res.json({
      success: true,
      data: {
        isVerifiedHuman: req.user.isVerifiedHuman,
        verificationStatus: req.user.verificationStatus,
        verifiedAt: req.user.verifiedAt,
        countrySpec,
        latestAttempt: latest,
      },
    });
  })
);

// POST /api/v1/identity/session — Start or retry Sumsub VEYLO Human ID verification
router.post(
  '/session',
  authenticate,
  validate(startSessionSchema),
  asyncHandler(async (req, res) => {
    if (req.user.isVerifiedHuman) {
      throw new ApiError(400, 'Your VEYLO Human ID is already verified', 'ALREADY_VERIFIED');
    }

    const countryCode = (req.body.countryCode || req.user.countryCode || 'US').toUpperCase();
    const session = await createVerificationSession({
      userId: req.user._id,
      countryCode,
    });

    const previousCount = await IdentityVerification.countDocuments({ user: req.user._id });
    const record = await IdentityVerification.create({
      user: req.user._id,
      provider: 'sumsub',
      providerApplicantId: session.applicantId,
      countryCode,
      documentType: req.body.documentType || session.countrySpec.documents[0],
      status: 'pending',
      attemptCount: previousCount + 1,
      consentAcceptedAt: new Date(),
      consentVersion: '2026-01',
    });

    await User.findByIdAndUpdate(req.user._id, {
      countryCode,
      verificationStatus: 'pending',
    });

    res.status(201).json({
      success: true,
      data: {
        verificationId: record._id,
        provider: session.provider,
        mode: session.mode,
        applicantId: session.applicantId,
        sdkToken: session.sdkToken,
        webSdkScriptUrl: session.webSdkScriptUrl,
        levelName: session.levelName,
        countrySpec: session.countrySpec,
        expiresAt: session.expiresAt,
      },
    });
  })
);

// POST /api/v1/identity/session/refresh-token — Refresh SDK access token for live Sumsub WebSDK
router.post(
  '/session/refresh-token',
  authenticate,
  asyncHandler(async (req, res) => {
    const session = await createVerificationSession({
      userId: req.user._id,
      countryCode: req.user.countryCode || 'US',
    });
    res.json({
      success: true,
      data: {
        sdkToken: session.sdkToken,
        mode: session.mode,
      },
    });
  })
);

// POST /api/v1/identity/webhooks/sumsub — Signed Sumsub webhook handler
router.post(
  '/webhooks/sumsub',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-payload-digest'] || req.headers['x-sumsub-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body);

    if (!verifyWebhookSignature(rawBody, signature)) {
      throw new ApiError(401, 'Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }

    const result = await processSumsubWebhookPayload(req.body, req.app.get('io'));
    res.json({ success: true, data: result });
  })
);

// POST /api/v1/identity/dev-simulate-webhook — STRICTLY non-production signed webhook simulator
router.post(
  '/dev-simulate-webhook',
  authenticate,
  validate(devSimulateSchema),
  asyncHandler(async (req, res) => {
    if (env.isProd) {
      throw new ApiError(
        403,
        'Sandbox webhook simulation is disabled in production',
        'PROD_SIMULATION_FORBIDDEN'
      );
    }

    const { applicantId, outcome = 'approved', documentType, simulatedPersonId } = req.body;
    const query = { user: req.user._id, status: 'pending' };
    if (applicantId) query.providerApplicantId = applicantId;

    const verification = await IdentityVerification.findOne(query).sort({ createdAt: -1 });
    if (!verification) {
      throw new ApiError(
        404,
        'No pending verification session found. Please start a session first.',
        'NO_PENDING_SESSION'
      );
    }

    let payload;
    if (outcome === 'rejected') {
      payload = {
        type: 'applicantReviewed',
        applicantId: verification.providerApplicantId,
        externalUserId: String(req.user._id),
        info: {
          country: verification.countryCode,
          idDocs: [{ idDocType: documentType || verification.documentType || 'NATIONAL_ID' }],
        },
        reviewResult: {
          reviewAnswer: 'RED',
          rejectReason: 'Sandbox simulation: document glare or liveness check retry required',
          rejectLabels: ['GRAPHIC_QUALITY', 'LIVENESS'],
        },
        livenessPassed: false,
        documentAuthentic: true,
      };
    } else if (outcome === 'duplicate') {
      let dupCountry = verification.countryCode;
      let dupDocType = documentType || verification.documentType || 'NATIONAL_ID';
      let dupPersonId = simulatedPersonId?.trim() || '';

      if (!dupPersonId) {
        const seededUser = await User.findOne({ username: 'tariq_dev', isVerifiedHuman: true }).select(
          'countryCode'
        );
        if (seededUser) {
          dupCountry = seededUser.countryCode || 'SA';
          dupDocType = 'DEV_SEED_DOC';
          dupPersonId = 'dev_seed_person_tariq_dev';
        } else {
          const anyVerified = await User.findOne({
            _id: { $ne: req.user._id },
            isVerifiedHuman: true,
          }).select('username countryCode');
          dupCountry = anyVerified?.countryCode || verification.countryCode;
          dupDocType = 'DEV_SEED_DOC';
          dupPersonId = anyVerified
            ? `dev_seed_person_${anyVerified.username}`
            : `sbx_dup_${verification.providerApplicantId}`;
        }
      }

      payload = {
        type: 'applicantReviewed',
        applicantId: verification.providerApplicantId,
        externalUserId: String(req.user._id),
        countryCode: dupCountry,
        documentType: dupDocType,
        providerPersonId: dupPersonId,
        info: {
          country: dupCountry,
          idDocs: [{ idDocType: dupDocType }],
        },
        reviewResult: { reviewAnswer: 'GREEN' },
        livenessPassed: true,
        documentAuthentic: true,
      };
    } else {
      const resolvedDoc = documentType || verification.documentType || 'NATIONAL_ID';
      payload = {
        type: 'applicantReviewed',
        applicantId: verification.providerApplicantId,
        externalUserId: String(req.user._id),
        countryCode: verification.countryCode,
        documentType: resolvedDoc,
        providerPersonId: simulatedPersonId?.trim() || `sbx_person_${req.user._id}`,
        info: {
          country: verification.countryCode,
          idDocs: [{ idDocType: resolvedDoc }],
        },
        reviewResult: { reviewAnswer: 'GREEN' },
        livenessPassed: true,
        documentAuthentic: true,
      };
    }

    const rawJson = JSON.stringify(payload);
    const signature = signWebhookPayload(rawJson);
    if (!verifyWebhookSignature(rawJson, signature)) {
      throw new ApiError(500, 'Simulated webhook signature check failed', 'SIGNATURE_ERROR');
    }

    const result = await processSumsubWebhookPayload(payload, req.app.get('io'));
    res.json({
      success: true,
      simulated: true,
      data: result,
    });
  })
);

// POST /api/v1/identity/dispute — Submit appeal / dispute for rejected or duplicate review
router.post(
  '/dispute',
  authenticate,
  validate(disputeSchema),
  asyncHandler(async (req, res) => {
    const latest = await IdentityVerification.findOne({ user: req.user._id }).sort({ createdAt: -1 });
    if (!latest) {
      throw new ApiError(404, 'No verification attempt found to dispute', 'NO_ATTEMPT');
    }
    latest.status = 'disputed';
    latest.disputeReason = req.body.reason;
    latest.disputedAt = new Date();
    await latest.save();

    await User.findByIdAndUpdate(req.user._id, { verificationStatus: 'disputed' });

    res.json({
      success: true,
      message: 'Your identity dispute has been submitted for human review.',
      data: { status: 'disputed' },
    });
  })
);

export default router;
