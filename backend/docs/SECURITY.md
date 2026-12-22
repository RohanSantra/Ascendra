# Security boundaries

## Identity and tenant isolation

Authentication checks persisted sessions and current user state. Password changes and access-affecting administration revoke sessions. Refresh rotation uses an atomic compare-and-set. Passwords and token hashes are excluded from safe API projections and audit metadata.

An organization request must select the tenant and hold an approved membership with the required role. Services validate resource ownership and cross-module references against that tenant. Platform roles are independent from organization roles; platform administrator identities cannot enter tenant workflows through legacy mixed memberships. Identity-authorization revisions serialize membership and account changes that depend on those boundaries.

Administrator management requires explicit permissions and protects self-access and governance availability. Membership administration protects the final active tenant administrator. Published curriculum/assessment snapshots, membership history and audit records preserve historical evidence rather than rewriting it during later changes.

## Request controls

Zod validation rejects unexpected fields where strict schemas are declared, bounds pagination and text, and validates IDs/revisions. It does not replace service authorization. Controllers consume `req.validated`; clients cannot choose trusted actor fields through a request body.

Helmet, CORS, conservative JSON limits, per-feature/global rate limits, request IDs and timeouts are configured in `src/app.js` and middleware. The rate-limit store is process-local; scaling across instances requires shared infrastructure. Review trusted-proxy settings against the actual deployment before relying on client-IP limits.

Refresh cookies are HTTP-only, secure in production, host-only and scoped to the versioned auth path. Current SameSite behavior expects frontend and API deployments on the same site. Cross-site deployments require an explicit cookie/origin design change, rather than broadening CORS.

## Private files

Upload initiation creates an expiring authorization bound to the owner, target, expected metadata and a server-generated asset identifier. Confirmation checks that persisted intent and the provider's authenticated resource identity, folder, size and type. TTL cleanup is asynchronous; services explicitly check expiry.

Evidence uploads additionally inspect actual downloaded bytes and checksums. Support attachments verify magic bytes and enforce a 5 MB/three-attachment limit transactionally. Professional-document confirmation verifies provider metadata and the stored intent; raw file extensions are checked against the server-issued public ID when format metadata is absent. This is not a malware-scanning service. Cloudinary's [raw-file identifier contract](https://cloudinary.com/documentation/upload_parameters) explains why raw IDs include an extension.

File access checks the owner or permitted organization/platform reviewer before issuing a short-lived URL. Storage keys, secrets and arbitrary public asset URLs are not accepted as trusted document ownership. Parent-case authorization precedes support attachment retrieval, and the lookup includes the parent case ID.

## Confidentiality and audit

Confidential support content requires the appropriate explicit permission/handler grant. Routing-only users do not automatically receive message bodies or attachments. Trainers receive only their owned course analytics, not organization-wide case data.

Audit events use sanitized allow-listed metadata, actor/resource context and append-only protections. Retention, backup, archival and downstream monitoring are deployment responsibilities. Record failed authorization and operational issues through existing logging without exposing tokens, credentials or document bytes.

## Verification and reporting

Authorization, tenant isolation, stale revision, concurrent mutation, private response and upload tests are part of the backend suite. See [TESTING.md](TESTING.md). Test providers use controlled metadata/bytes and do not prove live SMTP or Cloudinary credentials. Report sensitive vulnerabilities privately to the project maintainers; no dedicated public security contact is configured here.
