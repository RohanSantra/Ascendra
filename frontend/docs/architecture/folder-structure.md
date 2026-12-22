# Folder structure

Business domains live under `src/features/<featureName>/`. A feature may contain
`api/`, `components/`, `hooks/`, `pages/`, `schemas/`, `utils/` and `constants/`.
Create only folders and files that have a real responsibility; do not populate
every feature with empty boilerplate.

Shared primitives belong in `src/components/ui/`. Cross-feature composition
belongs in `src/components/shared/`. Infrastructure belongs in `src/lib/`.

The frontend mirrors backend business domains conceptually, not by sharing
server implementation code.
