# Frontend implementation coverage - 26 November 2026

The frontend integrates the current modular API. It is no longer a placeholder scaffold. Existing theme tokens, Inter/JetBrains Mono and public/auth/workspace/learning layouts are retained.

| Area                    | Implemented screens and connections                                                                                                                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity/account        | Registration, login/recovery, sessions/password, profile photo, professional background, required resume and qualification files, private PDF.js reader and responsive image reader                                                                             |
| Organization membership | Discovery, application and optional documents, review, invitations, directory/search, direct member details, learning/teaching/evidence/assessment/certificate/audit history, ending with reason/confirmation, ended-member reapplication and immutable periods |
| Trainer administration  | Tenant professional details, linked competency evidence and private attachments, separate verification and eligibility decisions, explainable matching/history/configuration, own assignments and admin lifecycle controls                                      |
| Course studio           | Course/enrollment policy, materials, dedicated curriculum hub and per-course builder, published snapshots, assessments/bank, trainer questionnaires and response reports                                                                                        |
| Learning                | Shared dashboard appearance, discovery/preview/enrollment, protected study/navigation/resume, observed playback, progress/completion, assessments, questionnaires, downloadable Unicode certificate PDF and verification                                        |
| Governance              | Organization/platform audit details, actor/course/member links, tenant/platform settings, global users and explicit operations permissions                                                                                                                      |
| Communication           | Notifications/preferences/header counts, delivery/fanout monitoring and scoped retry, automatic deadline calendars and reminders, ordinary/confidential support queues and escalation                                                                           |

Backend authorization is never inferred from route visibility. Identifiers remain available in appropriate technical panels; primary member displays use names. Private document access is revoked on membership ending; prior grants retain their bounded expiry.

The document reader uses the existing backend-authorized, expiring file access. PDFs load through a locally bundled PDF.js worker; images preview in the app, while unsupported formats offer the permitted original-open/download actions.

PDF reading is continuous by default in a dedicated internal viewport. The reader keeps its header and toolbar visible while the PDF scrolls, synchronizes the current page with navigation and thumbnails, supports page-by-page mode, search, outline navigation, fit controls, zoom, fullscreen and password prompts. Arrow/Page/Home/End keys navigate only in page-by-page mode; continuous mode leaves native scrolling keys available to the PDF viewport. Ctrl/Cmd+F opens search, Escape closes it, and +/-/0 control zoom outside text fields.

Navigation search finds nested sections. ResponsivePanel/PanelDisclosure provide desktop dialogs and mobile drawers. Certificate font/PDF code loads on demand. Hook Form onboarding uses useWatch/subscribe; the former compiler warning is addressed without disabling lint rules.

Account entry now uses a single Get started choice, responsive shared authentication pages, automatic sign-in after registration, an account dashboard while awaiting review, and a dedicated read-only My journey page. Apply remains available before approval and is removed after an approved membership; existing document upload, invitation and trainer-review rules are preserved. See [account entry architecture](architecture/onboarding-and-memberships.md).

See [current validation](../../docs/VALIDATION.md) for fresh counts and scope. Browser fixtures do not prove real provider acceptance. Custom certificate templates, membership transfer/arbitrary role reassignment, proctoring, marketplace/payment, federation and other explicitly optional features remain outside the delivered scope. Production readiness is separate from local application completion.
