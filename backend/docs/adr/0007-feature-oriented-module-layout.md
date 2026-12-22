# ADR 0007: Feature-oriented module layout and explicit file roles

- Status: Accepted
- Date: 2026-11-22

## Context

Modules with several capabilities had long flat file lists, and some routes/controllers/services contained declarations belonging to other layers. Existing assessment and organization-dashboard feature groups provided the preferred layout.

## Decision

Keep complete file families together by business capability. Simple modules retain cohesive root files. Organization-admin dashboards use report-module folders rather than technical controller/service/repository directory trees. Extract persistence declarations into models, request schemas into validation, HTTP adapters into controllers and pre-upload guards/parsers into middleware.

Module files use JSDoc file/module/purpose headers and public-declaration comments. Backend ESLint checks the boundaries; pinned Prettier maintains formatting. Maintain a small documentation set plus ADRs and a generated API/model inventory.

## Consequences

Feature discovery and ownership improve without changing public API paths or database identities. Relative imports and tests must move with the source. Focused services may still use models directly; empty forwarding layers are unnecessary. Historical artifacts remain historical rather than being rewritten as current acceptance evidence.

## Validation

Runtime comparison retained 227 operations and identical metadata for 47 registered models. Full test and coverage evidence is linked from [TESTING.md](../TESTING.md).

## References

- [Architecture](../ARCHITECTURE.md)
- [Development conventions](../DEVELOPMENT.md)
