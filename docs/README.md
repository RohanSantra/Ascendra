# Ascendra Documentation

Canonical documentation index for **Ascendra** — a multi-organization competency-based training portal with explainable trainer matching and structured learning delivery.

This directory provides cross-stack entry points. Detailed module, API, database, and testing documentation lives alongside each package in [`backend/docs/`](../backend/docs/README.md) and [`frontend/docs/`](../frontend/docs/architecture/overview.md) to avoid duplication.

## Cross-stack guides

| Guide                                                 | Contents                                                                                              |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [Architecture Overview](architecture/overview.md)     | System boundaries, four-role separation, frontend/backend communication, and core business workflows. |
| [API Overview](api/overview.md)                       | REST API conventions, authentication/tenant headers, and links to OpenAPI & inventory files.          |
| [Database Overview](database/overview.md)             | Core MongoDB entity relationships, transaction boundaries, and immutable history rules.               |
| [Security Overview](security/overview.md)             | Identity separation, session/token lifecycle, private file access, and audit guarantees.              |
| [Status & Known Gaps](development/status-and-gaps.md) | Current implementation status, scope decisions, pre-existing issues, and licensing note.              |
| [Deployment Checklist](deployment/checklist.md)       | Runtime requirements, external providers, replica-set transactions, and production gates.             |
| [Global Demo Access](demo-access.md)                  | Public demo explorer, platform settings, session safety, APIs and seed setup.                         |
| [Reporting and Exports](reporting.md)                 | Organization and platform report scope, calculations, authorization, and export behavior.             |

## Package documentation

- **Backend (`backend/docs/`)**: [Index](../backend/docs/README.md) · [Setup](../backend/docs/SETUP.md) · [Architecture](../backend/docs/ARCHITECTURE.md) · [Modules](../backend/docs/MODULES.md) · [Development Conventions](../backend/docs/DEVELOPMENT.md) · [API Reference](../backend/docs/API.md) · [OpenAPI Operations](../backend/docs/openapi.yaml) · [Database](../backend/docs/DATABASE.md) · [Security](../backend/docs/SECURITY.md) · [Testing](../backend/docs/TESTING.md) · [Operations](../backend/docs/OPERATIONS.md) · [ADRs](../backend/docs/adr/README.md)
- **Frontend (`frontend/docs/`)**: [Architecture Overview](../frontend/docs/architecture/overview.md) · [Folder Structure](../frontend/docs/architecture/folder-structure.md) · [Onboarding & Memberships](../frontend/docs/architecture/onboarding-and-memberships.md) · [API Integration Contract](../frontend/docs/api/integration-contract.md) · [Development Setup](../frontend/docs/development/setup.md) · [Testing Strategy](../frontend/docs/testing/strategy.md) · [Decisions](../frontend/docs/decisions/0001-feature-based-architecture.md)

## Historical evidence

Previous phase reports (`phase-1` through `phase-6`), intermediate audit dumps, local database backups, and validation logs have been moved outside the repository to keep the working tree focused on current source and maintained documentation.
