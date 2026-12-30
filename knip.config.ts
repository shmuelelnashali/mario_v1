import type { KnipConfig } from "knip";

/**
 * Entries = real process roots only.
 * Do NOT list `src/backend/**` or `src/frontend/**` as entries — that hides
 * unused exports inside modules (knip treats entry exports as used).
 *
 * Module `public.ts` files are the intentional DAL / cross-module surface, so
 * they are entries even before RSC/Actions consumers exist.
 */
const config: KnipConfig = {
  entry: [
    "app/**/*.{ts,tsx}",
    "scripts/**/*.{js,mjs,ts}",
    "e2e/**/*.{ts,tsx}",
    "tests/**/*.{ts,tsx}",
    "src/**/*.{test,spec}.{ts,tsx}",
    "src/backend/modules/*/public.ts",
    "steiger.config.ts",
    "drizzle.manage.config.ts",
    "drizzle.work.config.ts",
    "next.config.ts",
    "vitest.config.ts",
    "playwright.config.ts",
    "proxy.ts",
    "size-limit.config.mjs",
    "eslint.config.mjs",
    "postcss.config.mjs",
    "src/backend/openapi/document.ts",
  ],
  project: ["**/*.{js,mjs,cjs,ts,tsx}"],
  ignore: [
    "src/frontend/shared/api/generated/**",
    "src/backend/migrations/**/meta/**",
  ],
  // shadcn primitives export compositional parts ahead of call-sites.
  // Unused *files* under shared/ui are still reported.
  ignoreIssues: {
    "src/frontend/shared/ui/**": ["exports", "types", "nsExports", "nsTypes"],
  },
  // Exported types are module contracts; unused *value* exports / files gate CI.
  exclude: ["types", "nsTypes", "enumMembers", "duplicates"],
  ignoreDependencies: [
    "drizzle-kit",
    "@tailwindcss/turbopack",
    "babel-plugin-react-compiler",
    "tailwindcss",
    "prettier-plugin-tailwindcss",
    "@feature-sliced/steiger-plugin",
    "@testing-library/dom",
    "@size-limit/file",
    "@cspell/dict-typescript",
    "@cspell/dict-he",
    "eslint-plugin-better-tailwindcss",
    // CSS-only imports from app/globals.css (not visible to knip)
    "shadcn",
    "tw-animate-css",
  ],
};

export default config;
