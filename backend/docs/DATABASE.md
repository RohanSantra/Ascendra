# Database contracts

MongoDB is accessed through Mongoose. Application workflows using transactions require a replica set. Models define the expected schema/index metadata; deployed data and indexes must be inspected separately before operational changes.

## Registered models

The inventory below is exported from router imports with `npm run docs:inventory`. Full schema field/index metadata is in [api-inventory.json](api-inventory.json). No database connection or stored records are read to generate it.

| Model | Collection | Declared indexes |
| --- | --- | --- |
| `Announcement` | `announcements` | `{"org":1,"status":1,"createdAt":-1}`; `{"org":1,"status":1,"audience":1,"publishedAt":-1}`; `{"org":1,"status":1,"expiresAt":1}` |
| `Assessment` | `assessments` | `{"org":1,"course":1,"assessmentKey":1,"version":1}` unique; `{"org":1,"course":1,"assessmentKey":1}` unique; `{"org":1,"course":1,"status":1}`; `{"status":1,"opensAt":1}`; `{"status":1,"closesAt":1}` |
| `AssessmentAttempt` | `assessmentattempts` | `{"org":1,"assessment":1,"trainee":1,"attemptNumber":1}` unique; `{"org":1,"assessment":1,"trainee":1,"status":1}`; `{"org":1,"status":1,"expiresAt":1}`; `{"org":1,"course":1,"trainee":1,"createdAt":-1}` |
| `AuditLog` | `auditlogs` | `{"scope":1}`; `{"organizationId":1}`; `{"action":1}`; `{"category":1}`; `{"occurredAt":1}`; `{"organizationId":1,"occurredAt":-1}`; `{"organizationId":1,"category":1,"occurredAt":-1}`; `{"organizationId":1,"action":1,"occurredAt":-1}`; `{"organizationId":1,"actorId":1,"occurredAt":-1}`; `{"organizationId":1,"resourceType":1,"resourceId":1}`; `{"scope":1,"occurredAt":-1}`; `{"actorId":1,"occurredAt":-1}`; `{"requestId":1}` |
| `CalendarEvent` | `calendarevents` | `{"org":1,"startsAt":1,"endsAt":1}`; `{"org":1,"course":1,"startsAt":1}`; `{"status":1,"reminderAt":1}` |
| `CaseAttachment` | `caseattachments` | `{"case":1,"createdAt":1}` |
| `CaseMessage` | `casemessages` | `{"case":1,"visibility":1,"createdAt":1}` |
| `Certificate` | `certificates` | `{"number":1}` unique; `{"verificationRef":1}` unique; `{"org":1,"course":1,"trainee":1}` unique; `{"org":1,"trainee":1,"issuedAt":-1}` |
| `Competency` | `competencies` | `{"org":1,"slug":1}` unique; `{"org":1,"status":1,"category":1,"name":1}` |
| `CompetencyEvidence` | `competencyevidences` | `{"org":1,"trainerProfile":1,"_id":1}`; `{"org":1,"verification.status":1,"createdAt":-1}`; `{"org":1,"competencies":1}`; `{"org":1,"skills":1}`; `{"org":1,"trainerProfile":1,"isDeleted":1,"supersededBy":1}` |
| `Course` | `courses` | `{"trainerAssignment":1}` unique; `{"org":1,"status":1,"startDate":1}`; `{"org":1,"trainer":1,"status":1}`; `{"status":1,"startDate":1}`; `{"status":1,"endDate":1}` |
| `CourseCurriculum` | `coursecurriculums` | `{"org":1,"course":1}` unique |
| `CourseMaterial` | `coursematerials` | `{"org":1}`; `{"course":1}`; `{"org":1,"course":1,"status":1,"displayOrder":1}`; `{"file.storageProvider":1,"file.assetId":1}` unique |
| `CourseMaterialUploadIntent` | `coursematerialuploadintents` | `{"org":1}`; `{"course":1}`; `{"uploadedBy":1}`; `{"publicId":1}` unique; `{"org":1,"course":1,"uploadedBy":1,"status":1}`; `{"expiresAt":1}` TTL |
| `CurriculumSnapshot` | `curriculumsnapshots` | `{"org":1,"course":1,"version":1}` unique |
| `Enrollment` | `enrollments` | `{"org":1,"course":1,"trainee":1}` unique; `{"org":1,"course":1,"status":1,"enrolledAt":-1}`; `{"org":1,"trainee":1,"status":1}`; `{"status":1,"deadlineAt":1}` |
| `EvidenceUploadIntent` | `evidenceuploadintents` | `{"publicId":1}` unique; `{"expiresAt":1}` TTL |
| `Feedback` | `feedbacks` | `{"org":1,"course":1,"trainee":1}` unique; `{"org":1,"status":1,"createdAt":-1}`; `{"org":1,"trainer":1,"status":1,"createdAt":-1}`; `{"org":1,"trainee":1,"createdAt":-1}` |
| `GovernanceGuard` | `governanceguards` | `{"key":1}` unique |
| `LearningProgress` | `learningprogresses` | `{"org":1,"course":1,"trainee":1,"material":1}` unique; `{"org":1,"course":1,"trainee":1,"status":1}`; `{"org":1,"enrollment":1,"status":1}`; `{"org":1,"course":1,"material":1,"status":1}` |
| `MatchRun` | `matchruns` | `{"org":1,"requirement":1,"createdAt":-1}`; `{"org":1,"createdAt":-1}` |
| `MatchingConfig` | `matchingconfigs` | `{"org":1,"version":1}` unique; `{"org":1}` unique |
| `MembershipHistory` | `membershiphistories` | `{"org":1,"user":1,"occurredAt":-1,"_id":-1}`; `{"membership":1,"occurredAt":1}` |
| `Notification` | `notifications` | `{"org":1,"recipient":1,"createdAt":-1}`; `{"org":1,"recipient":1,"status":1,"createdAt":-1}`; `{"org":1,"recipient":1,"type":1,"createdAt":-1}`; `{"org":1,"resource.type":1,"resource.id":1}`; `{"eventKey":1,"recipient":1}` unique |
| `NotificationDelivery` | `notificationdeliveries` | `{"eventKey":1,"recipient":1}` unique; `{"finished":1,"nextAttemptAt":1,"leaseUntil":1}` |
| `NotificationFanout` | `notificationfanouts` | `{"eventKey":1}` unique; `{"finished":1,"leaseUntil":1,"createdAt":1}` |
| `NotificationPreference` | `notificationpreferences` | `{"user":1}` unique |
| `Organization` | `organizations` | `{"slug":1}` unique; `{"status":1,"createdAt":1,"_id":1}` |
| `OrganizationApplicationDocument` | `organizationapplicationdocuments` | No explicit schema index |
| `OrganizationApplicationUploadIntent` | `organizationapplicationuploadintents` | `{"organization":1}`; `{"user":1}`; `{"publicId":1}` unique; `{"expiresAt":1}` TTL |
| `OrganizationInvitation` | `organizationinvitations` | `{"org":1,"email":1}` unique; `{"tokenHash":1}` unique; `{"org":1,"status":1,"createdAt":-1}` |
| `OrganizationMembership` | `organizationmemberships` | `{"org":1,"user":1}` unique; `{"user":1}` unique where `status="approved"` and `endedAt=null` (partial); `{"org":1,"role":1,"status":1}`; `{"user":1,"status":1}` |
| `PasswordResetToken` | `passwordresettokens` | `{"user":1}` unique; `{"tokenHash":1}` unique; `{"expiresAt":1}` TTL |
| `PlatformSettings` | `platformsettings` | `{"key":1}` unique |
| `ProfessionalDocument` | `professionaldocuments` | `{"user":1}`; `{"user":1,"type":1,"createdAt":-1}`; `{"user":1,"storageKey":1}` unique |
| `ProfessionalDocumentUploadIntent` | `professionaldocumentuploadintents` | `{"publicId":1}` unique; `{"expiresAt":1}` TTL |
| `ProfessionalProfile` | `professionalprofiles` | `{"user":1}` unique |
| `QuestionBankQuestion` | `questionbankquestions` | `{"org":1,"course":1,"status":1,"subject":1}` |
| `Questionnaire` | `questionnaires` | `{"org":1,"course":1,"status":1,"createdAt":-1}`; `{"org":1,"course":1,"assignedTrainees":1,"status":1}` |
| `QuestionnaireResponse` | `questionnaireresponses` | `{"org":1,"questionnaire":1,"trainee":1}` unique; `{"org":1,"course":1,"questionnaire":1,"status":1,"submittedAt":-1}` |
| `Session` | `sessions` | `{"refreshTokenHash":1}` unique; `{"expiresAt":1}` TTL; `{"user":1,"isActive":1,"expiresAt":1}` |
| `Skill` | `skills` | `{"org":1,"slug":1}` unique; `{"org":1,"status":1,"category":1,"name":1}`; `{"org":1,"competencies":1}` |
| `SupportCase` | `supportcases` | `{"reference":1}` unique; `{"scope":1,"org":1,"status":1,"updatedAt":-1}`; `{"reporter":1,"updatedAt":-1}` |
| `TrainerAssignment` | `trainerassignments` | `{"org":1,"requirement":1,"trainerProfile":1}` unique; `{"org":1,"status":1,"startDate":1}`; `{"org":1,"trainerProfile":1,"status":1}` |
| `TrainerProfile` | `trainerprofiles` | `{"org":1,"user":1}` unique; `{"org":1,"approval.status":1,"availability.status":1}`; `{"org":1,"competencySummary.competency":1}`; `{"org":1,"skills.skill":1}` |
| `TrainingRequirement` | `trainingrequirements` | `{"org":1,"status":1,"updatedAt":-1}`; `{"org":1,"createdBy":1,"createdAt":-1}` |
| `User` | `users` | `{"email":1}` unique |

## Ownership and references

Global identities/sessions are separate from organization memberships. Tenant-owned records carry their organization identity; services validate references against the selected tenant before use. A MongoDB reference alone does not authorize access. Membership applications retain submitted document references; later private uploads do not automatically become part of the application.

## Transactions and concurrency

Membership/account authorization changes use identity/governance guards. Course/evidence/curriculum/attempt workflows use revision or conditional-update predicates where required. Pass one session through coordinated writes and include audit/outbox records in that transaction. External Cloudinary/SMTP requests happen outside database atomicity; retries use persisted identities, leases and consumed-upload intent state.

Unique indexes enforce account/profile/configuration identities, idempotent event deliveries and other model-specific constraints. Duplicate-key races must become the relevant conflict response rather than silently creating a second result. TTL indexes clean expired intent/session records asynchronously; authorization must still check explicit expiry.

## Historical records

Audit and membership history are append-only. Published curriculum snapshots, copied assessment content and matching results preserve the historical decision/input version. Enrollment completion evaluates the pinned curriculum. Certificate revocation changes status while retaining issuance history. Avoid destructive cleanup that rewrites these references.

The `membership_one_active_approved_per_user` index now includes `endedAt: null` in its partial filter. MongoDB does not change an existing index's partial filter when an index with the same name is declared by the application. Before deployment, inspect the live index and, if it still filters only on `status: "approved"`, drop and recreate it with the model's current definition during a planned index change.

## Source reorganization

The November 22, 2026 reorganization changed file locations and separated declarations, with identical registered model fields, index definitions and collection names before/after. It requires no database migration. Fanout, deadline dispatch and evidence upload intents now have dedicated model files; notification preferences live with account notifications.

## Production maintenance

Review actual index existence, collection sizes, legacy identity overlap and data compatibility using the operational audit scripts before migrations. Back up and test restore procedures. Do not run fixture cleanup, demo seeding or `syncIndexes` against production as an incidental development check. See [OPERATIONS.md](OPERATIONS.md).
