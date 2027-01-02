# VEYLO — Connect. Share. Belong.

**VEYLO** is a commercial-grade, bilingual (**English LTR / Arabic RTL**) global social networking platform built on one foundational principle: **one verified real-world human = one trusted account**.

---

## Core Capabilities

### Identity, Trust & Security
- **VEYLO Human ID**: Sumsub-backed identity & liveness verification with database-enforced unique partial indexes on irreversible, server-peppered `identityHash` values. Raw ID images, national ID numbers, and biometric templates are **never** stored in MongoDB.
- **Auth & Account Security**: Bcrypt password hashing, JWT access tokens + rotating refresh tokens with reuse detection, TOTP Two-Factor Authentication (2FA), active session revocation, account recovery, GDPR/PDPL JSON data export, and account deletion.
- **Dev-Only Signed Webhook Simulator**: Local development includes a non-production Sumsub webhook simulator (`POST /api/v1/identity/dev-simulate-webhook`, automatically locked with `403` when `NODE_ENV=production`) to test approval, rejection, and duplicate-identity enforcement end-to-end.

### Social Feed & Rich Creation
- **My Feed, My Rules**: 7 feed modes (`For You`, `Following`, `Friends`, `Latest`, `Trending`, `Interests`, `Communities`), chronological-only toggle, hidden topics, transparent *"Why this post?"* explanations, and instant reset.
- **Rich Posts**: Text, images, carousels, videos, long-form articles, polls, **Voice Posts** (`MediaRecorder`), **SSRF-safe OpenGraph Link Previews**, **hover-only 5-reaction picker** (`Like`, `Love`, `Insightful`, `Celebrate`, `Support`), **inline post editing & Edit History** (*Context Before Sharing*), nested comment replies, reposts/quotes, bookmarks, collections, and delete confirmation modals.
- **Smart Composer & Discovery**: `localStorage` draft auto-save/restore, live `@mention` / `#hashtag` typeahead autocomplete (`/api/v1/explore/suggest`), **Interactive Image Cropper** (drag/zoom/rotate, circular avatar & `3:1` cover presets, anti-pixelation export), **Multi-Photo Cropped Carousels** (up to 6 images, swipeable RTL-aware viewer), XSS-safe clickable `<RichText>` links, full-screen `MediaLightbox`, `IntersectionObserver` infinite scroll (honoring Digital Wellbeing settings), live Socket.IO *"new posts available"* pill, **universal EN/AR Emoji Picker**, instant header search dropdown, mobile pull-to-refresh, and sticky mobile bottom navigation.
- **Growth & Mobile PWA**: Installable PWA (`manifest.webmanifest`, offline-safe `sw.js` preserving Web Push, smart install banner), native OS Share Sheet (`navigator.share`), **Verified Invite Links** (`/join/:username` auto-connect + counter + live notification), and privacy/XSS-safe **Dynamic OpenGraph Share Routes** (`/share/post/:id`, `/share/profile/:username`, `/share/join/:username`).

### Stories & Instagram-Style Reels
- **Interactive Stories Viewer**: Full-screen modal with segmented auto-advancing progress bars, RTL-aware tap zones, hold-to-pause, quick emoji reactions, inline **Reply via DM**, and author-only Viewers drawer.
- **Vertical Snap-Scroll Reels**: Scrollbar-free vertical player with `IntersectionObserver` auto-play/pause, desktop step arrows, double-tap heart burst, playback progress bar, inline Follow, comments drawer, save/share/report, and BullMQ + `ffmpeg` background thumbnailing.
- **Configurable Reel Content Safety**: Persisted `PlatformPolicy` (`reel_safety`) controlled live from `/admin/settings` and `/admin/reels` to block or hold **nudity/pornography**, **dance content**, and custom EN/AR keywords — combining an upload gate, optional live OpenAI/Gemini Vision video-frame screening, and human moderation.

### Communication, Communities & Signature Features
- **Real-Time Messaging & Calls**: Private & group chats via Socket.IO, client-side **WebCrypto E2EE** (ECDH P-256 + HKDF-SHA256 + AES-256-GCM), attachments, voice notes, reactions, replies, edits, disappearing timers, unread badges, online presence, read receipts, and **WebRTC** voice/video call signaling.
- **VEYLO Circles**: Private custom audiences (`Family`, `Close Friends`, `Work`) enforced at the API & database query level.
- **Universal Language**: Full EN (`LTR`) and AR (`RTL`) UI with strict 1:1 key parity, non-destructive translation (OpenAI / Gemini / local fallback), Redis caching, and 👍/👎 translation quality feedback.
- **Knowledge Rooms & Contribution Reputation**: Source-backed Q&A, voting, accepted answers, and contribution-based badges (*Helpful Contributor*, *Trusted Contributor*, *Knowledge Guide*).
- **Digital Wellbeing & Onboarding**: 3-step first-run onboarding wizard, daily usage tracker with calm break/limit nudges, quiet hours, hide engagement counters, and no-infinite-scroll mode.
- **Ecosystem**: Communities/Groups, Events & Shared Memories, Business Pages, Marketplace, Creator Transparency Studio, and a 14-section **Enterprise Admin Console** with RBAC, live third-party provider telemetry, and immutable Audit Logs.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Vue 3 (JavaScript), Vue Router 4, Vuex 4, Axios, Bootstrap 5, SCSS Design Tokens, Socket.IO Client, Vitest, Vue Test Utils |
| **Backend** | Node.js (ESM), Express 4, MongoDB 7 + Mongoose 8, Redis 7 (`ioredis`), BullMQ 5, Socket.IO, Multer, Zod, Helmet |
| **Integrations** | Sumsub WebSDK, Cloudinary / S3 (SigV4), `ffmpeg`, OpenAI / Google Gemini, modular Email / SMS / Push / Payment adapters |

---

## Quick Start

### 1. Install Dependencies
```bash
npm run install:all
cp .env.example .env
```

### 2. Start Infrastructure (Recommended)
```bash
npm run infra:up      # Starts persistent MongoDB 7 (27017) & Redis 7 (6379) via Docker
```
> *No Docker?* You can skip this step — the server automatically falls back to disk-persisted WiredTiger (`server/.data/mongodb`) so your data still persists across restarts.

### 3. Run Development Servers
```bash
npm run dev:server    # Express API + Socket.IO on http://localhost:5050 (auto-seeds 34 users & 108 posts on empty DB)
npm run dev:client    # Vue 3 Vite client on http://localhost:5173
```

### Full-Stack Docker Deployment
```bash
docker compose up --build -d
```

---

## Local Development Demo Accounts

> **Warning**: These credentials are for **local development only**. Never enable demo accounts or sandbox verification in production.

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@veylo.app` | `VeyloDev2026!` |
| **Moderator** | `mod@veylo.app` | `VeyloDev2026!` |
| **Verified Creator** | `osama@veylo.app` | `VeyloDev2026!` |
| **Verified User** | `tariq@veylo.app` | `VeyloDev2026!` |
| **Unverified User** | `unverified@veylo.app` | `VeyloDev2026!` |

---

## Third-Party Integrations & Provider Health

Configure optional live keys in `.env` — inspect readiness anytime at `GET http://localhost:5050/health` (secrets are never exposed) or in **Admin Console → Overview** (`/admin`). See [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) for full setup guides covering:
- **Sumsub WebSDK** + `ngrok` / `cloudflared` signed webhook tunnel
- **Cloudinary** (SHA-1 signed) & **S3-Compatible Storage** (AWS SigV4)
- **OpenAI / Gemini** translation, moderation assist & Reel Vision frame screening

---

## Automated Testing & Build

```bash
npm run test:server   # Backend security, Human ID concurrency, E2EE, Reels safety, SSRF & API tests
npm run test:client   # Frontend Vue 3 component, Vuex, WebCrypto E2EE, RTL & 1:1 EN/AR i18n parity tests
npm run build:client  # Production Vite bundle verification
npm run test:e2e      # Playwright Chromium E2E, desktop/mobile iPhone SE RTL & WCAG A/AA axe-core QA
```

> Playwright runs against an isolated in-memory backend on port `5055` and Vite dev server on port `5174`, so it never modifies your local MongoDB database. To inspect the HTML report after a run, execute `npm --prefix client run test:e2e:report`.

---

## Roadmap Status

- **Completed (Phases 1–10 + User-Growth Sprint)**:
  - Phase 1: Persistent MongoDB 7, Redis 7, BullMQ v5 & graceful shutdown
  - Phase 2: Full Messaging, WebCrypto E2EE & WebRTC Voice/Video Calls
  - Phase 3: Inline Post Edit/History, 5-Reaction Picker, Nested Comments & Media Dropzones
  - Phase 4: Sumsub WebSDK/Simulator, Cloudinary/S3 + `ffmpeg`, OpenAI/Gemini AI & Provider Telemetry
  - Phase 5: Vertical Reels (+ Safety Controls), Lightbox, Infinite Scroll, `#/@` Rich Text, Emoji Picker, Live Search & Mobile Bottom Nav
  - Phase 6: Interactive Stories Viewer, Voice Posts, SSRF-Safe Link Previews, Reputation Badges, 3-Step Onboarding & Active Wellbeing Nudges
  - Phase 7: Live Outbound Delivery (`Email`, `SMS/OTP`, `Web Push`) & Security Alerts
  - Phase 8: Automated Browser E2E, RTL & Accessibility QA (`Playwright` + `@axe-core/playwright`)
  - User-Growth Sprint: Installable Mobile PWA, Pull-to-Refresh, Multi-Photo Cropped Carousels, Native Share, Verified Invite Links (`/join/:username`) & OpenGraph Share Cards (`/share/*`)
  - Phase 9: Horizontal Scaling (`@socket.io/redis-adapter`, Redis distributed rate limiting, `/health/live` & `/health/ready` probes), RFC 5766 Coturn WebRTC TURN/STUN, hardened Nginx, `docker-compose.prod.yml` & backup/restore scripts
  - Phase 10: Live Monetization (`Stripe` / `Moyasar` / `Tap` adapters + signed idempotent webhooks), Creator Tips (90/10 split), Fan Subscriptions, Payout Requests & Admin Payouts Queue

---

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Third-Party Integrations](docs/INTEGRATIONS.md)
- [Production Deployment & Scaling](docs/DEPLOYMENT.md)
- [Privacy Impact Assessment (GDPR & PDPL)](docs/PRIVACY_IMPACT_ASSESSMENT.md)
