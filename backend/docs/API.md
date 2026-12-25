# API contracts

The default base is `/api/v1`; `API_VERSION` controls the mounted prefix. [openapi.yaml](openapi.yaml) describes the current operation inventory. [api-inventory.json](api-inventory.json) is generated from Express router composition and records source files and registered model metadata.

The OpenAPI document is an operation inventory, not a complete generated SDK contract: exact request/response schemas still require the linked validation/controller source. Do not infer accepted fields from a successful route registration alone. Regenerate the runtime inventory with `npm run docs:inventory` after route changes and update the OpenAPI document in the same change.

## Authentication and organization context

Protected requests use `Authorization: Bearer <access-token>`. Organization workflows also use `X-Organization-Id: <organization-id>` where organization middleware is applied. The server resolves an active session, current identity and approved membership. Body-supplied user/tenant/role values cannot replace that context.

Refresh/logout use the HTTP-only refresh cookie. Browser authentication requests validate their supplied origin/referrer against `CLIENT_URL`. Platform administrators use platform endpoints without a tenant membership; platform permissions and organization roles are different authorization dimensions.

Email/password signup starts at `/auth/register`. Google starts at `/auth/google/challenge` for a browser-bound nonce, then `/auth/google` verifies the ID token and either returns a session or a 202 verification challenge for a new account. Both signup methods finish at `/auth/register/verify`; Google challenges accept only the challenge identifier, email and code. `/auth/register/resend` is cooldown- and attempt-limited. `/auth/login`, `/auth/register`, `/auth/google` and `/auth/forgot-password` use server-verified reCAPTCHA v2. Google never auto-links an account by email alone.

`POST /auth/password/setup` requires a bearer session for the Google-only account and emails a setup link. The link uses the existing `/auth/reset-password` token redemption endpoint. Public recovery does not create a new sign-in method for a Google-only account.

Notification operations require `scope=platform` or `scope=organization`. Platform administrators can inspect platform delivery status; retries and platform communications require the relevant explicit permission. Support routes also require an explicit `scope`; resource and confidential-handler authorization still applies in services.

## Responses and errors

Successful JSON responses use `success`, `statusCode`, `message` and `data`, with pagination metadata when appropriate. Failures contain an error code, safe details and the request ID. Inspect `src/core/responses/ApiResponse.js`, `src/core/errors/AppError.js` and the error middleware for the exact envelope.

Common statuses are `400` for invalid workflow input, `401` for authentication, `403` for denied access, `404` for absent/inaccessible scoped resources, `409` for stale revisions or lifecycle conflicts, `415` for unsupported file formats, `422` for request-schema validation and `429` for rate limits. Provider failures can produce `502`/`503`; do not treat them as successful uploads or deliveries.

Pagination is bounded by each feature's schema. Updates using `expectedRevision` reject stale state. HTTP source organization changes do not alter these contracts.

## Published course previews

`GET /courses/:courseId/preview` is restricted to approved trainees in the selected organisation. It returns the published curriculum version and date, lesson titles/summaries/required flags, per-lesson resource counts, unique course resource count, and required-assessment count. It reads the immutable published snapshot rather than unsaved draft changes. Existing enrolments also include their assigned curriculum version so clients can distinguish it from a newer published plan. Resource identifiers, file URLs, assessment identifiers and questions remain excluded; preview access does not create an enrolment or grant study access.

## Course feedback

Course feedback supports author edits through `PATCH /feedback/:feedbackId` with `{ rating, comment }`. Only the original trainee with an approved membership and completed enrollment may edit; tenant, author, course and moderation fields remain unchanged. Authors can view their own hidden reviews; edits do not restore their visibility. Organisation administrators retain the separate `/feedback/:feedbackId/status` moderation action.

## Professional profiles and documents

- `GET/PUT /users/me/professional-profile` retrieves or saves the global professional profile. PUT sends the complete profile fields and `expectedRevision`; revision zero creates the first profile.
- `/users/me/professional-profile/documents/upload/initiate` and `/upload/confirm` implement private direct uploads. Initiation accepts `type`, `title`, `originalName`, `mimeType` and `size`.
- Confirmation repeats metadata and sends `publicId` plus `resourceType` (`raw` or `image`). `intentId` is accepted and must match when supplied. Existing browser clients can identify the same unique persisted intent by `publicId`; ownership, kind, expiry, metadata and provider checks remain required.
- `GET /users/me/professional-profile/documents/:documentId` returns owner-authorized temporary access. The personal route does **not** have an `/access` suffix.
- Profile-image initiation/confirmation lives under `/users/me/professional-profile/profile-image/upload/`. Image confirmation omits `resourceType`; the service fixes it to `image`.
- Document deletion refuses files still referenced by active applications or memberships. Access URLs last five minutes and use private/no-store cache headers.

Trainer and trainee applications require an uploaded resume and qualification certificate. An identity document is an optional supported category; it is not a mandatory application requirement. Organization-creation documents are optional and visible to the applicant and authorized platform reviewer.

Member-detail routes under `/memberships/members/:userId` expose scoped progress/history/document views to the organization administrator. History sections cover courses, enrollments, lessons, assessments, certificates, assignments, evidence, questionnaires and activity. Pending applications share their submitted document references rather than future uploads.

Organization administrators review pending applicants at `GET /memberships/:id/review`; this route and its approve/reject actions require an approved administrator membership in the selected organization, and lookups are scoped to that organization. The response is a minimized projection of contact details, the applicant's professional profile, organization-scoped trainer competencies when applicable, application-linked documents, and membership review history. Private file metadata and documents not attached to that application are excluded. Organization member document routes require a non-ended pending, approved, or suspended membership, so rejected applicants cannot use those direct APIs to retrieve application files. `PATCH /memberships/:id/request-correction` records applicant-facing feedback in the immutable membership history without changing the pending state; the applicant sees the latest correction feedback in My Journey. Approval is limited to one active approved organization membership per user; approval and rejection continue to use the existing membership lifecycle routes.

## Learning, analytics and support

Curriculum drafts and immutable published snapshots live under course curriculum routes. Enrollments retain their pinned curriculum version. Attempt routes separate management snapshots from learner-safe questions; questionnaire responses are private to their owner and authorized course managers.

Learning analytics reports only courses the caller can access. Watched seconds are accumulated stored playback duration for records updated in the selected range, rather than time measured exclusively during that range. Trainers do not receive organization-wide support-case metrics. Platform operations analytics is at `/platform-admin/operations/analytics`.

Support cases have scoped conversations, internal notes, assignment, escalation and confidential handler administration. Attachments use raw PNG/JPEG/PDF request bodies and `X-File-Name`; the attachment service checks signatures, limits and parent-case access before returning bytes. Ordinary JSON routes retain their own parsers and validation.

## Calendar capabilities

The unified calendar feed includes manual events and read-only dates generated
from courses, assessments and enrollments. Each entry exposes `canManage` for the
current organisation membership. Generated dates and cancelled events return
`false`. Admins can manage organisation events; trainers can manage events only
for courses they own. Learners can list visible events but cannot create, update
or cancel them. Write routes enforce role and ownership checks independently of
this presentation flag. Editing source dates requires updating the related source.
Calendar and learning notification destinations use canonical `/workspace` routes.
