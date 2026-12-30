# Ascendra

Multi-organization competency-based training portal with explainable trainer matching and structured learning delivery.

## Overview

Ascendra is a multi-tenant MERN application (`frontend/` + `backend/`) designed around four separated roles:

- **Learners (`trainee`)**: Discover courses, complete structured lessons and assessments, track progress, and download or verify certificates.
- **Trainers (`trainer`)**: Maintain profiles, submit competency evidence for verification, accept assignments, author courses and assessments, and review learner feedback.
- **Organization Administrators (`admin`)**: Manage memberships, invitations, trainer approvals, competencies, training requirements, explainable trainer matching, assignments, reports, and audit logs.
- **Platform Administrators (`platform_admin`)**: Operate in an isolated global console to review organization applications, manage directories, monitor health/audit logs, and oversee notification operations and support.

## Tech Stack

- **Backend**: Node.js `>=22.22.0`, Express 5, MongoDB / Mongoose 9 (replica set required for transactions), Zod, JWT + HTTP-only refresh cookies, Cloudinary (private uploads), Nodemailer (SMTP).
- **Frontend**: React 19, Vite 8, React Router 8, Tailwind CSS v4, Radix UI, TanStack Query 5, Zustand 5, React Hook Form + Zod, Recharts, Video.js, PDF.js (`pdfjs-dist`) for private document reading, and `pdf-lib` + `qrcode` for certificate generation.

## Live Deployment

- **Frontend (Vercel)**: https://ascendra-umber.vercel.app
- **Backend (Render)**: Blueprint configured in [render.yaml](render.yaml) (`rootDir: backend`, health check `/api/v1/health/live`). Once deployed, set `VITE_API_BASE_URL` in Vercel to `<render-url>/api/v1` and `CLIENT_URL` in Render to `https://ascendra-umber.vercel.app`.

## Quick Start

Requires **Node.js `>=22.22.0`**, **npm `>=10`**, and a **MongoDB replica set** (a single-node replica set is sufficient locally).

### 1. Backend (`http://localhost:5000/api/v1`)

```powershell
cd backend
npm ci
Copy-Item .env.example .env
# Set CLIENT_URL, MONGODB_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET (plus SMTP/Cloudinary/Google/reCAPTCHA as needed)
# For local demo seeding, also set DEMO_SEED_PASSWORD; see backend/scripts/README-seed-demo-data.md
npm run dev
```

Bootstrap the first platform administrator (once, separate from tenant admins):

```powershell
npm run bootstrap
```

### 2. Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
# Set VITE_API_BASE_URL (plus VITE_GOOGLE_CLIENT_ID and VITE_RECAPTCHA_V2_SITE_KEY as needed)
npm run dev
```

Never place server secrets in any `VITE_*` variable or commit real `.env` files.

## Verification Commands

| Package | Command | Purpose |
| --- | --- | --- |
| `backend/` | `npm run lint` / `npm run format:check` | ESLint boundary checks and Prettier verification |
| `backend/` | `npm test` / `npm run test:coverage` | Node test runner unit & integration suite |
| `backend/` | `npm run docs:inventory` | Regenerate route & model metadata without connecting to MongoDB |
| `frontend/` | `npm run lint` / `npm run format:check` | ESLint and Prettier verification |
| `frontend/` | `npm test` | Vitest unit and component tests |
| `frontend/` | `npm run build` | Production Vite build |
| `frontend/` | `npm run test:e2e` | Playwright smoke suite (intercepted APIs) |
| `frontend/` | `npm run check` | Runs lint, format check, unit tests, and build |

## Documentation

Start at the **[Documentation Index](docs/README.md)**:

- [Architecture Overview](docs/architecture/overview.md) · [API Overview](docs/api/overview.md) · [Database Overview](docs/database/overview.md) · [Security Overview](docs/security/overview.md)
- [Current Status & Known Gaps](docs/development/status-and-gaps.md) · [Deployment Checklist](docs/deployment/checklist.md)
- [Backend Documentation](backend/docs/README.md) · [Frontend Architecture](frontend/docs/architecture/overview.md)
- [Global Demo Access](docs/demo-access.md)
