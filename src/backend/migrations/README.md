# Database migrations (Drizzle only)

Schema source of truth is TypeScript under `src/backend/core/db/schema/{manage,work}/`.
SQL under `manage/` and `work/` is **generated** by `drizzle-kit` and applied by `pnpm migrate`.

| Directory | Database                        | Config                     |
| --------- | ------------------------------- | -------------------------- |
| `manage/` | Management Postgres (metadata)  | `drizzle.manage.config.ts` |
| `work/`   | Work Postgres (staging/PostGIS) | `drizzle.work.config.ts`   |

There is **no** parallel hand-written migration runner and **no** alternate schema journal.

## Environments

- **Fresh DB:** `pnpm migrate` then optional `pnpm seed-admin`.
- **Local DB that still has the old numbered SQL / `schema_migrations` era:** drop/recreate the database volumes (or drop public+drizzle schemas) and run `pnpm migrate` again. Do not keep a second journal or baseline path in the codebase.
- Shared/staging/prod cutover from the pre-Drizzle runner is an ops wipe-or-rebuild of those stores onto Drizzle migrations — not a checked-in legacy tree.

## Rules

- Change tables in the Drizzle schema, then `pnpm db:generate:manage` / `db:generate:work`.
- Review generated SQL before commit; run `pnpm db:check:manage` / `db:check:work`.
- Extensions and one-off DDL: `drizzle-kit generate --custom` (same out folders).
- Apply only via CLI — never automatically on `next dev`.
- Heavy cube/processing SQL stays under `src/backend/sql/` (SQL-first), not in Drizzle schema.
- App + seed scripts use Drizzle clients (`getManageDb` / `createManageScriptClient`) — never ad-hoc `client.query` for structured tables.
- sqlfluff styles `src/backend/sql/**` only; drizzle-kit migration SQL is safety-checked (no `${…}`, safe `DROP`) but not reformatted by sqlfluff.

## Commands

```bash
pnpm db:generate:manage
pnpm db:generate:work
pnpm db:check:manage
pnpm db:check:work
pnpm migrate              # manage + work
pnpm migrate:manage
pnpm migrate:work
pnpm seed-admin
```

Requires `MANAGE_DATABASE_URL` / `WORK_DATABASE_URL` (from `.env.local`).

Drizzle records applied versions in schema `drizzle` / table `__drizzle_migrations`.
