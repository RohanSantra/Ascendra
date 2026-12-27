# Security Overview

- **Four-role & platform/tenant separation**: Platform administrators (`platform_admin`) manage global governance and never inherit tenant membership permissions. Organization-scoped routes enforce approved, non-ended membership and active organization status on the server.
- **In-memory client tokens**: The frontend keeps JWT access tokens exclusively in Zustand memory (`useAuthStore`), never in `localStorage` or `sessionStorage`. Refresh tokens live in HTTP-only cookies.
- **Atomic OTP-verified signup**: Both email/password and first-time Google signup verify mailbox ownership via a single-use HMAC-digested code before creating the account and session. Passwords are not persisted prior to verification.
- **reCAPTCHA fail-closed in production**: Outside `development` and `test`, auth routes require `RECAPTCHA_SECRET_KEY` and `RECAPTCHA_ALLOWED_HOSTNAMES`.
- **Session revocation**: Ending a membership, changing/resetting a password, or signing out revokes server-side session access. Concurrent refresh requests are deduplicated client-side with `navigator.locks` when supported.
- **Private file access**: Profile photos, resumes, qualification documents, evidence attachments, support attachments, and course media are stored privately in Cloudinary and accessed only via backend-authorized, expiring URLs. The PDF and image readers use the existing authorized access flow; they do not make files public or persist document content. Confirming an upload requires a persisted upload intent and provider verification.
- **Audit & serialization boundaries**: Feature serializers (`*.serializer.js`) omit password hashes, token hashes, private storage keys, and confidential notes.

For complete security controls and operational caveats, see [backend/docs/SECURITY.md](../../backend/docs/SECURITY.md).
