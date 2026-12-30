<div >

<style>
body {
  direction: ltr;
  text-align: right;
  font-family: sans-serif;
}

h1, h2, h3, h4, p, li {
  direction: rtl;
  text-align: right;
}

table {
  direction: rtl !important;
  width: 100%;
  border-collapse: collapse;
  margin: 20px 0;
}

th, td {
  border: 0.5px solid #ddd;
  padding: 8px;
  word-wrap: break-word;
  text-align: right;
}

pre, code {
  direction: ltr !important;
  text-align: left !important;
  unicode-bidi: embed;
}
</style>

# Mario — תוכנית אכיפת איכות קוד

תוכנית מעשית להפוך את הסטנדרטים ב־[`code-quality.md`](./code-quality.md), [`frontend/code-quality.md`](./frontend/code-quality.md) ו־[`backend/code-quality.md`](./backend/code-quality.md) לשערים אוטומטיים — לא להמלצות בלבד.

**מצב היום:** שערי האכיפה המרכזיים כבר מחוברים (Prettier, ESLint מורחב, Steiger, knip, Vitest+coverage, Playwright+axe, size-limit, Spectral, api-drift, lefthook, GitLab CI). מבנה הקוד: `src/frontend` (FSD) + `src/backend` (core/modules/openapi/sql/migrations). המסמך נשאר כמפת דרכים ותיעוד מדיניות, לא כתיאור מצב scaffold ישן.

### עקרון מנחה: אכיפה בזרימת העבודה, לא בפקודות מיוחדות

`make lint` / `pnpm check` הם **אותם מנועים** ש־CI ו־hooks מפעילים — לא הדרך העיקרית שבה מפתח אמור «לזכור להריץ משהו».  
היעד: רוב ההפרות נתפסות **תוך כדי כתיבה** או **נחסמות אוטומטית ב־commit**, בלי לסמוך על משמעת ידנית.

| מתי מקבלים התרעה / חסימה | מה קורה | מי מפעיל | בלי פעולה ידנית? |
|---------------------------|---------|----------|------------------|
| **בזמן הקלדה** (שניות) | קו אדום/צהוב ב־IDE: ESLint, TypeScript | Cursor/VS Code + הרחבות הפרויקט | כן |
| **בשמירת קובץ** | Format אוטומטי (Prettier + סדר Tailwind) | `editor.formatOnSave` + הגדרות workspace | כן |
| **ב־`git commit`** | ה־commit נכשל אם הקבצים ה־staged לא עוברים Prettier/ESLint (ולימים נוספים קלים) | **lefthook pre-commit** + lint-staged | כן — אחרי `pnpm install` |
| **ב־`git push`** | ה־push נכשל אם `make check` אדום (lint מלא + typecheck + unit בסיסי) | **lefthook pre-push** | כן |
| **בפתיחת / עדכון MR** | אין מיזוג בלי ירוק: lint, types, drift, tests, size… | CI + branch protection | כן |
| **לילה / שבועי** | e2e מורחב, integration כבד, דוחות audit | Nightly | כן |
| **בסקירת MR** | צ׳קליסט לדברים שלא ניתנים לאוטומציה | אדם | חלקית |

**סדר העדיפויות באכיפה:** IDE → pre-commit → pre-push → CI.  
CI הוא רשת ביטחון (ומכונה זהה לכולם), לא «המקום הראשון שבו מגלים בעיה».  
פקודות Make נשארות לדיבוג («למה ה־hook נכשל?») ול־CI — לא כתחליף ל־hooks.

העקרון על כללים: **MUST חייב כלי ששובר commit/push/CI** (או נימוק מתועד למה נשאר בסקירת אדם). SHOULD נכנס ל־lint כאזהרה ואז כשגיאה אחרי ייצוב.

---

## תוכן עניינים

1. מודל אכיפה בשכבות ומתי מקבלים התרעה
2. מצב נוכחי מול יעד
3. קטלוג כלים — מה, למה, ואיך
4. מיפוי סטנדרט → כלי
5. תצורת ESLint מורחבת (ליבת האכיפה)
6. TypeScript, Prettier וקבצי תשתית
7. חוזה API, SQL ואבטחה
8. בדיקות וכיסוי
9. שערי מקומיים ו־CI (hooks קודם, Make כמנוע)
10. מה נשאר לסקירת אדם
11. שלבי הטמעה
12. Definition of Done לכל פאזה
13. סיכונים ומדיניות פטורים

---

## 1. מודל אכיפה בשכבות ומתי מקבלים התרעה

### 1.1 השכבות

| שכבה | מתי | כלים | יעד |
|------|-----|------|-----|
| עורך (ראשי לעבודה שוטפת) | בזמן כתיבה + בשמירה | ESLint + Prettier + TypeScript ב־IDE; format on save | רוב השגיאות נראות לפני commit |
| Pre-commit (חובה) | בכל `git commit` | lefthook + lint-staged: Prettier + ESLint על staged; gitleaks אופציונלי | **אי אפשר לקמט** קוד שלא עומד בכללי העיצוב/lint הבסיסיים |
| Pre-push (חובה) | בכל `git push` | lefthook → `make check` | **אי אפשר לדחוף** בלי typecheck + lint מלא + unit בסיסי |
| CI על MR (רשת ביטחון) | בכל שינוי מרוחק | כל השערים הרלוונטיים + branch protection | אין מיזוג בלי ירוק; תופס מי שעקף hook מקומי |
| Nightly / scheduled | לילה / שבועי | integration מלא, e2e מורחב, סריקות אבטחה | עומס כבד בלי לחסום כל commit |
| סקירת אדם | לפני אישור | צ׳קליסטים במסמכי ה־CQ | כללים שלא ניתנים לאוטומציה |

### 1.2 מה רץ איפה (כדי לא להאט כל הקלדה)

| בדיקה | IDE (חי) | pre-commit | pre-push (`make check`) | CI MR |
|-------|----------|------------|-------------------------|-------|
| Prettier | format on save | כן (staged) | כן (check מלא) | כן |
| ESLint | squiggles | כן (staged) | כן (מלא, `--max-warnings=0`) | כן |
| TypeScript | squiggles | לא (איטי על כל ה־repo) | כן | כן |
| Steiger / knip / boundaries כבדים | חלקי דרך ESLint | לא כברירת מחדל | כן (בתוך `lint`) | כן |
| Unit tests | לא | לא | כן | כן |
| api-drift / Spectral / size / e2e / integration | לא | לא | לא* | כן |

\* אפשר להוסיף `api-drift` ל־pre-push אחרי שיש OpenAPI יציב; עד אז — CI בלבד.

### 1.3 חוויית מפתח צפויה

1. כותבים → רואים שגיאה ב־IDE.  
2. שומרים → הקובץ מיושר אוטומטית.  
3. `git commit` → אם נשארה הפרה ב־staged, ה־commit **נדחה** עם פלט הכלי (לא «אזהרה ותמשיך»).  
4. `git push` → אם typecheck/unit נכשלים, ה־push **נדחה**.  
5. MR → CI מריץ את אותה חבילה (ועוד); בלי ירוק אין merge.

אין להחליש שער כדי לקבל ירוק. פטור (`eslint-disable-next-line`, `@ts-expect-error`) רק לשורה, עם קוד כלל ונימוק.  
עקיפת hook (`--no-verify`) אסורה בצוות; CI עדיין יכשיל את ה־MR.

---

## 2. מצב נוכחי מול יעד

| כלי / שער | מתועד במסמכים | קיים בריפו היום |
|-----------|---------------|-----------------|
| `tsc --noEmit` + דגלי strict מלאים | כן | חלקי (`strict` בלבד; חסרים `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`) |
| ESLint Next core-web-vitals | כן | כן (מינימלי) |
| ESLint מורחב (typescript-eslint, boundaries, unicorn, a11y, Query, Tailwind…) | כן | לא |
| Prettier + `prettier-plugin-tailwindcss` | כן | לא |
| Steiger (FSD) | כן | לא |
| knip | כן | לא |
| `eslint-plugin-boundaries` | כן | לא |
| Vitest + coverage thresholds | כן | לא |
| Playwright + axe | כן | לא |
| size-limit | כן | לא |
| OpenAPI Spectral / lint | כן | לא |
| `make gen-api` / `make api-drift` | כן | לא |
| SQL lint (sqlfluff / squawk) | כן (כשמופעל) | לא |
| סריקות אבטחה (deps / secrets) | כן (ב־backend CQ) | לא |
| Makefile (`lint`, `typecheck`, `check`, …) | כן | לא |
| CI (GitHub Actions / מקביל) | כן | לא |
| lefthook + lint-staged (pre-commit / pre-push) | **חובה** — אכיפה שוטפת | לא |
| `.vscode/settings.json` (eslint, format on save) | **חובה** — התרעות בזמן כתיבה | לא |
| `.editorconfig` | חובה קלה | לא |

מסקנה: הפער הוא לא «איזה סטנדרט», אלא **הטמעת הכלים שכבר נכתבו במסמכים**.

---

## 3. קטלוג כלים — מה, למה, ואיך

### 3.1 ליבה משותפת (חובה)

| כלי | תפקיד | פקודה מומלצת | כשל = |
|-----|--------|--------------|--------|
| **TypeScript** | חוזה טיפוסים | `pnpm exec tsc --noEmit` / `make typecheck` | שגיאת טיפוס |
| **ESLint 9 (flat)** | כללי קוד, גבולות ייבוא, React, a11y | `pnpm exec eslint . --max-warnings=0` | כלל MUST |
| **Prettier** | עיצוב אחיד + סדר Tailwind | `pnpm exec prettier --check .` | עיצוב לא תואם |
| **knip** | קבצים / ייצואים / תלויות מתים | `pnpm exec knip` | dead code |
| **lefthook + lint-staged** | אכיפה אוטומטית ב־commit/push | מותקן ב־`prepare` אחרי `pnpm install` | commit/push נחסם |
| **הגדרות workspace לעורך** | משוב בזמן כתיבה + format on save | `.vscode/settings.json` (מומלץ בריפו) | squiggles / auto-fix |
| **Makefile** | מנוע משותף ל־hooks, ל־CI ולדיבוג ידני | `make lint` / `make check` | … |

### 3.2 Frontend ייעודי

| כלי | תפקיד | פקודה |
|-----|--------|--------|
| **Steiger** | מבנה FSD: public API, segments, cross-imports | `pnpm exec steiger ./src/frontend` |
| **eslint-plugin-boundaries** + `no-restricted-imports` | שכבות FSD + איסור `modules`/`core` מ־client | חלק מ־ESLint |
| **eslint-plugin-jsx-a11y** | נגישות בסיסית ברכיבים | חלק מ־ESLint |
| **eslint-plugin-tailwindcss** / הגבלות arbitrary | tokens בלבד | חלק מ־ESLint |
| **@tanstack/eslint-plugin-query** | מפתחות query יציבים | חלק מ־ESLint |
| **eslint-plugin-unicorn** (`filename-case`) | `kebab-case` לקבצים | חלק מ־ESLint |
| **Vitest + Testing Library + MSW** | unit/component + coverage | `make test-ui` |
| **@size-limit/file** (+ preset ל־Next) | תקציב bundle | `make size` |
| **Playwright + @axe-core/playwright** | Happy Path + WCAG | `make e2e` |

### 3.3 Backend ייעודי

| כלי | תפקיד | פקודה |
|-----|--------|--------|
| **eslint-plugin-boundaries** | `app/api` → `modules` → `core` | חלק מ־ESLint |
| **@typescript-eslint** (`no-floating-promises`, `switch-exhaustiveness-check`, …) | אסינכרוניות ו־unions | חלק מ־ESLint |
| **Spectral** (`@stoplight/spectral-cli`) | שלמות OpenAPI | `make openapi-lint` |
| **gen-api + api-drift** | generated (types/Zod/client) תואם spec | `make gen-api` / `make api-drift` |
| **Vitest unit** | domain / core / service fakes | `make test-unit` |
| **Vitest integration** (+ containers) | שני PGs ± Oracle | `make test-integration` |
| **sqlfluff** ו/או **squawk** | SQL style + בטיחות מיגרציות | `make sql-lint` |
| **pnpm audit / osv-scanner** | תלויות פגיעות | CI |
| **gitleaks** (או secret scanning של הפלטפורמה) | סודות ב־git | CI + pre-commit |

### 3.4 כלי עזר מומלצים (לא חובה ביום 1)

| כלי | מתי | למה |
|-----|-----|-----|
| **commitlint** + Conventional Commits | אחרי ייצוב תהליך MR | היסטוריית commit אחידה (אנגלית); רץ ב־commit-msg hook |
| **cspell** | כשיש הרבה copy באנגלית | איות במזהים/הערות |
| **dependency-cruiser** | אם boundaries של ESLint לא מספיקים לגרפים מורכבים | ויזואליזציה + כללי תלות נוספים |
| **jscpd** | אם מופיע שכפול כבד | זיהוי copy-paste |
| **madge** | דיבוג מעגלי ייבוא | כלי נקודתי, לא שער קבוע |
| **React Compiler ESLint** (`eslint-plugin-react-hooks` החדש / כללי compiler) | עם React 19 | תאימות ל־Compiler |
| **Semgrep** או כללי custom | Authz / `process.env` ב־modules / `force-dynamic` | דפוסים ארכיטקטוניים שקשה ל־ESLint |

לא ממליצים על Biome/Oxlint כתחליף מלא ל־ESLint בפרויקט הזה: צריך plugins ייעודיים (boundaries, Query, Steiger לצד, a11y, FSD). אפשר לשקול Oxlint *בנוסף* לביצועים מאוחר יותר — לא במקום.

---

## 4. מיפוי סטנדרט → כלי

### 4.1 משותף (`docs/code-quality.md`)

| כלל | אכיפה אוטומטית | גיבוי אנושי |
|-----|----------------|-------------|
| אנגלית בקוד / commits | commitlint (אופציונלי); cspell | סקירת MR |
| עברית רק ב־`shared/copy` / Problem Details | `no-restricted-syntax` (regex ליוניקוד עברי מחוץ לנתיבים מותרים) | סקירה |
| Naming (camel/Pascal/kebab/UPPER) | `@typescript-eslint/naming-convention` + `unicorn/filename-case` | — |
| מורכבות ≤ 10 | `complexity` / `sonarjs/cognitive-complexity` | — |
| עד 3 פרמטרים | `max-params` | — |
| בלי dead code | knip | — |
| בלי `console.log` | `no-console` (allow `warn`/`error` בפרונט לפי מדיניות) | — |
| בלי `any` / `!` / `as` בעייתי | typescript-eslint | — |
| `switch` ממצה | `@typescript-eslint/switch-exhaustiveness-check` | — |
| `import type` | `verbatimModuleSyntax` + `consistent-type-imports` | — |
| no floating promises | `@typescript-eslint/no-floating-promises` | — |
| Boolean prefixes | `naming-convention` | — |
| OpenAPI drift | `make api-drift` | — |
| כיסוי ≥ 80% branches באזורי ליבה | Vitest `coverage.thresholds` לפי globs | — |
| באג → בדיקה | — | צ׳קליסט MR |
| אין סודות ב־Client | ESLint `no-restricted-properties` על `process.env` חוץ מ־`NEXT_PUBLIC_*`; gitleaks | סקירה |

### 4.2 Frontend

| כלל | אכיפה |
|-----|--------|
| FSD layers / public API / no feature→feature | Steiger + boundaries |
| named exports (חוץ מ־Next special files) | `import/no-default-export` + overrides ל־`page.tsx` וכו׳ |
| אין `modules`/`core` מ־`"use client"` / `shared/api/client` | boundaries + `no-restricted-imports` |
| `generated` רק מ־`entities/*/api` ו־`features/*/api` | `no-restricted-imports` |
| React hooks / Compiler | `eslint-plugin-react-hooks` (גרסת Compiler) |
| אין `useMemo`/`useCallback`/`memo` כברירת מחדל | `no-restricted-imports` / custom rule (warn→error) |
| אין `export const dynamic/revalidate/runtime` | `no-restricted-syntax` |
| Query keys / stable QueryClient | `@tanstack/eslint-plugin-query` |
| Tailwind tokens / logical props | eslint-tailwind + Prettier plugin |
| Bundle budget | size-limit ב־CI |
| a11y | jsx-a11y + Playwright axe על Happy Path |
| כיסוי features/entities/shared/lib | Vitest thresholds |

### 4.3 Backend

| כלל | אכיפה |
|-----|--------|
| `server-only` ב־core/modules | ESLint שדורש ייבוא `server-only` בקבצים תחת הנתיבים; או בדיקת סקריפט ב־CI |
| גבולות `api`→`modules`→`core` | boundaries |
| מודול↔מודול רק דרך `public.ts` | boundaries / dependency-cruiser |
| אין `process.env` ב־modules | `no-restricted-properties` |
| אין `dynamic`/`runtime` ב־routes | `no-restricted-syntax` |
| OpenAPI מלא לכל operation | Spectral ruleset מותאם |
| SQL bind params / מיגרציות | sqlfluff + squawk; סקירה ל־SQL-first |
| Authz בכל use case | Semgrep/custom + סקירת MR |
| integration מול PG אמיתי | `make test-integration` ב־CI |

---

## 5. תצורת ESLint מורחבת (ליבת האכיפה)

קובץ יעד: `eslint.config.mjs` (flat config). בסיס קיים: `eslint-config-next` (core-web-vitals + typescript).

### 5.1 חבילות להוספה

```text
typescript-eslint
eslint-plugin-import-x          # או eslint-plugin-import
eslint-plugin-boundaries
eslint-plugin-unicorn
eslint-plugin-jsx-a11y          # לרוב כבר דרך next
@tanstack/eslint-plugin-query
eslint-plugin-tailwindcss       # או כללי no-restricted ל־arbitrary
eslint-plugin-sonarjs           # complexity
```

### 5.2 כללים חובה (טיוטת מדיניות)

| כלל | רמה |
|-----|-----|
| `@typescript-eslint/no-explicit-any` | error |
| `@typescript-eslint/no-non-null-assertion` | error |
| `@typescript-eslint/consistent-type-assertions` | error (לאסור `as unknown as`) |
| `@typescript-eslint/switch-exhaustiveness-check` | error |
| `@typescript-eslint/no-floating-promises` | error |
| `@typescript-eslint/consistent-type-imports` | error |
| `@typescript-eslint/naming-convention` (booleans + types) | error |
| `complexity: ["error", 10]` | error |
| `max-params: ["error", 3]` | error |
| `no-console` | error (עם allowlist מדוד) |
| `import/no-default-export` | error + overrides ל־Next |
| `unicorn/filename-case: kebabCase` | error |
| `react/no-array-index-key` | error |
| boundaries (FSD + modular monolith) | error |
| `@tanstack/query/exhaustive-deps` וכו׳ | error |

### 5.3 Boundaries — שני גרפים

**FSD (UI):**

```text
app → _app → _pages → widgets → features → entities → shared
```

ייבוא מ־`@/modules` / `@/core` מותר רק מ:

- `src/_pages/**`
- `**/index.server.ts`
- `**/*.server.ts`
- קבצים עם `'use server'`

אסור מכל `"use client"` ומ־`shared/api/client`.

**Modular monolith (שרת):**

```text
app/api → modules → core
```

`core` לא מייבא `modules`. מודול מייבא מודול אחר רק דרך `*/public.ts`.

### 5.4 Overrides חשובים

| נתיב | התאמה |
|------|--------|
| `app/**/page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `route.ts`, `next.config.ts` | מאפשר default export |
| `src/shared/api/generated/**` | ignore ל־lint כבד / generated |
| `**/*.{test,spec}.{ts,tsx}` | הקלות מדודות (לא על `any`) |
| `shared/ui/**` | חריג מנומק ל־arbitrary Tailwind אם צריך |

---

## 6. TypeScript, Prettier וקבצי תשתית

### 6.1 `tsconfig.json` — להשלים לפי המסמך המשותף

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "noEmit": true,
    "paths": { "@/*": ["./src/*"] }
  }
}
```

הערות:

- לעדכן `paths` ל־`src/*` כשהמבנה FSD/modules עובר ל־`src/` (כיום ה־scaffold מצביע על `./*`).
- `exactOptionalPropertyTypes` נשאר כבוי אם מתנגש עם טיפוסי OpenAPI — כמו במסמך.

### 6.2 Prettier

קבצים: `.prettierrc`, `.prettierignore`, ו־`prettier-plugin-tailwindcss`.

`make lint` חייב להריץ `prettier --check` **לפני או אחרי** ESLint; ב־CI אותו דבר. ב־IDE: format on save.

### 6.3 EditorConfig

`.editorconfig` בסיסי (UTF-8, LF, indent 2 לי־TS/JSON) כדי ליישר עורכים שלא רצים Prettier.

### 6.4 Steiger

`steiger.config.ts` על:

```text
src/_app, src/_pages, src/widgets, src/features, src/entities, src/shared
```

מחוץ לסריקה: `src/backend`, `app/` (חוץ מכללי ניתוב נקודתיים ב־ESLint).

### 6.5 knip

`knip.config.ts`:

- entry: `app/**`, `scripts/**`, tests/e2e, `src/backend/modules/*/public.ts`, configs — **לא** `src/backend/**` / `src/frontend/**` כ־catch-all (זה מסתיר ייצואים מתים)
- ignore: `generated/**`, מיגרציות meta
- `shared/ui/**`: ignoreIssues על exports בלבד (שטח shadcn); קבצים מתים עדיין נכשלים
- כשל על unused files / value exports / dependencies (`types` מוחרגים — חוזי טיפוס)

---

## 7. חוזה API, SQL ואבטחה

### 7.1 שרשרת החוזה

```text
modules/*/schemas + src/backend/openapi/paths
        ↓  pnpm openapi:gen
src/backend/openapi/openapi.yaml   (artifact — לא לערוך ביד)
        ↓  pnpm gen-api (כולל openapi:gen)
shared/api/generated/  (types + Zod + client)
        ↓
openapi-drift + api-drift + spectral lint
```

| שער | בודק |
|-----|------|
| `pnpm openapi:gen` / `make openapi-gen` | Zod/TS → YAML דטרמיניסטי |
| `make gen-api` | YAML + generated מעודכנים |
| `make api-drift` | אין drift בין schemas/paths → YAML → generated |
| `make openapi-lint` | Spectral: `operationId`, `summary`, `description`, responses, Problem Details |

Spectral ruleset מותאם (`spectral.yaml`): חובה תיאור, תגיות, וסכמות שגיאה ל־4xx/5xx הצפויים.

### 7.2 SQL

| כלי | היקף |
|-----|--------|
| **sqlfluff** (dialect postgres) | `sql/**` — עיצוב ואחידות |
| **squawk** | `migrations/**` — בטיחות מיגרציות (locks, drops…) |

הפעלה ב־CI ברגע שיש תיקיות SQL/מיגרציות. עד אז — השער יכול להיות `allow_failure: false` רק כשהנתיבים קיימים.

### 7.3 אבטחה אוטומטית

| כלי | מתי |
|-----|-----|
| `pnpm audit --prod` / osv-scanner | כל MR |
| gitleaks | pre-commit + CI |
| בדיקת `NEXT_PUBLIC_*` בלבד בצד לקוח | ESLint |
| איסור סודות בלוגים | סקירה + Semgrep בעתיד |

---

## 8. בדיקות וכיסוי

### 8.1 Vitest

שני פרויקטים או projects בתוך Vitest:

| פרויקט | include | threshold |
|--------|---------|-----------|
| UI | `src/{features,entities,shared/lib}/**/*.{test,spec}.tsx?` | 80% branches על אותם globs |
| Server unit | `src/{modules,core}/**/*.{test,spec}.ts` | 80% branches על לוגיקה טהורה תחת `service/` + core helpers. טסטי מודול תחת `modules/<name>/tests/`; טסטי `core` ליד הקוד |

`make test-ui` / `make test-unit` נכשלים אם הסף יורד. **אסור** להוריד threshold ב־MR בלי החלטת צוות מתועדת.

### 8.2 Integration

`make test-integration`: Vitest + Postgres (manage + work) ב־Compose/service containers. קוביות קריטיות רצות מול DB אמיתי — בלי mock של SQL.

### 8.3 Playwright + axe

`make e2e`: Happy Path מרכזי + סריקת axe (WCAG 2.2 A/AA). רץ ב־CI אחרי build או מול stack מוכן. מחסן flaky: תיקון מיידי או `skip` זמני עם issue.

### 8.4 size-limit

`size-limit.config.mjs` לפי נתיבים קריטיים (workspace, datasets…). `make size` = `next build` ואז בדיקת תקציב.

---

## 9. שערי מקומיים ו־CI (hooks קודם, Make כמנוע)

### 9.0 סדר הטמעה מחייב לעבודה שוטפת

בלי הסעיף הזה האכיפה נשארת «למי שמריץ Make». לכן P0 כולל **קודם** את האוטומציה בזרימה:

1. `.vscode/settings.json` + הרחבות מומלצות (ESLint, Prettier) — התרעות מיידיות  
2. `lefthook` מותקן דרך `pnpm prepare` — אף מפתח לא צריך לזכור להפעיל hooks  
3. `lint-staged` ב־pre-commit — חוסם commit  
4. `make check` ב־pre-push — חוסם push  
5. CI זהה + branch protection — חוסם merge  

רק אחר כך / במקביל: שאר שערי Make כמנועים שה־hooks וה־CI קוראים אליהם.

### 9.1 יעדי Makefile (מנוע ל־hooks ול־CI — לא תחליף להם)

```make
lint            ## prettier --check + eslint --max-warnings=0 + steiger + knip (+ openapi-lint + sql-lint כשקיים)
typecheck       ## tsc --noEmit
test-unit       ## vitest unit
test-ui         ## vitest ui + coverage
test-integration## vitest integration
openapi-gen     ## schemas + paths → openapi.yaml
api-drift       ## openapi-drift + השוואת generated ל־YAML
gen-api         ## openapi:gen + יצירת client/types/Zod
openapi-lint    ## spectral
size            ## build + size-limit
e2e             ## playwright (+ axe)
check           ## lint + typecheck + test-unit (+ test-ui כשכבר יציב)
ci              ## check + api-drift + openapi-lint + test-integration + size (+ e2e לפי מדיניות)
```

`make check` = חובה לפני push (מקומית או ב־pre-push hook).

### 9.2 package.json scripts

כל יעד Make קורא ל־script ב־`package.json` (`pnpm lint`, `pnpm typecheck`, …) כדי ש־CI ו־IDE יוכלו לרוץ בלי Make אם צריך.

### 9.3 Hooks מקומיים (חובה — כאן קורה האכיפה השוטפת)

| Hook | מתי המפתח מרגיש | פעולה | אם נכשל |
|------|-----------------|--------|---------|
| pre-commit | ב־`git commit` | lint-staged: Prettier + ESLint על staged (+ gitleaks כשמופעל) | **אין commit** |
| pre-push | ב־`git push` | `make check` | **אין push** |
| commit-msg | ב־`git commit` אחרי שלב ההודעה | commitlint (פאזה 4) | **אין commit** |

**lefthook** (קובץ `lefthook.yml` אחד) — לא husky — אלא אם הצוות בוחר אחרת.  
התקנה אוטומטית: `"prepare": "lefthook install"` ב־`package.json`, כך שאחרי `pnpm install` ה־hooks פעילים בלי צעד ידני.

דוגמת מדיניות `lefthook.yml` (עקרונית):

```yaml
pre-commit:
  parallel: true
  commands:
    lint-staged:
      run: pnpm exec lint-staged

pre-push:
  commands:
    check:
      run: make check
```

`lint-staged` (עקרוני): `*.{ts,tsx,js,mjs,css,md,json}` → Prettier; `*.{ts,tsx,js,mjs}` → ESLint `--fix` / כשל בלי fix אוטומטי לפי מדיניות הצוות.

### 9.4 CI — הצעת pipeline

```text
MR pipeline (חובה לירוק):
  1. install (pnpm frozen-lockfile)
  2. lint
  3. typecheck
  4. api-drift + openapi-lint
  5. test-unit + test-ui (coverage)
  6. test-integration (services: manage-pg, work-pg)
  7. build + size-limit
  8. e2e (smoke + axe)          # אפשר כ־required אחרי ייצוב
  9. audit + gitleaks

Nightly:
  e2e מורחב, Oracle integration (אם רלוונטי), dependency updates report
```

Branch protection: אין merge ל־`main` בלי required checks + לפחות review אחד לפי צ׳קליסט ה־CQ.

---

## 10. מה נשאר לסקירת אדם

אוטומציה לא מחליפה את הצ׳קליסטים הקיימים. נשאר חובה בסקירת MR:

| נושא | למה לא (רק) אוטומטי |
|------|---------------------|
| באג שתוקן מגיע עם בדיקה נכונה | דורש הבנת סיכון |
| מונחים עסקיים אחידים (`Catalog` מול שמות אחרים לאותו מושג) | סמנטיקה |
| SQL-first מול לולאת JS | כוונה ארכיטקטונית |
| Authz בכל use case חדש | קל לפספס בלי הקשר |
| Server Action רק כחריג מותר | שיקול מוצר |
| `React.cache` מול `'use cache'` | הקשר נתונים/הרשאות |
| הודעות משתמש / UX של `412` | חוויית מוצר |
| איכות תיאורי OpenAPI בעברית/אנגלית | איכות מסמך |

הצ׳קליסטים בסוף מסמכי ה־CQ נשארים חלק מתהליך האישור — לא «תיעוד לנוי».

---

## 11. שלבי הטמעה

### פאזה 0 — יישור תשתית + אכיפה שוטפת (1–2 ימים)

1. Prettier + plugin Tailwind + `.editorconfig`
2. `.vscode/settings.json`: ESLint חי, `formatOnSave`, TypeScript מה־workspace
3. השלמת `tsconfig` (דגלים חסרים)
4. הרחבת ESLint ל־typescript-eslint הבסיסי (any / `!` / floating promises / naming)
5. Makefile + scripts ב־`package.json` (מנוע ל־hooks/CI)
6. **lefthook + lint-staged + `prepare`** — commit/push נחסמים מקומית
7. CI מינימלי זהה: `lint` + `typecheck` + branch protection בסיסי

**תוצאה:** מפתח מקבל התרעות ב־IDE; לא מצליח לקמט/לדחוף קוד אדום בסיסי; MR בלי ירוק לא מתמזג.  
לא מספיק «יש פקודת `make lint` בתיעוד».

### פאזה 1 — גבולות ארכיטקטורה (3–5 ימים)

1. `eslint-plugin-boundaries` ל־FSD ול־modules/core
2. Steiger + `steiger.config.ts`
3. knip
4. כללי `no-restricted-imports` / `no-restricted-syntax` (עברית מחוץ ל־copy, `dynamic`/`runtime`, `modules` מ־client)
5. כניסת `server-only` כשהתיקיות קיימות

**תוצאה:** שבירת שכבות נכשלת ב־CI לפני סקירה.

### פאזה 2 — חוזה API (כשיש schemas/OpenAPI)

1. `schemas` + `openapi/paths` → `openapi:gen` → `openapi.yaml` + Scalar
2. `gen-api` (types + Zod + client)
3. `openapi-drift` + `api-drift` + Spectral
4. שער CI חובה על drift

**תוצאה:** אין שינוי API בלי עדכון generated ותיעוד.

### פאזה 3 — בדיקות ותקציבים

1. Vitest unit/ui + thresholds 80% על אזורי ליבה
2. Integration עם Compose
3. size-limit
4. Playwright smoke + axe
5. sqlfluff/squawk כשיש SQL
6. audit + gitleaks

**תוצאה:** `make ci` מלא; e2e הופך ל־required אחרי ייצוב flaky.

### פאזה 4 — חידוד ומשמעת תהליך

1. commitlint
2. Semgrep/custom לדפוסי Authz / `process.env`
3. Nightly מורחב
4. מדדי איכות בסיסיים (מספר disable, כיסוי, זמן CI) — בלי להפוך ל־vanity metrics

---

## 12. Definition of Done לכל פאזה

פאזה נחשבת סגורה רק כש:

1. הכלי מותקן ומתועד ב־`package.json` / Makefile
2. רץ מקומית בפקודה אחת (`make …`) **וגם** נקרא מה־hook הרלוונטי (אם זה כלי יומיומי)
3. לפאזה 0 ואילך: pre-commit / pre-push באמת חוסמים (נבדק ידנית פעם אחת)
4. רץ ב־CI ושובר MR אדום
5. יש הוראת מפתח קצרה ב־README או ב־docs (איך לתקן כשל נפוץ / כשל hook)
6. מסמך ה־CQ הרלוונטי מעודכן אם שם כלי/פקודה השתנו
7. אין השתקת כללים גורפת «כדי לעבור»

---

## 13. סיכונים ומדיניות פטורים

| סיכון | התמודדות |
|-------|----------|
| מפתחים «שוכחים» להריץ Make | לא רלוונטי אם hooks + IDE בפאזה 0; Make רק לדיבוג/CI |
| עקיפת hook ב־`--no-verify` | איסור צוות; CI + branch protection עדיין חוסמים merge |
| pre-push איטי מדי | `make check` קל (lint+types+unit); כבד ל־CI/nightly |
| הפעלת כללים קשיחים על scaffold ריק יוצרת רעש | להפעיל כללים עם התיקיות; להתחיל מ־error על קבצים חדשים |
| Steiger/boundaries לפני מבנה `src/` | להגדיר אחרי יצירת שלד FSD/modules, לא לפני |
| Coverage על קבצים ריקים | thresholds רק על globs של לוגיקה קיימת |
| e2e flaky חוסם הכל | smoke קטן כ־required; חבילה מורחבת ב־nightly עד ייצוב |
| פיתוי ל־`eslint-disable` קובץ שלם | כלל צוות + CI grep שנכשל על `eslint-disable` בלי `next-line` / בלי נימוק |
| הורדת threshold ב־MR | נדחה ב־review; שינוי הסף רק ב־MR ייעודי עם נימוק |

### מדיניות פטור אחידה

```ts
// eslint-disable-next-line <rule> -- <why>; scoped to this line only
```

אותו דבר ל־`@ts-expect-error`. אסור: `@ts-ignore`, disable לכל הקובץ, הורדת `--max-warnings`.

---

## סיכום ביצוע מהיר

| עדיפות | לעשות עכשיו |
|--------|-------------|
| P0 | IDE (format on save + ESLint squiggles) → **lefthook חוסם commit/push** → CI זהה; Prettier; tsconfig; ESLint בסיסי; Makefile כמנוע |
| P1 | boundaries + Steiger + knip + restricted imports (ב־lint שכבר רץ ב־pre-push/CI) |
| P2 | schemas/paths → openapi:gen → gen-api → api-drift → Spectral |
| P3 | Vitest coverage, integration, size-limit, Playwright+axe, SQL lint, audit/secrets |
| P4 | commitlint, Semgrep, nightly, מדדים |

הסטנדרט כבר כתוב. התוכנית הזו ממלאת את הפער בין **«מה מצפים»** ל־**«מה נחסם אוטומטית בזמן עבודה / commit / push / merge כשסוטים»**.

</div>
