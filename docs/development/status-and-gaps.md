# Current Status & Known Gaps

This document consolidates the current project state, deliberate scope decisions, and known issues discovered during repository auditing.

## Implemented capabilities

- Multi-tenant identity, OTP-verified email/password & Google signup, password setup/reset, and session management.
- Organization applications, invitations, membership review, formal membership ending with immutable history snapshots, and rejoining with fresh approval.
- Trainer profiles, mandatory application documents, competency/skill catalogs, evidence submission & verification, explainable trainer matching, immutable match history, and capacity-checked trainer assignments.
- Course studio, private materials, versioned curricula, enrollment policies, assessments, question bank, questionnaires, feedback, and protected learning console with resume/playback/progress checkpoints.
- Private PDFs use a lazy-loaded PDF.js reader with page navigation, search, thumbnails, outline, zoom and fullscreen controls; authorized images have a responsive zoomable reader, and unsupported formats retain authorized open/download actions.
- Client-side Unicode certificate PDF generation (lazy-loaded `pdf-lib` + `@pdf-lib/fontkit` + `qrcode`, including Devanagari vector outlines) and public certificate verification.
- Organization/platform dashboards, learning analytics, deadline calendars, notification preferences/fanout/outbox delivery, confidential support routing, settings, and scoped audit logs.

## Deliberate scope decisions

- Membership transfer, arbitrary role reassignment, and organization-admin replacement are deferred; changing organizations uses formal ending plus a new reviewed application.
- Optional AI features, proctoring, live classrooms, federation, offline sync, payments/marketplace, and custom certificate-template administration are out of scope.
- Devanagari PDF outlines render accurately for print/visual inspection but are not selectable PDF text.

## Known issues & repository findings

1. **Node.js version alignment**: Both `.nvmrc` and `package.json` `engines` require Node.js **`>=22.22.0`**. Older Node 22.x runtimes should be upgraded to match.
2. **OpenAPI coverage**: `backend/docs/openapi.yaml` lists registered operations and selected contracts, not full request/response schemas.
3. **Process-local rate limiting**: The Express rate limiter (`300 req / 15 min`) is in-memory per process; multi-instance deployments require a shared gateway/ingress limiter.
4. **File content scanning**: Raw document metadata checks do not perform malware/antivirus scanning.
