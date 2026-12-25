# Module catalog

Features own their application logic; shared infrastructure remains outside `src/modules/`. Controllers, services, validation and persistence files stay together within each capability.

| Module | Responsibility | Feature folders | JS files |
| --- | --- | --- | --- |
| [announcements](../src/modules/announcements/) | Organization drafts, publication, audiences and archival. | Cohesive module root | 6 |
| [assessments](../src/modules/assessments/) | Assessment authoring, learner attempts, reusable question banks and private questionnaires. | `assessment/`, `assessmentAttempt/`, `questionBank/`, `questionnaire/`, `shared/` | 24 |
| [auditLogs](../src/modules/auditLogs/) | Append-only events, scoped browsing, safe serialization and actor/resource detail. | Cohesive module root | 8 |
| [auth](../src/modules/auth/) | Global identities, sessions, password recovery and platform/tenant authorization. | Cohesive module root | 11 |
| [calendar](../src/modules/calendar/) | Manual events, derived learning deadlines and reminder discovery. | `reminders/` | 8 |
| [certifications](../src/modules/certifications/) | Completion eligibility, issuance, public verification and revocation. | Cohesive module root | 5 |
| [competencies](../src/modules/competencies/) | Organization competency catalog. | Cohesive module root | 5 |
| [competencyEvidence](../src/modules/competencyEvidence/) | Evidence submissions, private attachments, verification and deterministic scoring. | `attachments/`, `domain/`, `submissions/`, `verification/` | 21 |
| [courseMaterials](../src/modules/courseMaterials/) | Private material metadata, signed upload/confirmation and access. | `uploads/` | 9 |
| [courses](../src/modules/courses/) | Course lifecycle, curriculum drafts/snapshots, completion and enrollment policies. | `completion/`, `curriculum/`, `enrollmentPolicy/` | 18 |
| [dashboards](../src/modules/dashboards/) | Organization reports, tenant learning analytics and platform operations. | `learningAnalytics/`, `organizationAdmin/`, `platformAdmin/` | 58 |
| [enrollments](../src/modules/enrollments/) | Course enrollment lifecycle, deadline extensions and learner home/journey. | `deadlines/`, `learningHome/` | 16 |
| [feedback](../src/modules/feedback/) | Eligible learner feedback and course/trainer ratings. | Cohesive module root | 6 |
| [health](../src/modules/health/) | Liveness and database/shutdown readiness. | Cohesive module root | 2 |
| [learningProgress](../src/modules/learningProgress/) | Material state, verified playback ranges and completion progress. | Cohesive module root | 7 |
| [matching](../src/modules/matching/) | Eligibility, explainable ranking, persisted execution and history. | `history/` | 8 |
| [matchingConfig](../src/modules/matchingConfig/) | Organization matching weights and eligibility configuration. | Cohesive module root | 5 |
| [matchRun](../src/modules/matchRun/) | Persisted matching-run model shared with matching workflows. | Cohesive module root | 1 |
| [notifications](../src/modules/notifications/) | In-app inboxes, account preferences, delivery outbox, audience fanout and operations. | `account/`, `delivery/`, `events/`, `fanout/`, `operations/` | 23 |
| [organizationInvitations](../src/modules/organizationInvitations/) | Invitation creation, acceptance and lifecycle. | Cohesive module root | 5 |
| [organizationMemberships](../src/modules/organizationMemberships/) | Applications, approval/suspension/ending, member detail and immutable history. | `administration/`, `history/`, `members/` | 9 |
| [organizations](../src/modules/organizations/) | Organization applications with required immutable branding, review history, rejected-application resubmission, and optional private supporting documents. | `applicationDocuments/` | 8 |
| [sessions](../src/modules/sessions/) | Persisted refresh-token session model. | Cohesive module root | 1 |
| [settings](../src/modules/settings/) | Platform and organization settings with explicit authorization. | Cohesive module root | 5 |
| [skills](../src/modules/skills/) | Organization skill catalog. | Cohesive module root | 5 |
| [support](../src/modules/support/) | Scoped cases, conversations, private attachments, escalation and confidential administration. | `administration/`, `attachments/`, `conversations/`, `shared/` | 15 |
| [trainerAssignments](../src/modules/trainerAssignments/) | Assignment decisions, lifecycle and trainer capacity. | Cohesive module root | 6 |
| [trainerProfiles](../src/modules/trainerProfiles/) | Trainer profiles, organization eligibility and approval. | `approval/` | 9 |
| [trainingRequirements](../src/modules/trainingRequirements/) | Training demand, required competencies/skills and matching inputs. | Cohesive module root | 5 |
| [users](../src/modules/users/) | Professional profiles/documents, private profile images and platform account administration. | `administration/`, `professionalDocuments/`, `professionalProfile/` | 20 |

## Significant feature families

- Assessments: `assessment/`, `assessmentAttempt/`, `questionBank/`, `questionnaire/`, `shared/`.
- Organization dashboard: `announcements/`, `coursePerformance/`, `evidence/`, `feedback/`, `learning/`, `matching/`, `membership/`, `overview/`, `performance/`, `reporting/`, `requirements/`, `trainerPerformance/`.
- Notifications: `account/`, `delivery/`, `events/`, `fanout/`, `operations/`; organization inbox stays at the module root.
- Users: `administration/`, `professionalDocuments/`, `professionalProfile/`.
- Memberships: `administration/` guards, `history/` and `members/` detail; core membership lifecycle stays at the root.
- Support: `administration/`, `attachments/`, `conversations/`, `shared/`; the root owns core case creation/query/lifecycle and its public service facade.
- Courses: `completion/`, `curriculum/`, `enrollmentPolicy/`; core authoring stays at the root.
- Enrollments: `deadlines/` and `learningHome/`; core enrollment lifecycle stays at the root.

## Choosing a location

A module with one capability does not need a subfolder per file. Group complete secondary families when several concerns share a module. Model-only modules such as sessions and match runs retain their bounded persistence ownership; do not create empty controllers or services. Shared subfolders contain genuinely reused domain components, rather than becoming a miscellaneous dumping ground.

[ARCHITECTURE.md](ARCHITECTURE.md) defines file responsibilities. [DEVELOPMENT.md](DEVELOPMENT.md) defines comments, validation envelopes and contribution checks.
