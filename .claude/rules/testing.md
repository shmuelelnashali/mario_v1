---
paths:
  - "**/*.{test,spec}.{ts,tsx}"
  - "e2e/**/*.{ts,tsx}"
  - "tests/**/*.{ts,tsx}"
  - "vitest*.{ts,mjs}"
  - "playwright.config.ts"
---

# Testing

Read `docs/code-quality.md` (§6) plus the frontend/backend testing sections when you need detail.

## Shared

- A fixed bug ships with a test that fails without the fix.
- Name = scenario + expected outcome. Arrange / Act / Assert; one Act per test.
- No dependence on run order or real external network; control time when needed.
- Flaky: fix immediately or `skip` until fixed.
- Coverage is a floor: **80% branches** on core areas. Do not lower thresholds in an MR without a documented team decision.

## Frontend

- Prefer `getByRole` / `getByLabelText` and `userEvent`; `data-testid` only without a semantic alternative.
- MSW from OpenAPI types — do not mock Query hooks as the network stand-in.
- Async Server Components: Playwright, not Vitest.

## Backend

- Unit: pure logic under `service/`, `core` helpers, services with fakes.
- Module unit tests live only in `modules/<name>/tests/`, mirroring the source path (`service/x.ts` → `tests/service/x.test.ts`). Never next to the source file. Real-DB or cross-module tests go in `tests/integration`. `core` tests stay next to the code.
- Integration: real manage + work Postgres for critical SQL — do not mock that SQL away.
- Contract changes update `schemas` / `openapi/paths`, then `pnpm gen-api` (writes `openapi.yaml` + generated) in the same change.
