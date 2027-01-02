# VEYLO Production Deployment & Scaling Runbook

This guide covers deploying **VEYLO** to staging and production with horizontal scaling, distributed Socket.IO + rate limiting, WebRTC TURN/STUN calls over 4G/5G/NAT, hardened Nginx caching, and automated MongoDB backups.

---

## 1. Architecture Overview

```text
Internet (HTTPS / WSS)
        │
        ▼
  TLS Load Balancer / Cloudflare / Nginx Gateway
        │
   ┌────┴─────────────────────────┐
   ▼                              ▼
veylo-server (Replica 1)   veylo-server (Replica 2)
   │                              │
   ├── Redis 7 ◄── Socket.IO Redis Adapter (pub/sub)
   │           ◄── Distributed Rate Limiter (INCR/PEXPIRE)
   │           ◄── BullMQ Queues + Translation Cache
   └── MongoDB 7 (Replica Set recommended in prod)
        │
   Coturn / Managed TURN (RFC 5766 ephemeral HMAC-SHA1 credentials)
```

---

## 2. Pre-Launch Secrets & Environment Checklist

Generate strong, unique production secrets before booting with `STRICT_PROD_SECRETS=true`:

```bash
# Generate 64-byte hex secrets
openssl rand -hex 64   # -> JWT_ACCESS_SECRET
openssl rand -hex 64   # -> JWT_REFRESH_SECRET
openssl rand -hex 64   # -> IDENTITY_HASH_PEPPER
openssl rand -hex 32   # -> SUMSUB_WEBHOOK_SECRET
openssl rand -hex 32   # -> TURN_SHARED_SECRET
```

Required production values in `.env`:
- `NODE_ENV=production`
- `STRICT_PROD_SECRETS=true` (server refuses to start if any `veylo_dev_*` default secret remains)
- `COOKIE_SECURE=true`
- `CLIENT_URL=https://yourdomain.com`
- `MONGODB_URI` (use MongoDB Atlas or a self-hosted replica set for multi-document transactions)
- `REDIS_URL` (required for Socket.IO cross-replica delivery, distributed rate limiting, and BullMQ)
- `STORAGE_PROVIDER=cloudinary` or `s3` (do **not** rely on local container disk in multi-replica production)
- `EMAIL_PROVIDER`, `SMS_PROVIDER`, `PUSH_PROVIDER` (see [INTEGRATIONS.md](./INTEGRATIONS.md))

---

## 3. Running the Production Docker Stack

```bash
# Core stack (MongoDB, Redis, 2× API replicas, Nginx gateway)
docker compose -f docker-compose.prod.yml up -d --build

# With self-hosted Coturn TURN/STUN relay (recommended for 4G/5G calls)
docker compose -f docker-compose.prod.yml --profile turn up -d --build

# Scale API replicas horizontally
docker compose -f docker-compose.prod.yml up -d --scale server=4
```

### Orchestration Health Probes
- **Liveness**: `GET /health/live` → `200 { status: "alive", instanceId }`
- **Readiness**: `GET /health/ready` → `200` when MongoDB is connected, `503` otherwise
- **Full Diagnostics**: `GET /health` → database, Redis, `scaling.socketAdapter`, `scaling.rateLimitStore`, and non-secret `providers` status (including `providers.webrtc`).

---

## 4. WebRTC TURN / STUN Configuration

Voice and video calls fetch ICE config dynamically from `GET /api/v1/messaging/ice-servers` (authenticated, cached client-side).

### Option A — Self-Hosted Coturn (Ephemeral HMAC-SHA1)
Set in `.env` and enable `--profile turn`:
```env
TURN_REALM=veylo.app
TURN_URLS=turn:turn.veylo.app:3478?transport=udp,turn:turn.veylo.app:3478?transport=tcp,turns:turn.veylo.app:5349?transport=tcp
TURN_SHARED_SECRET=<same secret passed to Coturn>
TURN_CREDENTIAL_TTL_SECONDS=43200
```
Open firewall ports: `3478/tcp`, `3478/udp`, `5349/tcp`, and UDP relay range `49152-49200`.

### Option B — Managed TURN (Cloudflare Calls / Twilio / Metered)
Set `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL` (leaving `TURN_SHARED_SECRET` empty).

---

## 5. Multi-Replica Socket.IO & Rate Limiting Notes

- **Cross-replica delivery**: When `REDIS_URL` is reachable, `server.js` automatically binds `@socket.io/redis-adapter`. Verify `scaling.socketAdapter === "redis"` on `/health`.
- **Presence accuracy**: Disconnect handlers check `io.in("user:<id>").fetchSockets()` across the cluster before marking a user offline, so closing one tab never drops an active user offline.
- **Distributed rate limits**: `rateLimit.middleware.js` uses atomic Redis `INCR` + `PEXPIRE` (`1000 req / 15 min` global API, `60 req / 15 min` auth endpoints).
- **HTTP Long-Polling**: If deploying behind an external Load Balancer (AWS ALB, Cloudflare, HAProxy), enable **WebSocket upgrade** and sticky sessions for Socket.IO long-polling fallbacks (or force `transports: ['websocket']`).

---

## 6. Automated MongoDB Backups & Disaster Recovery

Run an on-demand backup via Docker:
```bash
docker compose -f docker-compose.prod.yml --profile backup run --rm backup
```

Or schedule daily backups on host cron (`03:00 UTC`, retaining 14 days):
```cron
0 3 * * * /path/to/VEYLO/scripts/backup-mongodb.sh >> /var/log/veylo-backup.log 2>&1
```

Restore from an archive (destructive `--drop` replace):
```bash
MONGODB_URI="mongodb://..." ./scripts/restore-mongodb.sh ./backups/veylo-20270102T030000Z.archive.gz
```

---

## 7. Staging → Production Promotion Checklist

1. Confirm GitHub Actions CI passes (`backend-tests`, `frontend-tests-and-build`, `e2e-browser-qa`).
2. Verify `/health/ready` returns `200` and `/health` reports:
   - `database.status: "connected"`
   - `redis.status: "connected"`
   - `scaling.socketAdapter: "redis"`
   - `scaling.rateLimitStore: "redis"`
   - `providers.webrtc.turnConfigured: true` (for live calls)
   - `providers.storage.configured: true` (Cloudinary or S3)
   - `providers.sumsub.configured: true` (live Human ID verification)
3. Confirm `NODE_ENV=production` locks down `POST /api/v1/identity/dev-simulate-webhook` with `403`.
4. Confirm HTTPS terminates cleanly with valid TLS certificates (Let's Encrypt / Cloudflare) and `sw.js` + `manifest.webmanifest` serve with `Cache-Control: no-cache, no-store, must-revalidate`.
