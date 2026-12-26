import express from 'express';
import { z } from 'zod';
import { User, IdentityVerification, Notification } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import {
  COUNTRY_DOCUMENT_REQUIREMENTS,
  getCountryDocumentSpec,
  createVerificationSession,
  verifyWebhookSignature,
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
        countrySpec: session.countrySpec,
        expiresAt: session.expiresAt,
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

    const {
      applicantId,
      externalUserId,
      reviewResult,
      countryCode = 'US',
      documentType = 'NATIONAL_ID',
      providerPersonId,
      livenessPassed = true,
      documentAuthentic = true,
    } = req.body || {};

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

    if (reviewAnswer !== 'GREEN' || !livenessPassed || !documentAuthentic) {
      verification.status = 'rejected';
      verification.livenessPassed = Boolean(livenessPassed);
      verification.documentAuthentic = Boolean(documentAuthentic);
      verification.reviewNotes = reviewResult?.rejectReason || 'Document or liveness check failed';
      await verification.save();

      user.verificationStatus = 'rejected';
      await user.save();

      await Notification.create({
        recipient: user._id,
        type: 'identity',
        title: 'VEYLO Human ID verification needs attention',
        body: verification.reviewNotes,
        link: '/verify-identity',
      });

      return res.json({ success: true, data: { status: 'rejected' } });
    }

    // Compute privacy-preserving identity hash (NEVER raw national ID or biometrics)
    const identityHash = computeIdentityHash({
      countryCode: countryCode || verification.countryCode,
      documentType: documentType || verification.documentType || 'NATIONAL_ID',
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

      await Notification.create({
        recipient: user._id,
        type: 'identity',
        title: 'Identity verification sent for manual review',
        body: 'VEYLO enforces one verified account per person. Our trust team is reviewing your case.',
        link: '/verify-identity',
      });

      return res.status(200).json({
        success: true,
        data: { status: 'duplicate_review', duplicateDetected: true },
      });
    }

    // Atomic concurrency-safe activation relying on MongoDB unique partial index on identityHash
    try {
      verification.status = 'approved';
      verification.identityHash = identityHash;
      verification.documentType = documentType || verification.documentType;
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

        return res.status(200).json({
          success: true,
          data: { status: 'duplicate_review', duplicateDetected: true, concurrencyGuard: true },
        });
      }
      throw err;
    }

    await Notification.create({
      recipient: user._id,
      type: 'identity',
      title: 'VEYLO Human ID Verified!',
      body: 'Your account is now verified with VEYLO Human ID. Welcome to trusted global networking.',
      link: '/feed',
    });

    res.json({
      success: true,
      data: {
        status: 'approved',
        isVerifiedHuman: true,
        role: user.role,
      },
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
