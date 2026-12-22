# Development setup

1. Install Node.js `>=22.22.0` and npm `>=10.0.0`.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `VITE_API_BASE_URL` to the confirmed backend URL.
5. Run `npm run dev`.

Vite exposes only variables prefixed with `VITE_` to browser code. Never put
database credentials, JWT secrets, private API keys or other server secrets in
frontend environment files.

## Code conventions

- Components: PascalCase.
- Hooks: `use` prefix and camelCase.
- Variables/functions: camelCase.
- Fixed constants: UPPER_SNAKE_CASE.
- Feature directories: camelCase.
- Tests: `*.test.js` or `*.test.jsx`.
- Prefer named exports for shared modules.
- Keep components focused and avoid premature abstractions.
