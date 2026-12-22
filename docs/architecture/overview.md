# Architecture Overview

Ascendra is a multi-tenant MERN application organized as a React 19 + Vite single-page frontend (`frontend/`) paired with an Express 5 + Mongoose modular monolith backend (`backend/`).

## Runtime boundaries

- **Backend (`backend/src/`)**:
  - `app.js` configures security headers (`helmet`), CORS (`CLIENT_URL` with credentials), request correlation IDs, asynchronous request context, compression, rate limiting (300 requests / 15 min per process), request timeout (30s), JSON body parsing (`500kb` limit), and `/api/v1` routes.
  - `server.js` connects to MongoDB, starts an in-process background worker interval (every 15 seconds, guarded against overlapping cycles) for calendar reminders, deadline reminders, notification fanout, and email outbox delivery, then listens and handles bounded graceful shutdown.
  - `routes/index.js` composes 30 feature modules under `/api/v1`. Each feature co-locates its routes, controllers, services, validation schemas, repositories, serializers, and models.
- **Frontend (`frontend/src/`)**:
  - React 19, Vite 8, React Router 8 (`createBrowserRouter`), Tailwind CSS v4, Radix UI primitives, TanStack Query 5 (server state), Zustand 5 (in-memory auth, org context, workspace scope, draft guard), React Hook Form + Zod.
  - `src/lib/api/apiClient.js` attaches the in-memory Bearer access token, coordinates single-flight cookie-based token refresh (`navigator.locks` when available), and attaches `X-Organization-Id` only when explicitly passed by a feature API call.
  - Client-side PDF certificate generation lazy-loads `pdf-lib`, `@pdf-lib/fontkit`, local Unicode fonts, and `qrcode`.

## Personas and workspace separation

1. **Learners (`trainee`)**: Discover courses, enroll, study protected lessons/videos/documents with checkpoint tracking, complete assessments/questionnaires, track progress, and download/verify certificates.
2. **Trainers (`trainer`)**: Maintain a trainer profile, submit linked competency evidence for review, accept training assignments, author courses/curricula/assessments/materials, and review learner feedback.
3. **Organization Administrators (`admin`)**: Manage organization profile/settings, review membership requests and invitations, end memberships with immutable history, approve trainer eligibility, manage competencies/skills/training requirements, run explainable trainer matching, assign trainers, and inspect reports and audit logs.
4. **Platform Administrators (`platform_admin`)**: Operate in an isolated platform scope to review organization applications, manage organization/user directories, monitor platform health/audit logs, and oversee notifications and support inboxes. Platform administration never confers tenant membership permissions.

## Core business workflows

1. **Onboarding & Membership Lifecycle**: Public discovery -> path selection (individual vs. organization) -> OTP-verified email/password or Google signup -> mandatory resume/qualification uploads for trainee/trainer applications -> admin review & approval. Formal membership ending records a reason, appends an immutable lifecycle snapshot in the same transaction, and revokes tenant access; rejoining preserves history and requires fresh approval.
2. **Competency Evidence & Explainable Trainer Matching**: Active competencies/skills are admin-managed. Trainers submit typed evidence with optional private attachments. Administrators verify evidence and trainer eligibility separately. Matching runs against training requirements using versioned scoring configuration, records immutable match history, and validates current suitability/capacity before creating assignments.
3. **Course Authoring & Protected Learning Delivery**: Trainers/admins author courses, upload private materials, build versioned curricula, and configure enrollment policies and assessments/questionnaires. Learners study published snapshots with server-authoritative progress revisions, expiring media URLs, and certificate issuance.
4. **Governance, Calendar & Notifications**: Automatic deadline calendars, announcement/event fanout, transactional notification outbox with retries, confidential support routing, and scoped audit logging.

For deep dives, see [backend/docs/ARCHITECTURE.md](../../backend/docs/ARCHITECTURE.md), [backend/docs/MODULES.md](../../backend/docs/MODULES.md), and [frontend/docs/architecture/overview.md](../../frontend/docs/architecture/overview.md).
