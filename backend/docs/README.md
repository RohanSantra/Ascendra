# Backend documentation

Start with [local setup](SETUP.md) and the [architecture](ARCHITECTURE.md). These documents describe the current source; earlier phase reports remain historical evidence outside the backend documentation directory.

| Document | Maintained information |
| --- | --- |
| [SETUP.md](SETUP.md) | Runtime, environment, installation, commands and bootstrap. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Feature folders, layer boundaries, request flow and compatibility. |
| [MODULES.md](MODULES.md) | Current feature catalog and source ownership. |
| [DEVELOPMENT.md](DEVELOPMENT.md) | File/comment conventions, validation envelopes and review workflow. |
| [API.md](API.md) | Authentication, tenant headers, responses and key workflow contracts. |
| [openapi.yaml](openapi.yaml) | Current registered HTTP operation inventory; not full schema coverage. |
| [api-inventory.json](api-inventory.json) | Generated routes, source references and registered model metadata. |
| [DATABASE.md](DATABASE.md) | Models, indexes, transactions, immutable history and migrations. |
| [SECURITY.md](SECURITY.md) | Identity separation, authorization, private files and audit boundaries. |
| [TESTING.md](TESTING.md) | Test commands, isolation, coverage and real-API browser journeys. |
| [OPERATIONS.md](OPERATIONS.md) | Deployment, workers, providers, recovery and operational limits. |
| [Architecture decisions](adr/README.md) | Decisions with context and consequences. |

Update the relevant document with the implementation. Avoid duplicate module READMEs and copied setup/checklist pages; feature-specific API details belong in validation/controller source and the API reference. Cross-stack guides live in the [root documentation index](../../docs/README.md).
