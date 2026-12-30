import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier";
import pluginQuery from "@tanstack/eslint-plugin-query";
import boundaries from "eslint-plugin-boundaries";
import eslintPluginBetterTailwindcss from "eslint-plugin-better-tailwindcss";
import importX from "eslint-plugin-import-x";
import unicorn from "eslint-plugin-unicorn";
import tseslint from "typescript-eslint";

const fsdElements = [
  { type: "app", pattern: "app/*" },
  { type: "_app", pattern: "src/frontend/_app/*" },
  { type: "_pages", pattern: "src/frontend/_pages/*" },
  { type: "widgets", pattern: "src/frontend/widgets/*" },
  { type: "features", pattern: "src/frontend/features/*" },
  { type: "entities", pattern: "src/frontend/entities/*" },
  { type: "shared", pattern: "src/frontend/shared/*" },
  { type: "modules", pattern: "src/backend/modules/*" },
  { type: "core", pattern: "src/backend/core/*" },
];

const hebrewOutsideCopyMessage =
  "User-facing Hebrew belongs in shared/copy (or Problem Details). Do not scatter Hebrew strings in code.";

const sharedRestrictedSyntax = [
  {
    selector:
      "ExportNamedDeclaration > VariableDeclarator[id.name=/^(dynamic|revalidate|fetchCache|runtime|experimental_ppr)$/]",
    message:
      "Cache Components forbid segment config exports (dynamic/revalidate/fetchCache/runtime).",
  },
  {
    selector: "TSAsExpression[expression.type='TSAsExpression']",
    message: "Double assertions (as unknown as T) are forbidden.",
  },
  {
    selector: "Literal[value=/[\\u0590-\\u05FF]/]",
    message: hebrewOutsideCopyMessage,
  },
  {
    selector: "TemplateElement[value.raw=/[\\u0590-\\u05FF]/]",
    message: hebrewOutsideCopyMessage,
  },
];

const banModulesAndCore = {
  patterns: [
    {
      group: ["@/modules", "@/modules/*", "@/core", "@/core/*"],
      message:
        "Client / shared code must not import modules or core. Use OpenAPI client or server-only bridges (_pages, *.server.ts, 'use server').",
    },
  ],
};

// `_pages` is the server bridge: it reads data through module DALs
// (`@/modules/*/public`), never through `@/core` directly.
const banCoreFromPages = {
  patterns: [
    {
      group: ["@/core", "@/core/*"],
      message:
        "Pages reach the backend through a module DAL (@/modules/<module>/public), not @/core directly.",
    },
  ],
};

const banGeneratedOutsideApiSlices = {
  patterns: [
    {
      group: ["@/shared/api/generated", "@/shared/api/generated/*"],
      message:
        "Import OpenAPI generated code only from entities/*/api or features/*/api (or shared/api/client for client setup).",
    },
  ],
};

const reactMemoBan = {
  name: "react",
  importNames: ["useMemo", "useCallback", "memo"],
  message:
    "React Compiler is enabled — avoid manual useMemo/useCallback/memo unless a measured exception is documented.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...tseslint.configs.recommendedTypeChecked,
  ...pluginQuery.configs["flat/recommended"],
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    plugins: {
      boundaries,
      unicorn,
      "import-x": importX,
      "better-tailwindcss": eslintPluginBetterTailwindcss,
    },
    settings: {
      "boundaries/elements": fsdElements,
      "boundaries/include": ["src/**/*", "app/**/*"],
      "better-tailwindcss": {
        entryPoint: "app/globals.css",
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        {
          assertionStyle: "as",
          objectLiteralTypeAssertions: "allow",
        },
      ],
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/naming-convention": [
        "error",
        {
          selector: "variable",
          types: ["boolean"],
          format: ["PascalCase", "camelCase"],
          prefix: ["is", "has", "can", "should"],
        },
        {
          selector: "typeLike",
          format: ["PascalCase"],
        },
      ],
      complexity: ["error", 10],
      "max-params": ["error", 3],
      "no-console": ["error", { allow: ["warn", "error"] }],
      "unicorn/filename-case": [
        "error",
        {
          case: "kebabCase",
          ignore: ["README.md", "AGENTS.md"],
        },
      ],
      "import-x/no-default-export": "error",
      "react/no-array-index-key": "error",
      "better-tailwindcss/no-conflicting-classes": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: [reactMemoBan],
        },
      ],
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            {
              // Route files stay thin: pages from `_pages`, shell from `widgets`.
              from: "app",
              allow: ["_app", "_pages", "widgets", "modules", "shared"],
            },
            {
              // Server bridges (`*.server.ts`) may reach DAL; keep client `_app` on UI layers.
              from: "_app",
              allow: [
                "shared",
                "entities",
                "features",
                "widgets",
                "modules",
                "core",
              ],
            },
            {
              from: "_pages",
              allow: [
                "widgets",
                "features",
                "entities",
                "shared",
                "modules",
                "core",
              ],
            },
            {
              from: "widgets",
              allow: ["features", "entities", "shared"],
            },
            {
              from: "features",
              allow: ["entities", "shared"],
            },
            {
              from: "entities",
              allow: ["shared", "entities"],
            },
            {
              from: "shared",
              allow: ["shared"],
            },
            {
              from: "modules",
              allow: ["modules", "core"],
            },
            {
              from: "core",
              allow: ["core"],
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", ...sharedRestrictedSyntax],
    },
  },
  {
    files: ["src/backend/modules/**/*.{ts,tsx}"],
    ignores: ["**/*.{test,spec}.{ts,tsx}"],
    rules: {
      "max-lines": [
        "error",
        { max: 350, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  {
    files: [
      "src/backend/modules/**/*.{ts,tsx}",
      "src/frontend/features/**/*.{ts,tsx}",
      "src/frontend/entities/**/*.{ts,tsx}",
      "src/frontend/widgets/**/*.{ts,tsx}",
      "src/frontend/_pages/**/*.{ts,tsx}",
      "src/frontend/_app/**/*.{ts,tsx}",
      "src/frontend/shared/**/*.{ts,tsx}",
      "app/**/*.{ts,tsx}",
      "src/backend/core/**/*.{ts,tsx}",
    ],
    ignores: ["src/backend/core/config.ts", "**/*.{test,spec}.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...sharedRestrictedSyntax,
        {
          selector:
            "MemberExpression[object.name='process'][property.name='env']",
          message: "Read env only through core/config.",
        },
      ],
    },
  },
  {
    files: [
      "src/frontend/_app/**/*.{ts,tsx}",
      "src/frontend/widgets/**/*.{ts,tsx}",
      "src/frontend/features/**/*.{ts,tsx}",
      "src/frontend/entities/**/*.{ts,tsx}",
      "src/frontend/shared/**/*.{ts,tsx}",
    ],
    ignores: ["**/*.server.ts", "**/*.server.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          ...banModulesAndCore,
          paths: [reactMemoBan],
        },
      ],
    },
  },
  {
    // `_pages` and thin app routes may import DAL; still ban OpenAPI generated outside */api.
    files: [
      "src/frontend/_pages/**/*.{ts,tsx}",
      "app/**/page.tsx",
      "app/**/layout.tsx",
      "app/docs/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: banGeneratedOutsideApiSlices.patterns,
          paths: [reactMemoBan],
        },
      ],
    },
  },
  {
    files: [
      "src/frontend/widgets/**/*.{ts,tsx}",
      "src/frontend/shared/ui/**/*.{ts,tsx}",
      "src/frontend/shared/lib/**/*.{ts,tsx}",
      "src/frontend/shared/copy/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...banModulesAndCore.patterns,
            ...banGeneratedOutsideApiSlices.patterns,
          ],
          paths: [reactMemoBan],
        },
      ],
    },
  },
  {
    // Server bridge (docs/frontend/architecture.md §Hybrid): may call module
    // DALs; still no direct @/core and no generated client.
    files: ["src/frontend/_pages/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...banCoreFromPages.patterns,
            ...banGeneratedOutsideApiSlices.patterns,
          ],
          paths: [reactMemoBan],
        },
      ],
    },
  },
  {
    files: ["app/api/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: banGeneratedOutsideApiSlices.patterns,
          paths: [reactMemoBan],
        },
      ],
    },
  },
  {
    files: ["src/frontend/shared/api/client.ts"],
    rules: {
      "no-restricted-imports": ["error", banModulesAndCore],
    },
  },
  {
    files: ["src/**/*.{tsx,jsx}"],
    ignores: ["src/frontend/shared/ui/**/*.{tsx,jsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...sharedRestrictedSyntax,
        {
          selector:
            "JSXAttribute[name.name='className'] Literal[value=/\\[[#][0-9A-Fa-f]{3,8}\\]/]",
          message:
            "Use @theme tokens. Arbitrary hex colors are only allowed in shared/ui with a justified disable.",
        },
      ],
    },
  },
  {
    files: ["src/frontend/shared/copy/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
  {
    files: [
      "app/**/page.tsx",
      "app/**/layout.tsx",
      "app/**/loading.tsx",
      "app/**/error.tsx",
      "app/**/not-found.tsx",
      "app/**/default.tsx",
      "app/**/route.ts",
      "next.config.ts",
      "proxy.ts",
      "eslint.config.mjs",
      "vitest.config.ts",
      "playwright.config.ts",
      "steiger.config.ts",
      "commitlint.config.mjs",
      "openapi-ts.config.ts",
      "**/*.config.{js,mjs,cjs,ts}",
    ],
    rules: {
      "import-x/no-default-export": "off",
      "no-restricted-syntax": "off",
    },
  },
  {
    files: ["**/*.{test,spec}.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "no-restricted-imports": "off",
      "@tanstack/query/stable-query-client": "off",
      "@typescript-eslint/consistent-type-assertions": "off",
      // Allow `as unknown as T` for lightweight PG / Next mocks in unit tests.
      "no-restricted-syntax": "off",
    },
  },
  {
    // Must follow the test relaxations above, which turn this rule off.
    files: ["src/backend/modules/**/*.{test,spec}.{ts,tsx}"],
    ignores: ["src/backend/modules/*/tests/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message: "Module tests belong in modules/<name>/tests/.",
        },
      ],
    },
  },
  // shadcn primitives use `import * as React from "react"`, which conflicts with the
  // named ban on useMemo/useCallback/memo. Keep module-boundary bans only here.
  {
    files: ["src/frontend/shared/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...banModulesAndCore.patterns,
            ...banGeneratedOutsideApiSlices.patterns,
          ],
        },
      ],
    },
  },
  // Official shadcn sidebar keeps API names like `open` / `openMobile` and a denser
  // branch in `Sidebar`; do not rename vendor contracts for local lint prefs.
  {
    files: ["src/frontend/shared/ui/sidebar.tsx"],
    rules: {
      "@typescript-eslint/naming-convention": "off",
      complexity: "off",
    },
  },
  {
    files: ["src/backend/modules/**/*.{ts,tsx}"],
    ignores: ["**/repository/**/*.{ts,tsx}", "**/*.{test,spec}.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "pg",
              message: "Use @/core/db (Drizzle) — no direct pg in modules.",
            },
            {
              name: "drizzle-orm",
              message:
                "Drizzle query operators belong in repository/ (via @/core/db schema).",
            },
            {
              name: "drizzle-orm/node-postgres",
              message: "Construct Drizzle clients only in @/core/db.",
            },
            {
              name: "@/core/db/pool",
              message:
                "Pools are core-internal — modules reach the DB via repository/ or @/core/physical.",
            },
            {
              name: "@/core/config",
              importNames: ["loadManageDatabaseUrl", "loadWorkDatabaseUrl"],
              message:
                "DSNs are core-internal — modules must not open their own connections.",
            },
          ],
          patterns: [
            {
              group: ["@/core/db/schema", "@/core/db/schema/**"],
              message:
                "Import Drizzle tables only from repository/ (or @/core/db clients).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/backend/modules/**/repository/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "pg",
              message: "Use @/core/db — repositories must not open pg pools.",
            },
            {
              name: "drizzle-orm/node-postgres",
              message: "Use getManageDb / getWorkDb / UoW from @/core/db.",
            },
            {
              name: "@/core/db/pool",
              message:
                "Pools are core-internal — modules reach the DB via repository/ or @/core/physical.",
            },
            {
              name: "@/core/config",
              importNames: ["loadManageDatabaseUrl", "loadWorkDatabaseUrl"],
              message:
                "DSNs are core-internal — modules must not open their own connections.",
            },
            {
              name: "@/core/db/create-manage-client",
              message:
                "CLI client factory is for scripts only — use getManageDb / UoW.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "**/*.{js,mjs,cjs}",
      "steiger.config.ts",
      "scripts/**/*.{js,mjs,cjs,ts}",
    ],
    ...tseslint.configs.disableTypeChecked,
    rules: {
      ...tseslint.configs.disableTypeChecked.rules,
      "no-console": "off",
      "import/no-anonymous-default-export": "off",
      "no-restricted-syntax": "off",
    },
  },
  {
    // Playwright helpers mirror UI copy for selectors; specs already skip the
    // Hebrew rule via **/*.{test,spec}.{ts,tsx}.
    files: ["e2e/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
  eslintConfigPrettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "src/frontend/shared/api/generated/**",
    "pnpm-lock.yaml",
  ]),
]);

export default eslintConfig;
