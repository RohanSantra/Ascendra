# Account entry, onboarding and organisation memberships

## Public entry and authentication

Every primary landing-page action opens `/get-started`. The page explains two paths: an individual joining as a learner or trainer, and a representative creating an organisation. Both use one personal account. Each card offers account creation and an existing-account sign-in link. The public `path` query selects the presentation; it never assigns a role or authorises access.

The shared `AuthExperience` shell covers registration, sign-in, forgotten passwords and password reset. Registration first calls the existing registration API, then the normal login API. If registration succeeds but login fails, the user reaches sign-in with an account-created message and their email prefilled. Registration is never automatically repeated. Passwords and tokens are not persisted in onboarding drafts.

`getAuthContext` carries the selected path between authentication pages. Explicit protected or invitation destinations take priority over the general starting path. `getSafeAuthDestination` permits only known internal destinations and preserves their query and hash. A successful session clears the previous account's query cache and organisation selection. Session refresh continues to use the backend's HTTP-only cookie.

## Account workspace and applications

`/workspace` resolves the backend memberships before choosing a destination:

- A newly registered account entering from a selected path reaches `/workspace/apply?path=individual` or `path=organization`.
- A returning account without active organisation access sees `AccountDashboardPage`, including its applications, profile/document links, account settings and support.
- Pending applications stay on the personal dashboard and the dedicated `/workspace/journey` page.
- Approved learners in active organisations enter `/workspace/learning-console`; approved administrators and trainers enter the existing role dashboard. Platform administrators retain their platform workspace.
- An approved membership in an unavailable organisation keeps the personal workspace available without granting organisation access.

`ApplyPage` uses the existing discovery/membership request component for individuals and the full organisation application form for representatives. Required professional documents remain a backend-enforced prerequisite for learner/trainer requests. The submit control opens an explanatory popup when documents are missing. Every application-to-profile link carries a safe return destination; the selected role and organisation are restored from the account-scoped local draft.

Organisation supporting documents are optional. The existing signed direct-upload queue is preserved. Application creation happens first; queued files are then uploaded and confirmed with two workers. Dashboard navigation waits for all selected files to finish. If an upload fails, the submitted application remains visible with retry controls. A confirmation retry reuses the already uploaded asset. Users can also attach documents to their own pending organisation application from My journey.

## Navigation and membership policy

The backend permits multiple pending requests but only one approved organisation membership at a time. The frontend mirrors this policy: Apply is visible before approval, including an explicit choice to start another pending application; it is hidden once any non-ended membership is approved. A direct Apply URL then explains the rule and links to the dashboard and My journey. Historical records remain accessible.

The sidebar, account menu, breadcrumbs and role-specific shortcuts use Apply and My journey instead of separate discovery, membership and organisation-application navigation hubs. Older URLs redirect to these destinations while preserving query/hash context. Organisation-scoped management pages remain available only to their authorised roles.

## Independent review states

`GET /memberships/me` returns every membership for the account, including pending, rejected, suspended and ended records. The frontend never reduces the collection to one global approval status.

- `useMyMemberships` owns the complete collection; its cache includes the account ID.
- `resolveMembershipStatus` resolves one membership. Organisation lifecycle, membership and trainer eligibility remain independent.
- `useMyTrainerProfiles` queries only non-ended, approved trainer memberships in active organisations, using organisation/account-specific keys.
- `useMembershipOverview` combines these results. A trainer lookup failure does not erase the membership; refreshing includes both membership and trainer queries.
- `MyJourneyPage` presents read-only timelines, actual decision reasons and the next permitted action. Explicit organisation filters only match the account's returned memberships. Unknown IDs do not fall back to another organisation.
- Trainer eligibility does not revoke an otherwise approved trainer's base workspace access. Trainer verification and capabilities remain governed separately by backend checks.
- `useOnboardingProgress` persists only a path, step and allow-listed unfinished draft. Discarding a local draft never withdraws a submitted application or changes backend status.

Organisation selection accepts only a backend-returned, non-ended approved membership in an active organisation. The provider and switcher reconcile revoked or unavailable selections. Organisation-scoped routes remount when context changes; account forms stay account-scoped. Frontend visibility improves navigation; backend authorisation remains authoritative.

## Verification

Vitest covers automatic sign-in/fallback, safe destinations, independent journey policy, navigation access and existing membership/authentication behaviour. Playwright covers mobile/desktop entry, uploads and return navigation, submission, review/approval routing, missing documents, password recovery, legacy links and denied access. Browser tests intercept account, upload-provider and email-related requests; they do not validate live credentials or alter a live database.
