# VEYLO — Connect. Share. Belong.

**VEYLO** is a commercial-grade, next-generation global social networking platform built with **Vue 3 (JavaScript)**, **Node.js / Express**, **MongoDB / Mongoose**, **Redis**, **BullMQ**, and **Socket.IO**.

## Signature Capabilities
- **VEYLO Human ID**: One Person = One Account powered by Sumsub, signed HMAC webhooks, database-enforced unique partial indexes on irreversible server-peppered `identityHash` (never storing raw ID images or biometrics), duplicate detection, and manual review/disputes.
- **My Feed, My Rules**: 7 feed modes (`For You`, `Following`, `Friends`, `Latest`, `Trending`, `Interests`, `Communities`), chronological-only toggle, hidden topics, transparent *"Why this post?"* explanations, and instant preference reset.
- **VEYLO Circles**: Custom audiences (`Family`, `Close Friends`, `Work`, etc.) enforced at API & query level.
- **Universal Language**: Native English (`LTR`) and Arabic (`RTL`) with non-destructive post & message translation.
- **Context Before Sharing**: Community context notes with cited sources and transparent post edit history.
- **Digital Wellbeing**: Daily usage tracking, usage limits, break reminders, quiet hours, hide engagement counters, and no-infinite-scroll mode.
- **VEYLO Knowledge Rooms & Contribution Reputation**: Source-backed Q&A, voting, accepted answers, and constructive reputation.
- **Shared Memories, Stories, Reels, Real-Time Messaging (Socket.IO + E2EE + WebRTC signaling), Business Pages, Marketplace, Creator Studio & Enterprise Admin Console**.

## Quick Start (Local Development)
```bash
# 1. Install dependencies
npm run install:all

# 2. Start Backend API on http://localhost:5050 (auto-seeds 34 demo users & 108 posts if DB is empty; falls back to mongodb-memory-server if local MongoDB isn't running)
npm run dev:server

# 3. Start Vue 3 Frontend (http://localhost:5173)
npm run dev:client
```

## Production Docker Deployment
```bash
docker compose up --build -d
```

## Local Development Demo Credentials
> **WARNING**: These accounts are for **local development only**. Never use demo credentials or sandbox verification tokens in production.
- **Admin**: `admin@veylo.app` / `VeyloDev2026!`
- **Moderator**: `mod@veylo.app` / `VeyloDev2026!`
- **Verified Creator**: `layla@veylo.app` / `VeyloDev2026!`
- **Verified User**: `tariq@veylo.app` / `VeyloDev2026!`
- **Unverified User**: `unverified@veylo.app` / `VeyloDev2026!`

## Automated Testing
```bash
npm run test:server   # Backend security, Human ID duplicate/concurrency, RBAC & privacy tests
npm run test:client   # Frontend Vue 3 component, Vuex & RTL i18n tests
npm run build:client  # Verify production bundle
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Privacy Impact Assessment (GDPR & PDPL)](docs/PRIVACY_IMPACT_ASSESSMENT.md)
