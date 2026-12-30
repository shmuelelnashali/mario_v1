---
paths:
  - "src/backend/modules/**/schemas.ts"
  - "src/backend/modules/**/schemas/**"
  - "src/backend/modules/**/router.ts"
  - "src/backend/modules/**/router/**"
  - "src/backend/openapi/**"
  - "src/frontend/shared/api/**"
  - "app/api/**/*.{ts,tsx}"
  - "openapi-ts.config.ts"
  - "spectral.yaml"
---

# HTTP / OpenAPI contract

Read `docs/code-quality.md` (§5) and `docs/backend/code-quality.md` (§§4–6) when you need detail.

## Ownership

```text
modules/*/schemas + openapi/paths  →  pnpm openapi:gen  →  openapi.yaml
                                                          →  pnpm gen-api
                                                          └─► shared/api/generated/
```

- Zod in `schemas` (+ path registries under `src/backend/openapi/`) is the source of truth.
- `schemas` has **no** `server-only` (OpenAPI CLI imports it). Runtime `router` / `service` / `public` import `./schemas` directly.
- `openapi.yaml` is generated — **never hand-edit it**.
- OpenAPI is the HTTP contract between Client and Route Handlers.
- Update schemas/paths and run `pnpm gen-api` in the **same** change; `pnpm api-drift` must stay green.
- Never hand-edit `shared/api/generated/**`.
- Do not invent a parallel DTO for a shape that already exists in the contract.
- Do not add a second wrapper file for the same Zod.

## Response path

- JSON handlers: `routeHandler` in `modules/*/router`; success via `jsonResponse`; throw `DomainError` / Zod for errors.
- Unexpected failures → 500 Problem Details with `trace_id`; never leak stacks to clients.
- `app/api` stays thin and imports modules only.

## Protocol

- Errors: Problem Details (RFC 9457) with at least `type`, `title`, `status`; unexpected errors also include `trace_id`.
- Creating a Run or Commit requires `Idempotency-Key` (once per user action).
- Versioned updates require `If-Match`; failure → `412`.
- Large lists: keyset pagination (`next_cursor` / equivalent) — no offset on mutating collections.
- Exchange logical ids only — never raw SQL table/column names.

## Documentation

- Every documented Route Handler has a full OpenAPI operation (`operationId`, `summary`, `description`, `tags`, params, body when present, success + relevant error responses) registered under `src/backend/openapi/paths`.
- Scalar displays the same generated spec; it does not own the contract.
