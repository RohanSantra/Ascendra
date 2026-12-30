# Deployment Checklist

Use this checklist before deploying Ascendra to staging or production. Passing local unit/integration tests does not certify external providers or production infrastructure.

## Live Deployments

- [x] **Vercel frontend**: https://ascendra-umber.vercel.app (project `ascendra`, root `frontend/`, SPA rewrites in `frontend/vercel.json`).
- [ ] **Render backend**: Deploy using [render.yaml](../../render.yaml) (`rootDir: backend`, `buildCommand: npm ci`, `startCommand: npm start`, health check `/api/v1/health/live`), then set `VITE_API_BASE_URL` on Vercel and `CLIENT_URL` on Render.
- [ ] **Vercel Authentication**: Note that default SSO protection is enabled on `*.vercel.app` URLs (`all_except_custom_domains`). Add a custom domain or adjust Deployment Protection in Vercel Project Settings if public access is needed.

## Runtime & database

- [ ] Node.js `>=22.22.0` installed and `npm ci` used with committed lockfiles in both `backend/` and `frontend/`.
- [ ] MongoDB **replica set** configured (transactions fail on standalone MongoDB).
- [ ] Automated backups and restore drills verified; preserve append-only `AuditLog`, `MembershipHistory`, `MatchRun`, and `CurriculumSnapshot` collections.
- [ ] Required unique and TTL indexes verified via `backend/scripts/audit-database-readiness.js`.
- [ ] Initial platform administrator bootstrapped once with `npm run bootstrap` (separate identity from tenant admins).

## Environment & security

- [ ] `CLIENT_URL` matches the exact HTTPS frontend origin (same-site with API for HTTP-only SameSite refresh cookies).
- [ ] Independent, high-entropy `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `AUTH_OTP_SECRET` configured server-side.
- [ ] `GOOGLE_CLIENT_ID` (backend) matches `VITE_GOOGLE_CLIENT_ID` (frontend), with authorized JS origins configured in Google Cloud.
- [ ] `RECAPTCHA_SECRET_KEY` and `RECAPTCHA_ALLOWED_HOSTNAMES` set server-side (required outside `development`/`test`); only `VITE_RECAPTCHA_V2_SITE_KEY` exposed to frontend.
- [ ] No server secrets placed in any `VITE_*` variable or committed to Git.
- [ ] Shared rate limiting, proxy trust, HTTPS termination, and CORS headers configured at the ingress/gateway for multi-instance deployments.

## External providers (manual staging verification)

- [ ] **SMTP**: Verify real delivery of signup OTP, password reset/setup, invitation, and notification emails.
- [ ] **Cloudinary**: Verify private asset uploads, signed/expiring downloads, video playback range requests, and post-commit cleanup.
- [ ] **Monitoring**: Wire process supervisor signals to graceful shutdown (`src/server.js`), monitor `/api/v1/health/live` and `/api/v1/health/ready`, and track notification outbox/fanout backlogs.

See [backend/docs/OPERATIONS.md](../../backend/docs/OPERATIONS.md) and [backend/docs/SETUP.md](../../backend/docs/SETUP.md) for full details.
