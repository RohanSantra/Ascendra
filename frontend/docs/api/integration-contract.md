# Backend integration contract

## Known integration conventions

- API prefix: `/api/v1` (verify against the current backend configuration).
- Access token: bearer token in the `Authorization` header.
- Refresh token: HTTP-only cookie.
- Refresh endpoint: `/auth/refresh` (verify exact route and method).
- Organisation context: `X-Organization-Id` only where organisation middleware
  requires it.

## Must be verified before implementation

1. Actual backend host and port.
2. Exact login, logout, refresh and current-user routes and HTTP methods.
3. Request and response schemas, including response envelope.
4. Cookie name, path, SameSite, Secure and CORS settings.
5. Exact role identifiers and permission representation.
6. Which routes require `X-Organization-Id`.
7. Pagination, sorting, filtering and error response contracts.

Do not infer endpoint names from feature folder names. Add API contract examples
here as they are confirmed from backend code or API documentation.

## Token handling

Keep access tokens in memory. Let the browser manage the HTTP-only refresh
cookie. Do not put refresh tokens, passwords or server secrets in localStorage,
sessionStorage or Vite environment variables.
