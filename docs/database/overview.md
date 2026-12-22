# Database Overview

Ascendra uses **MongoDB with Mongoose 9**. Multi-document workflows (membership decisions, signup verification, initial platform bootstrap, audit + notification outbox writes) require a **MongoDB replica set** so transactions succeed. A single-node replica set is sufficient for local development.

## Core domain relationships

- **Identity & Tenancy**: `User` (global identity with optional `platformRole`), `Session` (refresh token lifecycle), `Organization`, `OrganizationMembership` (unique current row per user/org), `MembershipHistory` (immutable append-only lifecycle snapshots), `OrganizationInvitation`, `OrganizationApplicationDocument`.
- **Competencies & Trainer Matching**: `Competency`, `Skill`, `TrainerProfile`, `CompetencyEvidence` (+ `EvidenceUploadIntent`), `TrainingRequirement`, `MatchingConfig`, `MatchRun` (immutable recorded scores & criteria snapshots), `TrainerAssignment`.
- **Courses & Learning**: `Course`, `CourseCurriculum`, `CurriculumSnapshot` (published immutable versions), `CourseMaterial` (+ upload intents), `Enrollment`, `LearningProgress` (server-authoritative revisions), `Certificate` (issued/revoked records).
- **Assessments & Feedback**: `Assessment`, `QuestionBankQuestion`, `AssessmentAttempt`, `Feedback`.
- **Operations & Governance**: `Announcement`, `CalendarEvent`, `DeadlineDispatch`, `Notification`, `NotificationPreference`, `NotificationFanout`, `NotificationDelivery` (transactional outbox), `SupportCase` (+ messages/attachments), `AuditLog`, `GovernanceGuard`, `PlatformSettings`.

## Integrity principles

- Membership transitions, audit events, and notification outbox records commit atomically inside MongoDB transactions.
- History collections (`AuditLog`, `MembershipHistory`, `MatchRun`, `CurriculumSnapshot`) are preserved append-only rather than overwritten.
- Unique and TTL indexes must exist before serving traffic (for example, on users, nonces, and verification challenges).

For full model, index, transaction, and migration details, see [backend/docs/DATABASE.md](../../backend/docs/DATABASE.md).
