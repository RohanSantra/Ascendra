# ADR 0001: Feature-based frontend architecture

- Status: Accepted
- Decision: Organise business capabilities under `src/features/`, with shared
  application composition under `src/app/` and reusable infrastructure under
  `src/lib/`.
- Context: Ascendra has distinct organisation, trainer, trainee and platform
  administration workflows. Feature boundaries reduce cross-domain coupling.
- Consequences: Features own their API adapters and UI composition. Shared
  components remain business-agnostic. Avoid empty boilerplate folders.
