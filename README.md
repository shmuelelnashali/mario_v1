# Mario

Next.js 16 app (UI + Route Handlers) for geo data work. Architecture and quality standards live under [`docs/`](./docs).

## Prerequisites

- Node ≥ 20.9
- pnpm `10.24.0` (via Corepack)

```bash
corepack enable
pnpm install
```

`pnpm install` also installs **lefthook** git hooks (commit / push / commit-msg).

## Layout

```text
app/                 # Next routes only (UI pages + /api handlers)
src/frontend/        # FSD UI (_app, _pages, widgets, features, entities, shared)
src/backend/         # server only (core, modules, openapi, sql, migrations)
docs/ tests/ e2e/ scripts/
```

Root stays for Next + tooling configs. Compose / DBs / Redis / S3 / Martin live in a **separate** infra repo — not in this tree.

For local DSNs: copy [`.env.example`](./.env.example) → `.env.local`, or generate that file from the infra repo’s `make app-env`. Server code reads env only via `src/backend/core/config.ts`.

## Day-to-day commands

| Command                     | Purpose                                                         |
| --------------------------- | --------------------------------------------------------------- |
| `pnpm dev`                  | Next dev server                                                 |
| `make check` / `pnpm check` | lint + typecheck + unit + ui tests (also runs on **pre-push**)  |
| `make lint`                 | Prettier + ESLint + Steiger + knip                              |
| `make typecheck`            | `tsc --noEmit`                                                  |
| `make openapi-gen`          | Zod/`schemas` + paths → `openapi.yaml`                          |
| `make gen-api`              | Regenerate `openapi.yaml` + `src/frontend/shared/api/generated` |
| `make api-drift`            | Fail if YAML or generated client is stale                       |
| `make e2e`                  | Playwright + axe                                                |
| `make ci`                   | Full local CI set                                               |

## Branches

- **`dev`** — integration (feature MRs land here)
- **`main`** — production (MR from `dev` only)

GitLab UI steps: [`docs/gitlab-setup.md`](./docs/gitlab-setup.md).

## Docs

| Document              | Path                                                                             |
| --------------------- | -------------------------------------------------------------------------------- |
| Shared code quality   | [docs/code-quality.md](./docs/code-quality.md)                                   |
| Enforcement plan      | [docs/code-quality-enforcement-plan.md](./docs/code-quality-enforcement-plan.md) |
| GitLab setup          | [docs/gitlab-setup.md](./docs/gitlab-setup.md)                                   |
| Frontend architecture | [docs/frontend/architecture.md](./docs/frontend/architecture.md)                 |
| Backend architecture  | [docs/backend/architecture.md](./docs/backend/architecture.md)                   |
