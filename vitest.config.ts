import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@/core": path.resolve(__dirname, "./src/backend/core"),
      "@/modules": path.resolve(__dirname, "./src/backend/modules"),
      "@": path.resolve(__dirname, "./src/frontend"),
      "server-only": path.resolve(__dirname, "./tests/mocks/server-only.ts"),
    },
  },
  test: {
    globals: false,
    // The default (cores - 1) starves the jsdom ui tests under coverage on a
    // dev laptop: environment setup took ~690s and different ui tests hit the
    // 5s timeout on each run. Two workers ran all 357 tests with coverage in
    // ~105s.
    maxWorkers: 2,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: [
        "src/frontend/shared/lib/**/*.{ts,tsx}",
        "src/frontend/features/**/*.{ts,tsx}",
        "src/frontend/entities/**/*.{ts,tsx}",
        // Pure module logic — explicit paths (no **/domain.ts magic).
        "src/backend/modules/system/service.ts",
        "src/backend/modules/catalog/service/conditions.ts",
        "src/backend/modules/datasets/service/geometry.ts",
        "src/backend/modules/standards/service/field-status.ts",
        "src/backend/modules/identity/service/policy.ts",
        "src/backend/modules/rules/service/link-checks.ts",
        "src/backend/modules/rules/service/runs/resolve-source.ts",
        "src/backend/modules/rules/service/runs/fill-allowed.ts",
        "src/backend/modules/rules/service/runs/fill-apply.ts",
        "src/backend/modules/rules/service/condition-row.ts",
        // The row validation engine (pure); revalidate.ts does the IO.
        "src/backend/modules/rules/service/work-validation/evaluate.ts",
        "src/backend/modules/rules/service/work-validation/value-checks.ts",
        "src/backend/modules/rules/service/work-validation/system-checks.ts",
        "src/backend/modules/rules/service/work-validation/unassigned.ts",
        "src/backend/modules/rules/service/work-validation/route-check.ts",
        // Auth throttle helpers (fully unit-tested). Broader identity service/
        // router coverage is enforced by dedicated unit tests; expanding the
        // include set further requires more fixtures before the 80% gate.
        "src/backend/modules/identity/service/rate-limit-key.ts",
        "src/backend/core/ids.ts",
        "src/backend/core/text.ts",
        "src/backend/core/create-system-id.ts",
        "src/backend/core/errors.ts",
        "src/backend/core/db/guards.ts",
        "src/backend/core/db/uow.ts",
        "src/backend/core/security/**/*.ts",
        "src/backend/core/observability/**/*.ts",
        "src/backend/core/http/**/*.ts",
        "src/backend/core/query/**/*.ts",
        "src/backend/core/redis/**/*.ts",
      ],
      exclude: [
        "**/*.{test,spec}.{ts,tsx}",
        "**/index.ts",
        "src/backend/core/db/manage.ts",
        "src/backend/core/db/work.ts",
        "src/backend/core/redis/client.ts",
        "src/backend/core/observability/logger.ts",
        // Type-only modules (no runtime statements for v8 to cover).
        "src/frontend/entities/run/model/run-progress.ts",
      ],
      thresholds: {
        branches: 80,
        functions: 80,
        lines: 80,
        statements: 80,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: [
            "tests/unit/**/*.{test,spec}.ts",
            "src/backend/core/**/*.{test,spec}.ts",
            "src/backend/modules/**/*.{test,spec}.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "ui",
          environment: "jsdom",
          setupFiles: ["./tests/setup-ui.ts"],
          // Coverage + parallel file runs starve jsdom; default 5s flakes under load.
          testTimeout: 15_000,
          include: [
            "src/frontend/{features,entities,shared,_pages,widgets}/**/*.{test,spec}.{ts,tsx}",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          // Real databases under a loaded CI runner: 5s per test times out
          // (a run there takes ~15x the local time); a stuck test still fails.
          testTimeout: 15_000,
          include: ["tests/integration/**/*.{test,spec}.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "oracle",
          environment: "node",
          testTimeout: 30_000,
          include: ["tests/oracle/**/*.{test,spec}.ts"],
        },
      },
    ],
  },
});
