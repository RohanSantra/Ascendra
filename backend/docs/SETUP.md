# Local setup

## Requirements

- Node.js `>=22.22.0` and npm.
- A MongoDB replica set for normal application workflows. A single-node replica set is sufficient locally; transactions do not work on a standalone server.
- SMTP for email delivery and Cloudinary for private uploads when exercising those integrations.

From the backend directory:

```powershell
npm ci
Copy-Item .env.example .env
```

Configure `.env` before starting. Do not overwrite an existing local environment file. Set independent, high-entropy access and refresh secrets; do not commit credentials.

## Configuration

| Variable | Purpose / default |
| --- | --- |
| `CLIENT_URL` | Required frontend origin; must match browser requests. |
| `MONGODB_URI` | Required database URI; use a replica set. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Required independent signing secrets. |
| `NODE_ENV` | `development`; production enables production cookie/error behavior. |
| `APP_NAME`, `API_VERSION`, `PORT` | `ASCENDRA`, `v1`, `5000`. |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | `15m`, `7d`. |
| `JWT_REFRESH_COOKIE_NAME`, `JWT_REFRESH_COOKIE_MAX_AGE` | `refreshToken`, `604800000` milliseconds. |
| `BCRYPT_SALT_ROUNDS` | `12`. |
| `AUTH_OTP_SECRET` | Independent high-entropy HMAC key for signup and password-change code digests; defaults to the access-token secret when omitted. Set a separate production value. |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID; must match `VITE_GOOGLE_CLIENT_ID` in the frontend. |
| `RECAPTCHA_SECRET_KEY` | Server-only reCAPTCHA v2 secret. Production auth routes fail closed when it is missing. |
| `RECAPTCHA_ALLOWED_HOSTNAMES` | Comma-separated exact siteverify hostnames; required in production and checked against Google's response. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | SMTP connection; example uses port `587` with STARTTLS. |
| `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Provider credentials and sender identity. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Private file storage credentials. |
| `INITIAL_ADMIN_FIRST_NAME`, `INITIAL_ADMIN_LAST_NAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | Initial platform-administrator bootstrap values. |

The example environment file and `src/config/env.js` are authoritative for accepted settings. `INITIAL_ORG_NAME` and `INITIAL_ORG_SLUG` are legacy settings; bootstrap does not create an organization.

Public signup with either email/password or Google requires a short-lived, single-use email code. The server stores a keyed code digest, limits attempts and resends, and creates the account and session atomically after verification. Email/password signup does not persist the password before verification. First-time Google sign-in verifies the ID token with Google's library, consumes a browser-bound nonce, and requires email-code verification before creating the account. A matching email does not link existing accounts. Returning Google users do not repeat the signup code; it verifies mailbox ownership, not MFA. Normal password and returning Google sign-ins do not require another email code.

For deployment, create a Google OAuth **web** client with the frontend origin in its authorized JavaScript origins, and create a reCAPTCHA **v2 checkbox** key for the same hostname. Set the Google client ID in both backend/frontend variables, the public site key only in the frontend, and the secret plus exact hostnames only on the backend. `NODE_ENV` other than `development` or `test` fails closed if the reCAPTCHA secret/hostname allowlist is missing. Never copy the secret key into a `VITE_*` variable or source control.

If the frontend host sets a Content Security Policy or Cross-Origin-Opener-Policy, follow the [Google Identity Services header guidance](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [reCAPTCHA CSP guidance](https://developers.google.com/recaptcha/docs/faq#im-using-content-security-policy-csp-on-my-website-how-can-i-configure-it-to-work-with-recaptcha) so provider scripts, frames, and popups can load.

Serve the frontend and API over HTTPS on the same site (for example, `app.example.com` and `api.example.com`) so the HTTP-only SameSite cookies work. Use matching hostnames in local development too; do not mix `localhost` and `127.0.0.1` between the frontend and API. Configure SMTP and confirm actual delivery of signup and password emails in staging. Ensure the database has the user, nonce and verification challenge unique/TTL indexes before serving traffic. The application-level IP limiter is per server instance; use shared rate limits at the gateway when deploying multiple instances.

Google-only users can add a password from **Account security → Change password** while signed in. Ascendra emails a one-time setup link to the saved address. Public password recovery does not add a password to a Google-only account. An authenticated password change also requires a one-time email code and the current password; code guesses are limited to five per issued code. Adding, changing, or resetting a password revokes Ascendra device sessions but does not change the user’s Google password or remove Google sign-in.

## Commands

```text
npm run dev             Start with Nodemon
npm start               Start the API and background workers
npm run bootstrap       Initialize only the first platform administrator
npm run lint            Check source and layer/documentation conventions
npm run format          Format source and operational scripts
npm run format:check    Verify formatting
npm test                Run all unit and integration tests
npm run test:coverage   Run tests with application-source coverage
npm run docs:inventory  Export routes and model metadata without connecting to MongoDB
```

The default API is `http://localhost:5000/api/v1`. The supplied frontend usually runs on port `5173`; set `CLIENT_URL` to the origin actually used. [API.md](API.md) explains authentication and tenant headers.

## First administrator and demo data

Bootstrap requires a password of at least 15 characters and no more than 72 UTF-8 bytes (bcrypt's safe input limit), then creates one global platform identity with initial governance permissions in a transaction. It creates no tenant or membership. Repeated bootstrap preserves an existing valid administrator's credentials and permissions. Existing mixed identities or conflicting initial-administrator accounts require review; they are not silently reconciled.

Use a separate identity to submit an organization application and obtain tenant-administrator access. Review `scripts/README-seed-demo-data.md` before running `npm run seed:demo`; seeding writes to the configured database and is not part of automated verification.

## Troubleshooting

- Missing required environment values fail during configuration loading.
- Transaction errors commonly indicate a standalone MongoDB instance or missing replica-set configuration.
- A `401` can indicate an expired/revoked session, not just a malformed JWT. Refresh through the auth endpoint or sign in again.
- A `403` on tenant operations requires the correct approved membership/role and selected organization header. Platform identity is separate from tenant identity.
- Upload initiation requires configured storage. Confirmation checks the persisted upload authorization and provider resource; a browser upload alone does not register a file.
- Email/provider failures are separate from database readiness. See [OPERATIONS.md](OPERATIONS.md).
