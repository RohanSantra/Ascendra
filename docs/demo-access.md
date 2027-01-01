# Global Demo Access

Ascendra's public demo explorer is available at `/demo`. It uses the existing JWT access token, HTTP-only refresh cookie, session store, platform settings singleton, audit log and organization authorization middleware.

## Defaults and administration

In the seeded development/demo environment, global demo access, organization administrator, trainer, trainee, platform administrator, and all public entry points default to **enabled**. The platform administrator demo is restricted to one dedicated, passwordless, permission-free account and never exposes operational platform administrators or credentials. Platform administrators with `manage_settings` can still change these controls in **Workspace → Platform settings → Demo access**. Organization administrators cannot view or update these controls.

The extended demo seed persists these defaults through the platform settings singleton. Existing settings are updated on rerun, so a previous disabled seed configuration is corrected automatically. Production deployments are not implicitly enabled: demo access remains subject to the environment and settings controls.

The master switch is checked on every demo-authenticated API request and refresh. Role switches are checked as well. Disabling a demo role or the full demo system blocks its demo sessions on their next request; normal user sessions are unaffected. Entry point switches control links on the landing page, sign-in, registration and workspace dashboard.

Platform administrator demos are separately disabled by default. The additive demo designation script creates one deterministic, fictional, passwordless account with no platform permissions. The public explorer never selects bootstrap or operational platform administrators. Its session can only read its own profile endpoint and the dedicated demo workspace; platform records, account management and support data are inaccessible.

## Account eligibility and safety

Only users explicitly marked with `demoAccess.enabled` appear in the explorer. Organization accounts must be active, have a live approved membership for the matching role, belong to an organization explicitly marked for the selected demo dataset, and have an approved trainer profile when the role is Trainer. The server checks these conditions again at login.

Demo organizations are rejected if any approved member is not explicitly designated for that same demo organization. Each demo session is bound to its server-side organization ID. A different `X-Organization-Id` is rejected. Demo requests are read-only: the auth middleware rejects state-changing methods before feature controllers run. Password and credential changes, settings changes, administrator management, confidential support and destructive operations are therefore unavailable in demo mode. The workspace labels these sessions as read-only and provides a switch-account action.

No password, password hash, token or internal demo metadata is returned by the public API. Access tokens remain in memory; refresh tokens use the existing HttpOnly cookie. Demo login is origin-checked, rate-limited and recorded in the audit log. Switching from one demo account to another revokes the former refresh session.

## API

All routes are under `/api/v1`:

| Method | Route | Access |
| --- | --- | --- |
| `GET` | `/demo/config` | Public; sanitized enabled flags, entry points and demo organization filter values |
| `GET` | `/demo/accounts?search=&role=&organizationId=&page=1&limit=12` | Public; paged, sanitized eligible demo accounts |
| `GET` | `/demo/recommended` | Public; highest-scoring account for each enabled role |
| `POST` | `/demo/login` with `{ "accountId": "..." }` | Public; validates eligibility and issues the normal session cookie and access token |
| `GET` / `PUT` | `/settings/platform` | Existing platform administrator settings routes; update still requires `manage_settings` |

Recommended accounts are scored from persisted demo data. Organization administrator scores use active courses, approved memberships and enrollments; trainer scores use active courses and assignments; trainee scores use enrollments, learning progress, assessment attempts and certificates. Counts have role-specific caps, and ties use a stable account-ID order. The platform administrator demo has a fixed role-specific score. The recommendation response explains the chosen perspective.

## Seed setup

First run the normal additive demo seed stages so organizations, users, memberships and useful learning records exist. The full seed runner includes the designation stage automatically. To run only that stage:

```powershell
cd backend
node scripts/seed-demo-access.js --dataset ascendra-demo-v1
node scripts/seed-demo-access.js --dataset ascendra-demo-v1 --apply --confirm-db ascendra_dev
```

The first command is a dry run. Applying requires `NODE_ENV=development` and an exact database-name confirmation. The script only marks deterministic demo seed organizations and users already associated with their seeded memberships, plus creates the separate passwordless platform demo identity if it does not already exist. It does not create or update a password, reset data, or delete records. Repeat runs are idempotent.

After seeding, the master switch and organization-admin, trainer, trainee, platform-admin, landing, login, registration and workspace entry points are enabled for the development/demo dataset. Platform-administrator demo access is available only through the dedicated restricted account.

## Validation

Backend tests cover public sanitization, search and pagination, normal session issuance and refresh, role disable enforcement, tenant scope rejection, read-only mutations, normal-auth regression and recommendation scoring. Frontend validation uses the existing lint, test and production build commands.
