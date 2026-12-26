# VEYLO System Architecture

## Modular Monolith Design
VEYLO starts as a cleanly bounded modular monolith on Node.js + Express + MongoDB + Redis + Socket.IO + BullMQ.
Each domain lives in `server/src/modules/<domain>/` with its own controller, validation schemas, and routes, backed by dedicated Mongoose models in `server/src/models/`.

## Core Architectural Decisions
1. **VEYLO Human ID (One Person = One Account)**:
   - Sumsub adapter (`server/src/services/sumsub.service.js`) creates applicant verification sessions and verifies HMAC-SHA256 webhooks.
   - Raw ID images, national ID numbers, and biometric templates are **never** stored in MongoDB.
   - A salted, peppered HMAC-SHA256 `identityHash` derived from Sumsub's verified document/person identifier is stored with a MongoDB **unique partial index** on `IdentityVerification` and `User` to enforce 1:1 uniqueness atomically and prevent concurrent duplicate registrations.
   - Suspected duplicates are routed to `status: 'duplicate_review'` for manual moderation review.
2. **Authentication & Security**:
   - Passwords hashed with `bcryptjs` (cost 12).
   - Short-lived JWT access tokens + rotating refresh tokens stored hashed in `Session` collection with HTTP-only cookie support and reuse detection.
   - Optional TOTP 2FA (`speakeasy`).
   - RBAC (`guest`, `unverified`, `verified`, `creator`, `business`, `moderator`, `admin`) enforced on every backend route.
   - Every admin action is written to immutable `AuditLog`.
3. **Real-Time & Background Jobs**:
   - Socket.IO handles messaging, presence, typing indicators, notifications, and WebRTC call signaling (`call:offer`, `call:answer`, `call:ice`, `call:end`).
   - BullMQ (backed by Redis when available, with graceful in-process fallback for local dev without Redis) handles video/reel transcoding, thumbnail generation, story expiration, and GDPR data exports.
4. **Horizontal Scaling Path**:
   - Stateless API servers behind a load balancer.
   - Redis Socket.IO adapter for multi-node WebSockets.
   - MongoDB replica set with read replicas and cursor-based pagination everywhere.
   - External media offloaded to Cloudinary/S3 + CDN.
