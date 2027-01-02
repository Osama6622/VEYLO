# VEYLO — Third-Party Integrations Guide (Sandbox & Production)

All external integrations in VEYLO sit behind modular backend service layers in `server/src/services/` so credentials never reach the Vue client and local development works cleanly without paid third-party keys.

Check live provider readiness anytime via:
- `GET /health` → `providers` object (never exposes secrets)
- **Admin Dashboard → Overview → Third-Party Integration Providers** (`/admin`)

---

## 1. Sumsub Identity Verification (`VEYLO Human ID`)

- **Service**: [sumsub.service.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/services/sumsub.service.js)
- **Routes**: [identity.routes.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/modules/identity/identity.routes.js)
- **UI**: [IdentityVerificationView.vue](file:///Users/osamanoshy/Dev/VEYLO/client/src/views/auth/IdentityVerificationView.vue)

### Local Sandbox Mode (No Keys Required)
When `SUMSUB_APP_TOKEN` and `SUMSUB_SECRET_KEY` are blank, `POST /api/v1/identity/session` starts a `sandbox` session and the UI displays a **Local Dev Only** simulator. Clicking **Approve**, **Simulate Duplicate**, or **Simulate Rejection** constructs a realistic Sumsub `applicantReviewed` payload, signs it with HMAC-SHA256 using `SUMSUB_WEBHOOK_SECRET`, verifies the signature, and runs the exact production database pipeline (including the unique `identityHash` constraint and Socket.IO `identity:updated` push).

> The simulator endpoint `POST /api/v1/identity/dev-simulate-webhook` returns `403 FORBIDDEN` automatically whenever `NODE_ENV=production`.

### Live Sumsub Sandbox / Production Setup
1. Set these variables in `.env`:
   ```env
   SUMSUB_APP_TOKEN=sbx:xxxxxxxx
   SUMSUB_SECRET_KEY=xxxxxxxx
   SUMSUB_WEBHOOK_SECRET=your_webhook_hmac_secret
   SUMSUB_LEVEL_NAME=basic-kyc-level
   SUMSUB_BASE_URL=https://api.sumsub.com
   ```
2. Expose your local backend for signed Sumsub webhooks during sandbox testing:
   ```bash
   # Using cloudflared or ngrok
   cloudflared tunnel --url http://127.0.0.1:5050
   # or
   ngrok http 5050
   ```
3. Configure the webhook URL in the Sumsub Dashboard:
   ```text
   https://<your-tunnel-domain>/api/v1/identity/webhooks/sumsub
   ```
   - Subscribe to `applicantReviewed`
   - Verification uses raw request bytes (`req.rawBody`) and timing-safe HMAC-SHA256 comparison (`x-payload-digest` or `x-sumsub-signature`).

---

## 2. Media Object Storage (Cloudinary / S3) & `ffmpeg` Worker

- **Service**: [media.service.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/services/media.service.js)
- **Worker**: [media.queue.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/jobs/media.queue.js)

### Cloudinary
```env
STORAGE_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```
Uploads use signed SHA-1 REST requests (`https://api.cloudinary.com/v1_1/<cloud_name>/<resource_type>/upload`) and remove temporary local files after upload completes.

### S3-Compatible Object Storage (AWS S3 / Cloudflare R2 / MinIO)
```env
STORAGE_PROVIDER=s3
S3_ENDPOINT=https://s3.us-east-1.amazonaws.com
S3_REGION=us-east-1
S3_BUCKET=veylo-media
S3_ACCESS_KEY_ID=your_access_key
S3_SECRET_ACCESS_KEY=your_secret_key
S3_PUBLIC_BASE_URL=https://cdn.veylo.app
```
Uploads use AWS Signature Version 4 (`PUT`) implemented natively with Node `crypto` + `fetch`.

### Background Video Thumbnailing (`ffmpeg`)
- `server/Dockerfile` installs `ffmpeg` (`apk add --no-cache ffmpeg`) so containerized workers extract real JPEG video thumbnails at `0.5s`.
- Locally without `ffmpeg` installed, `media.queue.js` automatically generates a clean branded SVG poster fallback so uploads never fail.

---

## 3. Universal Language AI Translation & Moderation Assist

- **Service**: [ai.service.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/services/ai.service.js)
- **Routes**: [posts.routes.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/modules/posts/posts.routes.js)

### OpenAI / OpenAI-Compatible Endpoint
```env
AI_PROVIDER=openai
AI_API_KEY=sk-xxxxxxxx
AI_MODEL=gpt-4o-mini
AI_BASE_URL=https://api.openai.com/v1
```

### Google Gemini Endpoint
```env
AI_PROVIDER=gemini
AI_API_KEY=AIzaSyxxxxxxxx
AI_MODEL=gemini-2.0-flash
```

### Behavior & Safety Guarantees
- Translations are cached for **1 hour** in Redis (or memory fallback) to minimize token spend.
- Original post text is **never overwritten**.
- Users can submit 👍 / 👎 quality feedback via `POST /api/v1/posts/:postId/translation-feedback`.
- Automated moderation signals (`moderateContent`) **never auto-censor opinions**; flagged severe content is routed to human moderators (`Report` with `status: 'in_review'`).
- When `AI_PROVIDER=local` (or if an external API times out), translation gracefully falls back to VEYLO's built-in bilingual EN ↔ AR phrase engine.

---

## 4. Reel Visual & Context Content Moderation (Nudity/Porn & Dance Policy)

Administrators control Reel content safety dynamically from:
- **Admin Dashboard → Platform Settings → Reel Content Safety Policy** (`/admin/settings`)
  - Toggle **Block nudity & pornographic content** (`blockNudityAndPorn`)
  - Toggle **Block dance content on Reels** (`blockDanceContent`)
  - Toggle **Hold all new Reels for manual review** (`requireManualReviewAll`)
  - Choose enforcement mode: **Auto-block on upload (422)** or **Hold in Admin review queue (`pending_review`)**
  - Add custom EN/AR blocked keywords (`customBlockedKeywords`)
- **Admin Dashboard → Reels Moderation** (`/admin/reels`) — Approve or Reject held Reels with full audit logging.

### 3-Layer Enforcement
1. **Upload Gate (Immediate, Always On)**: Checks caption, hashtags, audio title, and filename against bilingual EN/AR safety patterns, custom keywords, and (when `AI_PROVIDER=openai`) OpenAI `/moderations`.
2. **Video Frame Vision AI Screening (Async Worker)**: When `ffmpeg` and a live Vision AI key (`AI_PROVIDER=openai` or `gemini`) are configured, [media.queue.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/jobs/media.queue.js) extracts up to 3 sample JPEG frames (`0.5s`, `2.5s`, `5s`) and scores them for nudity/pornography and dance via `moderateVideoFrames()`. Flagged Reels are automatically rejected or moved to `pending_review` and hidden from public `/api/v1/reels`.
3. **Human Review Queue & Reporting**: Community members can report any Reel directly from the player action rail, and moderators review flagged Reels in `/admin/reels`.

---

## 5. Outbound Delivery (Email, SMS/OTP & Browser Web Push)

All outbound delivery channels sit behind [notification-delivery.service.js](file:///Users/osamanoshy/Dev/VEYLO/server/src/services/notification-delivery.service.js) with automatic `console` fallbacks for local development.

### Email (`Resend` or `Postmark`)
```env
EMAIL_PROVIDER=resend        # console | resend | postmark
EMAIL_API_KEY=re_xxxxxxxx
EMAIL_FROM=VEYLO <no-reply@veylo.app>
```

### SMS / OTP (`Twilio`)
```env
SMS_PROVIDER=twilio          # console | twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxx
TWILIO_FROM_NUMBER=+15550001234
```
In non-production environments, `POST /api/v1/auth/phone/request-otp` returns `devOtp` so local developers can verify Phone OTP flows end-to-end without SMS spend.

### Browser Web Push (RFC 8292 VAPID + `/sw.js`)
```env
PUSH_PROVIDER=webpush        # console | webpush
VAPID_PUBLIC_KEY=<base64url_public_key>
VAPID_PRIVATE_KEY=<base64url_pkcs8_private_key>
VAPID_SUBJECT=mailto:security@veylo.app
```
- Generate a VAPID keypair anytime with `npx web-push generate-vapid-keys`.
- Normal pushes automatically respect **Digital Wellbeing Quiet Hours**, while **Security Alerts** (new-device sign-in, password reset, 2FA change, phone verification) always bypass quiet hours.




---

## 5. Payments, Creator Tips & Payouts (`Stripe` / `Moyasar` / `Tap`)

VEYLO ships with modular live adapters behind `FEATURE_PAYMENTS=true` (otherwise transparently operating in `sandbox_instant` mode for local development):

| Provider | Region | Required Env Vars |
| --- | --- | --- |
| **Stripe** | Global | `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| **Moyasar** | Saudi Arabia / GCC (`mada`, Apple Pay, cards) | `PAYMENT_PROVIDER=moyasar`, `MOYASAR_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET` |
| **Tap Payments** | MENA (`KNET`, `mada`, cards) | `PAYMENT_PROVIDER=tap`, `TAP_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET` |

### Key Endpoints
- **Creator Tips**: `POST /api/v1/commerce/creators/:creatorId/tip` (`90%` creator / `10%` platform fee by default via `PLATFORM_FEE_RATE`).
- **Fan Subscriptions & Platform Tiers**: `POST /api/v1/commerce/subscriptions/subscribe` & `POST /api/v1/commerce/subscriptions/cancel`.
- **Creator Payout Requests**: `GET / POST /api/v1/commerce/creator/payouts` (enforces minimum `10` and `amount <= availableBalance`).
- **Signed Webhook**: `POST /api/v1/commerce/webhooks/payments` (verifies `stripe-signature` or `x-veylo-payment-signature` via timing-safe HMAC-SHA256 on raw body; idempotent on unique `providerReference`).
- **Admin Payout Queue**: `GET /api/v1/admin/payouts` & `PATCH /api/v1/admin/payouts/:id` (`approve` | `mark_paid` | `reject`, writes immutable `AuditLog`).
