# Changelog

All notable changes to this project should be documented here.

This file follows the general structure of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Dates and historical details are included only where established by the repository.

## [Unreleased]

### Backend organization - 2026-11-22

- Grouped secondary file families by feature while retaining assessment and organization-dashboard module ownership.
- Standardized module JSDoc and added lint enforcement and pinned formatting tools.
- Separated schemas, inline handlers, request envelopes, upload middleware and profile serialization into their appropriate file types.
- Corrected the professional-profile request envelope, compatible owner-bound upload confirmation and accumulated watched-seconds analytics.
- Consolidated backend documentation and reconciled OpenAPI against 227 registered operations.
- Validation: 876 backend tests and four real-API browser journeys passed. Application-source coverage: 94.02% lines, 83.38% branches, 90.80% functions.
- All 227 operations and 47 registered models retained their API/field/index/collection identities. No migration is required. See the [verification report](../docs/backend-organization/README.md).

### Fixed
- Registered the authenticated, organisation-admin-only dashboard overview route using the organisation context established by membership middleware.
- Removed duplicate activity and assessment-performance report declarations while retaining all eleven unique report endpoints.
- Aligned unread notification counts with listing expiry rules for expired, future, null and missing expiry values.

### Added
- Expanded technical documentation covering product context, getting started, architecture, core systems, business modules, database, API, security, testing, development, operations, reference material and architecture decision records.
- OpenAPI 3.1 route inventory based on the registered Express routes.
- Added route-level dashboard authorization and response regression coverage.

### Notes
- The MIT text in `LICENSE` and the ISC package metadata remain inconsistent; confirm the intended license before changing either.
- Documentation records the checked-in implementation and calls out known limitations rather than silently changing application code.

## [1.0.0]

- Initial Ascendra backend implementation.
