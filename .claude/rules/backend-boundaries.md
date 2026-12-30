---
paths:
  - "src/backend/**/*.{ts,tsx}"
  - "app/api/**/*.{ts,tsx}"
---

# Backend boundaries

Read `docs/backend/code-quality.md`, `docs/backend/architecture.md` (§§19–22), and `docs/backend/module-shape-plan.md` when you need detail.

## Layers

```text
app/api · RSC / *.server.ts · thin Actions  →  modules  →  core
```

- `core` never imports `modules`.
- Module ↔ module only through `public.ts`.
- Route Handlers / SSR bridge / thin Actions enter modules; then `modules → core`.
- `app/api/**` imports `@/modules` only — **never** `@/core` directly.
- SSR / Actions call DAL (`public.ts`) — no internal HTTP to `/api`.

## Module root (only these names)

```text
public.ts · router.ts|router/ · schemas.ts|schemas/ · service.ts|service/ · repository.ts|repository/ · errors.ts · README.md · tests/
```

- `router` — thin HTTP wiring: `routeHandler` + `parseJsonBody` / `parseWithSchema` + `jsonResponse`; throw `DomainError` — no business logic.
- `service` — use cases, authz every time, UoW boundary; pure logic (no IO) lives here too — not a root `domain.ts`.
- `repository` — DB access only; commit via service UoW.
- `schemas` — Zod DTOs + API enums; OpenAPI codegen source (**no** `server-only`); import only `zod` and sibling `schemas/` files.
- `public.ts` — DAL for RSC/Actions + other modules; minimal contract-shaped DTOs; wrap reads in `React.cache`.
- `errors.ts` — optional; `DomainError` subclasses only when the module has real ones.
- `README.md` — optional (recommended); short Hebrew overview (`## תפקיד`, `## מקום בשרשרת`, optional `## החלטות ואילוצים`) for `modules/<name>/` and `core/<area>/`. Convention only — not CI-enforced.
- **No new root filenames.** Split only under `service/` / `repository/` / `schemas/` / `router/`. Enforced by `pnpm check-module-shape` (part of `make lint`).
- `tests/` — Module unit tests live only in `modules/<name>/tests/`, mirroring the source path (`service/x.ts` → `tests/service/x.test.ts`). Never next to the source file. Real-DB or cross-module tests go in `tests/integration`. `core` tests stay next to the code.

## Hard server rules

- `import "server-only"` in `core` / `modules` (or only import from modules that already do), except `schemas` (codegen surface).
- No `process.env` in modules — use `core/config`.
- Logs only via `logger` from `@/core` — no `console.log` / `info` / `debug` in backend or `app/api`.
- DB only via `core/db` + UoW; bind params only; dynamic identifiers only via `core/physical`.
- Oracle / S3 / Schema Sync / Redis only through `core` wrappers (`getRedisClient` / `assertRateLimit`).
- Never export `dynamic` / `revalidate` / `fetchCache` / `runtime` on Route Handlers.
- Always `await` `params` (and other Async Request APIs when used).
- Mutations needing SSE / Idempotency / If-Match / an OpenAPI client op stay on Route Handlers — not a parallel Server Action.
