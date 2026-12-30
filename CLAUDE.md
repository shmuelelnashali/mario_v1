@AGENTS.md

# Mario

One Next.js 16 app: UI in `src/frontend`, server in `src/backend`, thin routes in `app/`.
Aliases: `@/*` → frontend; `@/core` / `@/modules` → backend.

Canonical standards (read when relevant; do not invent parallel docs):

- Shared: `docs/code-quality.md`
- Frontend: `docs/frontend/code-quality.md`, `docs/frontend/architecture.md` (§§3–4 for structure only)
- Backend: `docs/backend/code-quality.md`, `docs/backend/architecture.md` (§§19–22 for structure only)

## Commands

- Install: `pnpm install`
- Lint: `make lint` (Prettier + ESLint + Steiger + knip + …)
- Types: `make typecheck`
- Unit: `make test-unit` · UI tests: `make test-ui`
- API: `make openapi-gen` · `make gen-api` · `make api-drift` · `make openapi-lint`
- Pre-push local pack: `make check`
- Full CI pack: `make ci`

## Hard constraints — do not weaken

- Do not lower coverage thresholds, skip required gates, or silence lint/TS for a whole file.
- Tool exemptions only on a single line, with rule code + reason.
- Do not hand-edit `src/backend/openapi/openapi.yaml` or `src/frontend/shared/api/generated/**`.
- Do not invent feature architecture (Workspace, Cubes, Pipelines, Publish, Workflows, …) unless the user asked for that feature.

## Conventions Claude cannot infer reliably

- English in code identifiers, logs, commits, and branches. Hebrew UI copy only via `shared/copy` (+ Problem Details `title`/`detail`). Code comments (`//`, `/** */`) may be in Hebrew or English — explain _why_ (invariants, trade-offs, external constraints), never _what_ the code already shows.
- Important backend folders (`modules/<name>/`, `core/<area>/`) SHOULD have a short Hebrew `README.md` (role, place in chain, non-obvious decisions/constraints; not CI-enforced).
- Keep business terms consistent: `Catalog` (Hebrew «מאגר»), `CatalogTable`, `Dataset`, `Cube`, `Commit`, `Run`. `catalog` is the business entity; `repository` is only the DB access layer. No `CatalogSubTable` entity.
- JSON API fields stay `snake_case` matching OpenAPI.
- Backend module tests live only in `modules/<name>/tests/`, mirroring the source path.
- Backend logs only via `logger` from `@/core` — no `console.log` in `src/backend` / `app/api`.
- JSON Route Handlers: `routeHandler` + `jsonResponse` in `modules/*/router.ts`; `app/api` imports modules only (not `@/core`).
- SSR / `'use server'` / `*.server.ts` may call `@/modules` DAL directly — never internal HTTP to `/api`.
- `"use client"` and `shared/api/client` must **not** import `@/modules` or `@/core`.
- Under Cache Components: never export `dynamic` / `revalidate` / `fetchCache` / `runtime` on routes.
- Always `await` Async Request APIs (`params`, `searchParams`, `cookies()`, `headers()`, `draftMode()`).
- Backend modules: each file ≤ **350** lines (skip blanks/comments). If more than one service file is needed, create `service/` (with `index.ts`) — do **not** dump multiple `*-service.ts` at the module root. Same for `repository/`.
- DB access is **Drizzle-only** via `@/core/db` (+ UoW). Schema in `core/db/schema/{manage,work}`; migrate with drizzle-kit only. Cubes remain SQL-first under `sql/`. `pg` is the driver under Drizzle in `core/db` — never a parallel query API. No legacy migration trees or raw `client.query` for structured tables.
