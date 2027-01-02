# Global Demo Access

Ascendra's public demo explorer is available at `/demo`. It uses the existing JWT access token, HTTP-only refresh cookie, session store, platform settings singleton, audit log and organization authorization middleware. Organization-role accounts use normal application permissions inside their seeded organization; platform-demo access remains a permission-free preview.

## Defaults and administration

Without explicit platform settings, all demo roles and entry points default to **disabled**. The development/demo seed enables the master switch, all four role switches, and public entry points. The platform preview still has no platform permissions, and it appears only after the dedicated deterministic account is explicitly reconciled to the configured `INITIAL_ADMIN_PASSWORD` (or `DEMO_SEED_PASSWORD` when no initial administrator password is configured). Platform administrators with `manage_settings` can change these controls in **Workspace → Platform settings → Demo access**. Organization administrators cannot view or update these controls.

The extended demo seed persists these defaults through the platform settings singleton. Existing settings are updated on rerun, so a previous disabled seed configuration is corrected automatically. Production deployments are not implicitly enabled: demo access remains subject to the environment and settings controls.

The master switch is checked on every demo-authenticated API request and refresh. Role switches are checked as well. Disabling a demo role or the full demo system blocks its demo sessions on their next request; normal user sessions are unaffected. Entry point switches control links on the landing page, sign-in, registration and workspace dashboard.

Platform administrator demos are separately disabled by default. The additive demo designation script creates one deterministic, fictional, passwordless account with no platform permissions. The public explorer never selects bootstrap or operational platform administrators. Its session can only read its own profile endpoint and the dedicated demo workspace; platform records, account management and support data are inaccessible.

## Account eligibility and safety

Explorer eligibility is restricted to identities derived from the deterministic seed IDs and slugs for the selected dataset. Organization-role candidates must be active, explicitly designated for their matching role and organization, have an approved live membership, and have an approved trainer profile when applicable; their stored password hashes must verify against `DEMO_SEED_PASSWORD`. The platform preview must match its separate deterministic ID, fixed email, empty platform permissions, and demo designation; its password hash must verify against `INITIAL_ADMIN_PASSWORD` when configured (otherwise `DEMO_SEED_PASSWORD`). This environment check only qualifies the restricted preview—the visitor still uses one-click demo login, and the operational/bootstrap administrator is never selected, even when it uses the same password.

Demo organizations are rejected if any member is not a deterministic identity belonging to that seeded dataset and designated for the same organization. Each demo session retains its `isDemoSession` classification for auditing and is bound to its server-side organization ID. A different `X-Organization-Id` or organization reference is rejected. Organization administrators, trainers, and trainees then use their ordinary role, ownership, membership, assignment, and business-workflow checks; the demo flag does not grant additional permissions. Platform-preview requests remain limited to safe reads and cannot administer real organizations, users, settings, or support cases.

No password, password hash, token, environment value, or internal seed metadata is returned by the public API. Access tokens remain in memory; refresh tokens use the existing HttpOnly cookie and session restoration. Demo login is origin-checked, rate-limited, and recorded in the audit log. Switching from one demo account to another atomically replaces the former demo session. The browser clears prior identity-specific query data and organization selection before showing the new workspace.

## Cache behavior

Public configuration is cached for 60 seconds, the password-verified deterministic catalogue and filtered account pages for 120 seconds, and recommendations and eligible organization choices for five minutes. The bounded in-process cache clones stored values and never stores hashes, credentials, or tokens. Settings changes, membership/invitation changes, trainer eligibility decisions, password changes, seed designation, and explicit password reconciliation invalidate the local cache.

The initial cache is process-local. With multiple backend instances, an invalidation reaches only the process performing the change; other instances may serve stale public explorer data until the relevant TTL expires. This can affect visibility/recommendations only: login always reloads the selected account and rechecks the current password, role, membership, trainer approval, organization status, and isolation before issuing a session. A shared cache/pub-sub invalidation layer is needed if shorter cross-instance consistency is required.

## API

All routes are under `/api/v1`:

| Method        | Route                                                          | Access                                                                                   |
| ------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `GET`         | `/demo/config`                                                 | Public; sanitized enabled flags, entry points and demo organization filter values        |
| `GET`         | `/demo/accounts?search=&role=&organizationId=&page=1&limit=12` | Public; paged, sanitized eligible demo accounts                                          |
| `GET`         | `/demo/recommended`                                            | Public; highest-scoring account for each enabled role                                    |
| `POST`        | `/demo/login` with `{ "accountId": "..." }`                    | Public; validates eligibility and issues the normal session cookie and access token      |
| `GET` / `PUT` | `/settings/platform`                                           | Existing platform administrator settings routes; update still requires `manage_settings` |

Recommended accounts are scored from persisted demo data. Organization administrator scores use active courses, approved memberships and enrollments; trainer scores use active courses and assignments; trainee scores use enrollments, learning progress, assessment attempts and certificates. Counts have role-specific caps, and ties use a stable account-ID order. The platform administrator demo has a fixed role-specific score. The recommendation response explains the chosen perspective.

## Seed setup

First run the normal additive demo seed stages so organizations, users, memberships and useful learning records exist. Then explicitly run the separate designation stage:

```powershell
cd backend
node scripts/seed-demo-access.js --dataset ascendra-demo-v1
node scripts/seed-demo-access.js --dataset ascendra-demo-v1 --apply --confirm-db ascendra_dev
```

The first command is a dry run. Applying requires `NODE_ENV=development` and an exact database-name confirmation. The script only marks deterministic demo seed organizations and users already associated with their seeded memberships, plus creates/designates the separate permission-free platform preview identity if it does not already exist. It does not change passwords, reset data, or delete records. Repeat runs are idempotent.

Reconcile only the platform preview without changing organization accounts by using `--platform-only`. Preview first, then apply only when the output is correct:

```powershell
cd backend
node scripts/reset-demo-account-passwords.js --platform-only --dataset ascendra-demo-v1
node scripts/reset-demo-account-passwords.js --platform-only --apply --confirm-db ascendra_dev --dataset ascendra-demo-v1
```

The guarded password command is dry-run by default and requires development mode plus exact database confirmation on apply. It revokes sessions and reset tokens only for the selected deterministic account, and never changes the operational/bootstrap administrator or ordinary registered users. Full dataset reconciliation still uses `DEMO_SEED_PASSWORD` for organization accounts and `INITIAL_ADMIN_PASSWORD` for the separate platform preview when configured (otherwise `DEMO_SEED_PASSWORD`).

The preview remains a separate deterministic identity with no platform permissions; it never logs in as or modifies the operational/bootstrap administrator. After running the password script, restart the API or wait up to two minutes for its in-process account catalogue cache to expire, then reload the explorer.

After seeding, the master switch, role switches, and landing, login, registration and workspace entry points are enabled for the development/demo dataset. Platform-preview visibility is additionally gated by the safe seeded identity and password eligibility checks and never grants platform permissions.

## Validation

Backend tests cover deterministic identity/password eligibility, public sanitization, search and pagination, session issuance and refresh, account switching, role disable enforcement, tenant scope rejection, writable organization workflows, platform boundaries, cache behavior, and normal-auth regression. Frontend tests cover loading, recommendations, account selection, session transitions, and query-cache isolation.
