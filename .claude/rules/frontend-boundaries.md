---
paths:
  - "src/frontend/**/*.{ts,tsx}"
  - "app/layout.tsx"
  - "app/page.tsx"
  - "app/docs/**/*.{ts,tsx}"
  - "app/**/page.tsx"
  - "app/**/layout.tsx"
  - "app/**/loading.tsx"
  - "app/**/error.tsx"
---

# Frontend boundaries

Read `docs/frontend/code-quality.md` and `docs/frontend/architecture.md` (§§3–4) when you need detail.

## FSD

- Import only downward: `_app` → `_pages` → `widgets` → `features` → `entities` → `shared`.
- No feature → feature. Entity ↔ entity: types only via `@x`.
- Import a slice only through its `index.ts` (`@/entities/dataset`). No `../../` across slices.
- Server-only public API: `index.server.ts` or `*.server.ts` — never mix into the client `index.ts`.
- Slice segments as needed: `api/` · `ui/` · `model/` · `lib/`.
- Named exports only. Default export only when Next requires it (`page`, `layout`, `error`, `loading`, config).
- `app/**/page.tsx` and `layout.tsx` stay thin re-exports from `_pages` / `_app`.
- No barrel for `shared/ui` — import `@/shared/ui/button`.

## Hybrid SSR / Client

- `_pages/**`, `*.server.ts`, `index.server.ts`, `'use server'`: may import `@/modules` / `@/core` and call DAL (`public.ts` / `service`).
- `"use client"` and `shared/api/client`: no `@/modules` / `@/core`; HTTP via OpenAPI client only.

## React / data / UI

- React Compiler is on — no default `useMemo` / `useCallback` / `memo`.
- Prefer Server Components; keep `"use client"` on interactive islands only.
- No `useEffect` for data fetching, derived state, or user-event reactions.
- Client OpenAPI usage only from `entities/*/api` or `features/*/api` via `shared/api/generated`.
- DTO-aligned forms: Zod from `generated` in `model/` — never import `modules/*/schemas.ts` into the client.
- Use `useWatch`, not `watch()`. UI from `@/shared/ui/*` only; Hebrew strings via `shared/copy`.
