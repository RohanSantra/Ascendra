# ADR 0002: Separate server state from client state

- Status: Accepted
- Decision: TanStack Query owns remote data and cache; Zustand owns small
  client-side state such as in-memory session data and selected organisation.
- Context: Duplicating server data in a global store creates stale copies and
  invalidation complexity.
- Consequences: Components read API data through query hooks. Zustand is not a
  second API cache.
