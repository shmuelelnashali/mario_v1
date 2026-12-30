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
# תהליך ה־CI של Mario — מדריך מפורט לפי Job

מסמך זה מתאר את צינור GitLab CI כפי שהוא מוגדר **בפועל** בקובץ `/.gitlab-ci.yml`, ואת מה שכל job מריץ דרך `package.json` והגדרות הכלים.

אם יש סתירה בין המסמך לקבצים — **הקבצים מנצחים**.

---

## 0. תמונה כללית

```text
workflow (מתי בכלל רץ)
    │
    ▼
┌─────────┐   ┌───────────┐   ┌──────┐   ┌──────────┐   ┌───────┐   ┌─────┐   ┌──────────┐
│  lint   │ → │ typecheck │ → │ test │ → │ contract │ → │ build │ → │ e2e │ → │ security │
└─────────┘   └───────────┘   └──────┘   └──────────┘   └───────┘   └─────┘   └──────────┘
```

בתוך כל שלב ה־jobs רצים **במקביל**. שלב הבא מתחיל רק אם כל ה־jobs בשלב הקודם הצליחו (ברירת המחדל של GitLab; אין כאן `allow_failure: true` על אף job).

חריג תלויות: `e2e` מוגדר עם `needs: build-size` ומקבל את artifact של `.next` מהבילד.

| # | שם ה־job בקובץ CI | שלב | פקודה / כלי בפועל |
|---|-------------------|-----|-------------------|
| 1 | `main-from-dev` | lint | shell על משתני MR (רק כשיעד = `main`) |
| 2 | `lint` | lint | `pnpm lint` |
| 3 | `semgrep` | lint | `semgrep scan --config .semgrep.yml --error --quiet app src scripts` |
| 4 | `typecheck` | typecheck | `pnpm typecheck` |
| 5 | `test-unit` | test | `pnpm test-unit` |
| 6 | `test-coverage` | test | `pnpm test-coverage` |
| 7 | `api-drift` | contract | `pnpm api-drift` |
| 8 | `openapi-lint` | contract | `pnpm openapi-lint` |
| 9 | `sql-lint` | contract | התקנת sqlfluff + `pnpm sql-lint` |
| 10 | `db-check` | contract | `pnpm db:check:manage` ואז `pnpm db:check:work` |
| 11 | `build-size` | build | `pnpm size` |
| 12 | `e2e` | e2e | migrate + seed-e2e + Chromium + `pnpm exec playwright test` (Postgres services) |
| 13 | `audit` | security | `pnpm audit --prod --audit-level=high` |
| 14 | `gitleaks` | security | `gitleaks detect --source . --verbose --no-git --config .gitleaks.toml` |

**בנוסף לטבלה:** `test-integration` (stage `test`) — `pnpm migrate` + `pnpm test-integration` מול שני שירותי Postgres (`postgres:17-alpine` ל־manage, `imresamu/postgis:17-3.5-alpine` ל־work). ערכי S3/Martin הם placeholders בלבד: `loadConfig()` דורש אותם, והסוויטה לא פותחת חיבור אליהם.

---

## 1. מתי הצינור בכלל נוצר? (`workflow.rules`)

מהקובץ:

```yaml
workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == "dev"
    - if: $CI_COMMIT_BRANCH == "main"
```

| תנאי | משמעות ביום־יום |
|------|------------------|
| `merge_request_event` | נפתח / עודכן MR → יש pipeline ל־MR |
| push ל־`dev` | אחרי מיזוג ל־`dev` (או push ישיר) → pipeline על הענף |
| push ל־`main` | אחרי מיזוג ל־`main` → pipeline על הענף |

**לא רץ:** push לענף פיצ׳ר בלי MR. אין scheduled/nightly בקובץ הזה.

---

## 2. הגדרות משותפות (`default` + `.pnpm_setup`)

### 2.1 ברירת מחדל לכל job (אלא אם דורסים)

| הגדרה | ערך | משמעות |
|-------|-----|--------|
| `image` | `node:22-bookworm` | Node 22 על Debian Bookworm |
| `interruptible` | `true` | commit חדש יכול לבטל pipeline ישן |
| `cache.key.files` | `pnpm-lock.yaml` | מפתח cache לפי lockfile |
| `cache.paths` | `.pnpm-store` | מטמון החבילות של pnpm |

משתנים גלובליים:

| משתנה | ערך | למה |
|-------|-----|-----|
| `PNPM_HOME` | `/root/.local/share/pnpm` | מיקום pnpm בתוך ה־runner |
| `PLAYWRIGHT_BROWSERS_PATH` | `/root/.cache/ms-playwright` | איפה נשמרים דפדפני Playwright |

### 2.2 מה עושה `before_script` של `.pnpm_setup` (רוב ה־jobs)

בדיוק לפי הקובץ:

1. `set -e` — כל פקודה שנכשלת עוצרת את הסקריפט.
2. `corepack enable`
3. עד 5 ניסיונות: `corepack prepare pnpm@10.24.0 --activate` (עם sleep הולך וגדל).
4. וידוא ש־`pnpm` קיים ב־`PATH`.
5. `pnpm config set store-dir .pnpm-store` — כדי שה־cache של GitLab יתפוס.
6. עד 5 ניסיונות: `pnpm install --frozen-lockfile`.

**מה נאכף כבר כאן (לפני ה־script של ה־job):**

- גרסת pnpm קבועה: **10.24.0** (תואם ל־`packageManager` ב־`package.json`).
- **`--frozen-lockfile`**: אסור ש־`package.json` ישתנה בלי עדכון `pnpm-lock.yaml`. אם יש חוסר התאמה — ה־job נופל עוד לפני lint/tests.

### 2.3 מי **לא** משתמש ב־`.pnpm_setup`

| Job | למה |
|-----|-----|
| `main-from-dev` | רק בדיקת shell; אין צורך ב־Node |
| `semgrep` | תמונה `semgrep/semgrep:1.110.0`, `cache: []`, `dependencies: []` |
| `gitleaks` | תמונה `zricethezav/gitleaks:v8.24.3`, `cache: []`, `dependencies: []` |
| `sql-lint` | מעתיק את אותו setup ואז **מוסיף** התקנת Python + sqlfluff |

---

## 3. Job: `main-from-dev`

### מתי הוא רץ

רק כשמתקיים:

```text
CI_PIPELINE_SOURCE == merge_request_event
AND CI_MERGE_REQUEST_TARGET_BRANCH_NAME == main
```

ב־MR ל־`dev` ה־job **לא נוצר**.

### מה נאכף

אם יעד ה־MR הוא `main` **וגם** ענף המקור אינו `dev` → `exit 1` והודעה:

```text
MRs into main must come from dev (got: <שם הענף>)
```

### למה

מודל הענפים בפרויקט: פיצ׳רים נכנסים ל־`dev`, ורק `dev` משתחרר ל־`main`. השער הזה הוא אכיפה טכנית של הכלל (מעבר לסקירת אדם).

### דוגמה

| מקור → יעד | תוצאה |
|------------|--------|
| `feature/x` → `main` | נכשל |
| `dev` → `main` | עובר את השער הזה |
| `feature/x` → `dev` | ה־job לא רץ בכלל |

---

## 4. Job: `lint` — `pnpm lint`

### מה רץ בפועל

מ־`package.json`:

```text
pnpm prettier:check
  && pnpm eslint:check
  && pnpm steiger
  && pnpm knip
  && pnpm check-server-only
  && pnpm cspell:check
```

הסדר חשוב: נכשלים לפי הסדר הזה. אם Prettier נכשל — ESLint בכלל לא רץ באותה פקודה.

אין `allow_failure`. כשל באחד מששת החלקים = job אדום = השלב `lint` נכשל.

---

### 4.1 Prettier — `pnpm prettier:check`

**פקודה:** `prettier --check .`

**מה נאכף:** כל הקבצים ש־Prettier יודע לפרמט בפרויקט חייבים להיות מפורמטים כבר. אין auto-fix ב־CI — רק בדיקה.

**למה:** אחידות עיצוב בלי ויכוחים ב־MR על רווחים/מירכאות.

**טיפ מקומי:** `pnpm prettier:write` (וב־pre-commit: lint-staged מריץ Prettier על staged).

---

### 4.2 ESLint — `pnpm eslint:check`

**פקודה:** `eslint . --max-warnings=0`

`--max-warnings=0` = גם אזהרה בודדת מפילה את ה־job. מקור הכללים: `eslint.config.mjs`.

להלן מה **באמת נאכף** (ברמת error), מחולק לנושאים:

#### א. TypeScript קפדני

| כלל | מה אסור / חובה |
|-----|----------------|
| `@typescript-eslint/no-explicit-any` | אין `any` |
| `@typescript-eslint/no-non-null-assertion` | אין `!` על ערכים |
| `@typescript-eslint/consistent-type-assertions` | assertions בסגנון `as` בלבד |
| איסור double assertion (דרך `no-restricted-syntax`) | אסור `as unknown as T` מחוץ לבדיקות |
| `@typescript-eslint/no-floating-promises` | אסור להשאיר Promise בלי await/טיפול |
| `@typescript-eslint/consistent-type-imports` | ייבוא טיפוסים ב־`import type` נפרד |
| `@typescript-eslint/switch-exhaustiveness-check` | `switch` על union חייב לכסות הכל |
| `@typescript-eslint/naming-convention` | טיפוסים ב־PascalCase; booleans עם קידומת `is`/`has`/`can`/`should` |

בנוסף נטענים: `eslint-config-next` (core-web-vitals + typescript) ו־`typescript-eslint` recommendedTypeChecked (ניתוח מול tsconfig).

#### ב. מורכבות וסגנון כללי

| כלל | סף |
|-----|-----|
| `complexity` | מקסימום **10** |
| `max-params` | מקסימום **3** פרמטרים לפונקציה |
| `no-console` | אסור `console.log` וכו׳; מותר רק `warn` / `error` |
| `unicorn/filename-case` | שמות קבצים ב־**kebab-case** |
| `import-x/no-default-export` | אין default export (עם חריגים לקבצי Next/קונפיג) |
| `react/no-array-index-key` | אסור `key={index}` |
| `better-tailwindcss/no-conflicting-classes` | מחלקות Tailwind סותרות |

#### ג. React Compiler — בלי memo ידני

אסור לייבא מ־`react` את: `useMemo`, `useCallback`, `memo`  
(הודעה: React Compiler מופעל — memo ידני רק אם יש חריג מתועד).

חריג: רכיבי shadcn תחת `shared/ui` (שם ה־API של הספק שונה).

#### ד. Cache Components — אין segment config אסור

אסור לייצא:

```ts
export const dynamic = ...
export const revalidate = ...
export const fetchCache = ...
export const runtime = ...
export const experimental_ppr = ...
```

(נאכף גם ב־ESLint וגם ב־Semgrep — שכבת הגנה כפולה.)

#### ה. עברית במחרוזות — רק ב־copy

ליטרלים / template עם תווים עבריים אסורים מחוץ ל־`src/frontend/shared/copy/**`.  
שם: מחרוזות למשתמש צריכות לשבת במקום אחד (`shared/copy` או Problem Details), לא מפוזרות בקוד.

#### ו. צבעי hex שרירותיים ב־className

ב־JSX (מחוץ ל־`shared/ui`) אסור `className` עם צבע כמו `[#fff]` / `[#RRGGBB]`.  
חובה להשתמש בטוקנים מ־`@theme`.

#### ז. `process.env` — רק דרך config

בקרוב כל `src/backend/modules`, `src/frontend/**`, `app/**`, `src/backend/core/**`  
(חוץ מ־`src/backend/core/config.ts` ומקבצי test):

אסור `process.env` ישיר. חובה לקרוא דרך `core/config`.

#### ח. גבולות שכבות (eslint-plugin-boundaries)

אלמנטי FSD/backend שמוגדרים:

| type | נתיב |
|------|------|
| `app` | `app/*` |
| `_app` | `src/frontend/_app/*` |
| `_pages` | `src/frontend/_pages/*` |
| `widgets` | `src/frontend/widgets/*` |
| `features` | `src/frontend/features/*` |
| `entities` | `src/frontend/entities/*` |
| `shared` | `src/frontend/shared/*` |
| `modules` | `src/backend/modules/*` |
| `core` | `src/backend/core/*` |

מי רשאי לייבא את מי (בקצרה):

| מ | מותר לייבא |
|---|------------|
| `app` | `_app`, `_pages`, `widgets`, `modules`, `shared` |
| `_app` | `shared`, `entities`, `features`, `widgets`, `modules`, `core` |
| `_pages` | `widgets`, `features`, `entities`, `shared`, `modules`, `core` |
| `widgets` | `features`, `entities`, `shared` |
| `features` | `entities`, `shared` |
| `entities` | `shared`, `entities` |
| `shared` | `shared` בלבד |
| `modules` | `modules`, `core` |
| `core` | `core` בלבד |

ברירת מחדל: **disallow** — כל ייבוא שלא ברשימה נכשל.

#### ט. איסורי ייבוא נוספים (no-restricted-imports)

**Frontend client / UI (לא `*.server.ts`):**

- אסור `@/modules` / `@/core` — Client לא נוגע ב־DAL ישירות.
- בחלקים רבים: ייבוא מ־`@/shared/api/generated` מותר בעיקר מ־`entities/*/api` ו־`features/*/api` (או `shared/api/client` להגדרת client). widgets / shared/ui / shared/lib / shared/copy — אסור generated ישיר.

**Backend modules (לא repository, לא tests):**

- אסור `pg` ישיר
- אסור `drizzle-orm` / `drizzle-orm/node-postgres` מחוץ ל־repository
- אסור לייבא `@/core/db/schema` מחוץ ל־repository

**Backend repository:**

- אסור לפתוח pool עם `pg` / `drizzle-orm/node-postgres`
- אסור `create-manage-client` (מיועד לסקריפטים) — חובה `getManageDb` / `getWorkDb` / UoW

#### י. מגבלת גודל קבצים במודולים

ב־`src/backend/modules/**` (לא tests): `max-lines` = **350** (בלי שורות ריקות ולי הערות).

#### יא. מה מוחרג במכוון

| אזור | הקלה |
|------|------|
| קבצי Next מיוחדים (`page.tsx`, `layout.tsx`, `route.ts`…) | default export מותר; חלק מ־restricted-syntax כבוי |
| `**/*.{test,spec}.*` | הקלות על unsafe, assertions, imports |
| `shared/copy` | מותר עברית |
| `shared/ui/sidebar.tsx` | naming-convention ו־complexity כבויים (חוזה shadcn) |
| `scripts/**`, קונפיגים JS | בלי type-checked מחמיר; `console` מותר |
| `generated/**`, `.next/**`, `coverage/**`… | ב־globalIgnores |

**TanStack Query:** נטען `pluginQuery` flat/recommended.

**Prettier + ESLint:** בסוף נטען `eslint-config-prettier` כדי לבטל כללי עיצוב שמתנגשים עם Prettier.

---

### 4.3 Steiger — `pnpm steiger`

**פקודה:** `steiger ./src/frontend`  
**הגדרה:** `steiger.config.ts` — מתחיל מ־`@feature-sliced/steiger-plugin` recommended.

**מה כבוי במכוון:**

| כלל | איפה / למה |
|-----|------------|
| `fsd/typo-in-layer-name` | כבוי גלובלית (Next + `_app`/`_pages` by design) |
| `fsd/insignificant-slice` | כבוי — רועש ב־scaffold מוקדם |
| `fsd/segments-by-purpose`, `fsd/public-api` | כבויים ב־`_app` ו־`shared` |
| `fsd/no-public-api-sidestep` | כבוי ב־`entities`/`features` — ייבוא generated מ־`*/api` הוא by design |

**מה כן נאכף:** שאר כללי FSD המומלצים של Steiger על עץ `src/frontend` (מבנה שכבות/סלייסים לפי התוסף).

---

### 4.4 knip — `pnpm knip`

**פקודה:** `knip --no-config-hints`  
**הגדרה:** `knip.config.ts`

**מה נאכף בפועל:**

- קבצים מתים (לא מחוברים ל־entry)
- ייצואי **ערכים** לא בשימוש
- תלויות ב־`package.json` שלא בשימוש (עם רשימת `ignoreDependencies`)

**מה מוחרג במכוון (`exclude`):**

- `types` / `nsTypes` / `enumMembers` / `duplicates` — טיפוסים מיוצאים נחשבים חוזה מודול ולא מפילים CI

**entries חשובים:** שורשי תהליך אמיתיים בלבד (`app/**`, scripts, e2e, tests, `modules/*/public.ts`, קונפיגים, `proxy.ts`…).  
אין סימון של כל `src/backend/**` כ־entry — כדי ש־knip **כן** ידווח על exports מתים בתוך מודולים.

**ignoreIssues:** תחת `shared/ui` מתעלמים מ־exports/types לא בשימוש (פרימיטיבי shadcn שמיוצאים מראש), אבל **קבצים** לא בשימוש עדיין מדווחים.

**ignore paths:** `generated/**`, `migrations/**/meta/**`.

---

### 4.5 `check-server-only` — `node scripts/check-server-only.mjs`

**שורשים שנסרקים:** `src/backend/core`, `src/backend/modules`

**חובה בכל קובץ `.ts` רלוונטי:**

```ts
import "server-only";
```

(או גרסת מירכאות בודדות.)

**מי מוחרג:**

- `*.test.ts` / `*.spec.ts`
- כל קובץ תחת `db/schema/`
- סיומות פטורות (CLI / helpers): `create-manage-client.ts`, `create-system-id.ts`, `argon2-params.ts`
- משטח OpenAPI codegen בלבד: `modules/<name>/schemas.ts` ו־`modules/<name>/schemas/**` (לא תחת `core/`). מייבא רק מ־`zod` ומאחים תחת אותו `schemas/`. נאכף ב־`scripts/check-server-only.mjs`.

**למה:** מונע דליפת קוד שרת ל־Client bundle של Next — הכשל קורה בבנייה במקום באג שקט.

**דוגמה:** מוסיפים `src/backend/modules/identity/tokens.ts` בלי `import "server-only"` → ה־job מדפיס את הנתיב ויוצא ב־1. קובץ שירות תחת `modules/identity/service/` בלי `server-only` גם נכשל.

---

### 4.6 cspell — `pnpm cspell:check`

**פקודה (בדיוק):**

```bash
cspell "src/frontend/**/*.{ts,tsx}" "src/backend/**/*.{ts,tsx}" "app/**/*.{ts,tsx}" "scripts/**/*.{js,mjs,ts}" --no-progress
```

**לא נסרק כאן:** למשל רוב ה־`docs/**`, SQL, yaml — רק הגלובים למעלה.

**הגדרה:** `cspell.config.yaml` — שפות `en,he`, מילוני typescript + עברית, רשימת `words` לפרויקט (mario, drizzle, authz…).

**ignorePaths:** lockfile, `.next`, coverage, generated, ועוד.

**למה:** תופס שגיאות כתיב בשמות משתנים/הודעות בקוד לפני שזה מגיע לפרודקשן.

---

## 5. Job: `semgrep`

### איך רץ ב־CI (בדיוק)

```text
image: semgrep/semgrep:1.110.0
script: semgrep scan --config .semgrep.yml --error --quiet app src scripts
allow_failure: false
```

- אין pnpm / אין cache.
- `--error` = ממצא → exit code ≠ 0.
- `--quiet` = פחות רעש בלוג.
- סורק רק: `app`, `src`, `scripts`.

### שלושת הכללים מ־`.semgrep.yml`

#### 5.1 `mario.no-process-env-outside-config` — ERROR

**דפוס:** כל שימוש ב־`process.env`.  
**מותר רק ב:** `src/backend/core/config.ts`  
**exclude נוסף:** `playwright.config.ts`, `vitest.config.ts`, `scripts/**`, `*.test.ts` / `*.spec.ts`, `generated/**`.

**למה כפילות עם ESLint?** Semgrep רץ בתמונה נפרדת בשלב lint המוקדם, בלי התקנת תלויות Node — תופס מהר גם אם משהו חמק מ־ESLint.

#### 5.2 `mario.no-segment-runtime-config` — ERROR

**דפוס regex:**  
`export const (dynamic|revalidate|fetchCache|runtime|experimental_ppr) =`

אוסר segment config שסותר Cache Components ב־Next.

#### 5.3 `mario.service-must-mention-authz` — WARNING

**איפה:** `src/backend/modules/**/service.ts`  
**חוץ מ:** `src/backend/modules/system/service.ts` (liveness/readiness ציבורי)

**דפוס:** גוף של פונקציה מיוצאת (`export function` / `export async function`)  
**חובה שבגוף הפונקציה יופיע אחד מ:** `authz` | `authorize` | `assertPermission` | `assertCan` | `requirePermission` | `requireActor` | `requireUserFromRequest`

**למה WARNING ולא ERROR בשם הכלל?** זו חומרת הדיווח ב־Semgrep. ב־CI עדיין מופעל `--error`, כך שממצא מהכלל הזה **מפיל את ה־job** כמו השאר (אין סינון `--severity`).

**דוגמה:**

```ts
// service.ts — ייכשל Semgrep
export async function deleteUser(id: string) {
  await repository.remove(id);
}

// תקין — מופיע assertPermission (או אחד מהשמות ברשימה)
export async function deleteUser(id: string, actor: Actor) {
  assertPermission(actor, "user:delete");
  await repository.remove(id);
}
```

---

## 6. Job: `typecheck` — `pnpm typecheck`

**פקודה:** `next typegen && tsc --noEmit`

1. **`next typegen`** — מחולל טיפוסי Next (נתיבים וכו׳) כדי ש־`tsc` יראה אותם.
2. **`tsc --noEmit`** — בודק טיפוסים לפי tsconfig, בלי לכתוב קבצי JS.

**מה נאכף:** כל שגיאת TypeScript בפרויקט (לפי ההגדרות ב־tsconfig) = כשל.  
**מה זה לא:** לא מריץ טסטים, לא בודק runtime, לא בודק גודל bundle.

---

## 7. Job: `test-unit` — `pnpm test-unit`

**פקודה:** `vitest run --project unit`

מ־`vitest.config.ts`, פרויקט `unit`:

| הגדרה | ערך |
|-------|-----|
| environment | `node` |
| include | `tests/unit/**/*.{test,spec}.ts` + `src/backend/core/**/*.{test,spec}.ts` + `src/backend/modules/**/*.{test,spec}.ts` |

**נאכף:** כל הטסטים האלה חייבים לעבור.  
**לא נאכף כאן:** כיסוי (coverage), טסטי UI (jsdom), טסטי integration.

Alias חשוב ב־Vitest: `server-only` מוחלף ב־mock תחת `tests/mocks/server-only.ts` כדי שאפשר יהיה לייבא מודולי שרת בבדיקות.

---

## 8. Job: `test-coverage` — `pnpm test-coverage`

**פקודה:** `vitest run --project unit --project ui --coverage`

### מה רץ

1. אותו פרויקט `unit` כמו למעלה.
2. פרויקט `ui`:
   - environment: `jsdom`
   - setup: `tests/setup-ui.ts`
   - include:  
     `src/frontend/{features,entities,shared,_pages,widgets}/**/*.{test,spec}.{ts,tsx}`

### ספי כיסוי (חובה — מפילים את ה־job)

מ־`vitest.config.ts` → `coverage.thresholds`:

| מדד | סף |
|-----|-----|
| branches | 80% |
| functions | 80% |
| lines | 80% |
| statements | 80% |

הכיסוי מחושב **רק** על `coverage.include` (לא על כל הריפו), למשל:

- `src/frontend/shared/lib/**`
- `src/frontend/features/**`, `entities/**`
- לוגיקה טהורה תחת `src/backend/modules/**/service/` (policy, hierarchy, conditions, … — רשימה מפורשת ב־`vitest.config.ts`)
- חלקים ממוקדים ב־identity / core (ids, errors, db guards/uow, security, observability, http, redis…)

יש גם `exclude` (טסטים, `index.ts`, חלק מלקוחות DB/logger וכו׳).

Provider: **v8**. Reporters: `text` + `lcov`.

### Artifacts ב־GitLab

```yaml
coverage: '/All files[^|]*\|[^|]*\s+([\d\.]+)/'  # מחלץ אחוז ל־UI של GitLab
artifacts:
  when: always
  paths: [coverage]
  expire_in: 7 days
```

גם בכשל נשמרת תיקיית `coverage/` לשבוע.

### דוגמה מורכבת

מוסיפים קובץ חדש תחת נתיב שב־`include`, בלי טסטים → הממוצע יורד → אם יורדים מתחת ל־80% באחד המדדים, Vitest יוצא עם כשל אף שכל הטסטים הקיימים «ירוקים».

---

## 9. שלב `contract` — ארבעה jobs במקביל

---

### 9.1 `api-drift` — `pnpm api-drift`

**רץ בפועל:** `pnpm openapi-drift` ואז `scripts/api-drift.mjs`.

**שלב A — `openapi-drift`:** מעתיק את `openapi.yaml`, מריץ `pnpm openapi:gen` (מ־`schemas` + `openapi/paths`), ו־`diff` מול הריפו.

**שלב B — drift של `generated/`:** מעתיק את `generated/`, מריץ `pnpm gen-api` (openapi:gen + openapi-ts), ו־`diff -ru`.

**שרשרת מקור:**

```text
modules/*/schemas + src/backend/openapi/paths
  → openapi.yaml (artifact — לא לערוך ביד)
  → shared/api/generated/ (types + sdk + Zod)
```

**מה נאכף:** אין drift בין Zod/TS ל־YAML ובין YAML ל־`generated/`.

---

### 9.2 `openapi-lint` — `pnpm openapi-lint`

**פקודה:** `spectral lint src/backend/openapi/openapi.yaml`  
**כללים:** `spectral.yaml` מרחיב `spectral:oas`, ועוד:

| כלל | חומרה |
|-----|--------|
| `operation-operationId` | error |
| `operation-description` | error |
| `operation-tags` | error |
| `operation-success-response` | error |
| `oas3-schema` | error |
| `info-description` | warn |

כל error של Spectral מפיל את ה־job.  
**למה נפרד מ־api-drift:** drift בודק סנכרון generated; Spectral בודק שה־spec עצמו תקין ומלא מספיק לחוזה טוב.

---

### 9.3 `sql-lint` — התקנת sqlfluff + `pnpm sql-lint`

**ייחודי ב־CI:** אחרי אותו pnpm setup, מתקינים:

```text
apt-get install python3-pip
pip3 install sqlfluff==3.4.2 --break-system-packages
```

אחר כך: `node scripts/sql-lint.mjs`.

#### שכבה A — בדיקות builtin (תמיד)

על כל קבצי `.sql` תחת:

- `src/backend/sql`
- `src/backend/migrations`  
  (מדלג על תיקיות בשם `meta`)

נאכף:

1. **אין** `${` בקובץ — איסור template interpolation ב־SQL שבריפו.
2. אם יש `DROP TABLE` — חייב להופיע גם `IF EXISTS` (case-insensitive).

#### שכבה B — sqlfluff

רק על SQL ידני תחת `src/backend/sql` (לא על מיגרציות שנוצרו ע״י Drizzle).

הגדרה `.sqlfluff`:

- dialect: `postgres`
- templater: `raw`
- מילות מפתח: **UPPER**
- indent: 2 רווחים
- exclude_rules: `RF01,RF02,RF03,RF04,ST06`

**התנהגות מקומית שונה מ־CI:** אם sqlfluff לא מותקן מקומית, הסקריפט מדפיס אזהרה ועובר אחרי builtin. **ב־CI sqlfluff מותקן תמיד** — אי אפשר לדלג.

אם אין בכלל קבצי `.sql` — הסקריפט מדפיס OK ויוצא 0.

---

### 9.4 `db-check`

**פקודות בזה אחר זה:**

```text
pnpm db:check:manage   →  drizzle-kit check --config=drizzle.manage.config.ts
pnpm db:check:work     →  drizzle-kit check --config=drizzle.work.config.ts
```

| | Manage | Work |
|--|--------|------|
| schema | `src/backend/core/db/schema/manage` | (מקביל ב־work config) |
| migrations out | `src/backend/migrations/manage` | `…/work` |
| `strict` / `verbose` | true | true |

**מה נאכף:** עקביות בין הגדרות הסכמה בקוד לבין מטא־דאטה/מיגרציות של Drizzle (שבירת journal / אי־התאמה → כשל).  
**מה זה לא:** לא מריץ מיגרציות על Postgres חי, לא דורש DSN תקין ב־CI לבדיקה הזו (ה־URL בקונפיג יכול להיות ריק לצורך `check` עצמו).

---

## 10. Job: `build-size` — `pnpm size`

**פקודה:** `pnpm build && size-limit --config size-limit.config.mjs`

1. **`next build`** מלא — אם הבילד נשבר, ה־job נכשל עוד לפני מדידת גודל.
2. **size-limit** על קובצי ה־JS תחת `.next/static/chunks`, בשלוש קבוצות. לכל קבוצה מגבלה משלה (gzip), וחריגה באחת מהן מכשילה את ה־job:

| קבוצה | מה נכלל | מגבלה |
|-------|---------|-------|
| `next-static-chunks` | כל ה־chunks שאינם בשתי הקבוצות הבאות | **620KB** |
| `ag-grid-chunk` | ה־chunk של AG Grid, נטען רק במסך ה־Dataset | **460KB** |
| `openlayers-chunk` | ה־chunk של המפה, נטען רק במסך ה־Dataset | **150KB** |

**למה 620KB:** הוגדל מ־500KB ל־600KB ב־J3, 23.11.2026: עורך התקן וה־Views/כללים שבדרך הם אזורי ניהול כבדים; ה־bundle המדוד אחרי J3 ≈ 463KB. הוגדל ל־620KB ב־29.12.2026 עם מסך שאילתות ה־VIEW; נמדדו 602.76KB אחרי מיזוג `feat/catalog-query-views` עם `integration/pre-dev`.

**למה 460KB ל־AG Grid:** הוגדל מ־400KB ב־28.12.2026. החבילות של AG Grid לבדן שוקלות כ־415KB עם המודולים שהטבלאות רושמות, כך שקיצור הקוד שלנו לא מספיק. נמדדו 422KB ב־`feat/multi-file-upload` ו־455KB ב־`feat/map-selection`, שמוסיף תפריט הקשר, העתקה ובורר ערכים. מודול נוסף של AG Grid צפוי לחרוג; לפני הגדלה נוספת בדקו אם אפשר לוותר על מודול.

**Artifact:**

```yaml
paths: [.next]
exclude: [.next/cache/**/*]
expire_in: 1 day
```

ה־artifact הזה הוא הקלט של `e2e`. ה־cache של Next לא נכלל — הוא לא נדרש ל־`next start`, ובלעדיו נמנעים מ־413 על העלאת artifacts.

---

## 11. Job: `e2e`

### איך רץ ב־CI (בדיוק — חשוב)

**לא** מריצים `pnpm e2e` (שעושה `pnpm build && playwright test`).  
במקום:

```text
needs:
  - job: build-size
    artifacts: true
services:
  - postgres:17-alpine (alias pg-manage)
  - imresamu/postgis:17-3.5-alpine (alias pg-work)
script:
  - pnpm migrate
  - pnpm seed-e2e
  - pnpm exec playwright install --with-deps chromium
  - pnpm exec playwright test
```

כלומר: משתמשים ב־`.next` מ־`build-size`, מרימים שני Postgres (כמו `test-integration`), מריצים מיגרציות + seed למשתמש Super Admin ל־e2e, מתקינים Chromium, ומריצים Playwright.

### משתני סביבה שמוגדרים ב־job

| משתנה | ערך ב־CI |
|-------|----------|
| `APP_URL` | `http://127.0.0.1:3005` |
| `AUTH_JWT_SECRET` | סוד CI ייעודי ל־e2e |
| `MANAGE_DATABASE_URL` | `postgres://mario:mario@pg-manage:5432/mario_manage` |
| `WORK_DATABASE_URL` | `postgres://mario:mario@pg-work:5432/mario_work` |
| `S3_*` / `MARTIN_URL` | placeholders (נדרשים ל־`loadConfig()`, לא בשימוש בניהול) |
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | משתמש Super Admin ל־Playwright (`seed-e2e`) |

`playwright.config.ts` משתמש ב־`PLAYWRIGHT_BASE_URL` / `PLAYWRIGHT_PORT` (ברירת מחדל פורט **3005**) — לא קורא את `APP_URL` ישירות. ב־CI זה מתיישר כי ברירת המחדל היא אותו פורט/כתובת. משתני ה־DB/S3/JWT עוברים ל־`next start` דרך סביבת ה־job.

### איך Playwright מוגדר

| הגדרה | ערך ב־CI |
|-------|----------|
| `testDir` | `./e2e` |
| `fullyParallel` | true (פרויקט smoke בלי auth; management אחרי setup) |
| `forbidOnly` | true (כי `CI` מוגדר) — אסור `test.only` |
| `retries` | 1 |
| reporter | list + html (`open: never`) |
| browser | Chromium (Desktop Chrome) |
| projects | `setup` (login → `e2e/.auth/user.json`) · `smoke` · `management` |
| `webServer` | `pnpm exec next start --port <port>` מול `.next` הקיים |
| `reuseExistingServer` | false |
| timeout להעלאת שרת | 120s |
| trace | `on-first-retry` |

### מה הטסטים בודקים

1. **smoke** (`e2e/home.spec.ts`): `/` בלי התחברות → `/login` + axe על דף ההתחברות.
2. **management** (אחרי `auth.setup`): Happy Path ניהול (מאגר → ספרייה → היררכיה → פרסום → View), ליבת היררכיה בעורך, axe על מסכי ניהול מרכזיים.

מקומית: infra up → `pnpm migrate` → `pnpm seed-e2e` → `pnpm e2e` (או build קיים + `pnpm exec playwright test`).

שימו לב: ה־e2e **אינו** חלק מ־`make check` / `make ci` (רק מה־job ב־CI או ידנית). הטסטים יוצרים מאגרים ושדות בשמות ייחודיים ואינם מנקים; ב־CI ה־DB נקי, ומקומית הנתונים מצטברים (למחיקה: איפוס ה־DB המקומי).

### Artifacts

```yaml
when: always
paths: [playwright-report, test-results]
expire_in: 7 days
```

גם בכשל אפשר להוריד דוח HTML / trace.

---

## 12. Job: `audit`

**פקודה:** `pnpm audit --prod --audit-level=high`

| פילטר | משמעות |
|-------|--------|
| `--prod` | רק תלויות production (לא devDependencies) |
| `--audit-level=high` | מפיל על חומרה **high** ומעלה (לא על low/moderate) |

**למה:** חוסם מיזוג כשיש פגיעות חמורה בשרשרת הריצה של האפליקציה.

---

## 13. Job: `gitleaks`

```text
image: zricethezav/gitleaks:v8.24.3
script: gitleaks detect --source . --verbose --no-git --config .gitleaks.toml
allow_failure: false
```

| דגל | משמעות |
|-----|--------|
| `--source .` | סורק את עץ העבודה |
| `--no-git` | סריקת קבצים (לא רק היסטוריית git ב־runner) |
| `--verbose` | פירוט ממצאים |
| `--config .gitleaks.toml` | הרחבת ברירת המחדל + allowlist |

**מ־`.gitleaks.toml`:**

- `useDefault = true` — כללי הזיהוי הסטנדרטיים של gitleaks.
- allowlist על נתיבים רועשים: `.pnpm-store`, `node_modules`, `.next`, `coverage`, `playwright-report`, `test-results`, `src/frontend/shared/api/generated/`.

**נאכף:** אין סודות/מפתחות/טוקנים שנראים כמו secrets בקבצים שבריפו (לפי הכללים).  
**למה `--no-git`:** ב־CI checkout לעיתים לא כולל היסטוריה מלאה; סריקת filesystem על ה־workdir הנוכחי עקבית יותר כאן.

---

## 14. מה **לא** בצינור (במכוון / עדיין)

### `test-integration` — מחובר לצינור

ה־job מוגדר ב־`.gitlab-ci.yml` (שירותים `pg-manage` / `pg-work`, DSN ב־`variables`). `scripts/test-integration.mjs` ממשיך להיכשל (exit 1) בלי שני ה־DSN — אין דילוג ירוק מזויף. המיגרציות רצות לפני הבדיקות (`pnpm migrate`), כך שה־job בודק גם הרצת כל המיגרציות על DB ריק.

**לא נבדק מקומית מול GitLab Runner:** הוא נבדק בהרצה זהה (מיגרציות + בדיקות) על שני DB חדשים וריקים מול אותם images.

### מה `pnpm ci` המקומי **לא** כולל

הסקריפט `pnpm ci` מריץ:

```text
lint → typecheck → test-coverage → api-drift → openapi-lint → sql-lint → db:check:manage/work → size
```

הוא **לא** מחליף את GitLab CI במלואו. חסרים ביחס לצינור:

- `main-from-dev`
- `semgrep`
- `test-unit` כ־job נפרד (אבל unit כן רץ בתוך `test-coverage`)
- `e2e`
- `audit`
- `gitleaks`

וגם: מקומית sqlfluff עלול להיות חסר (ראה 9.3).

### hooks מקומיים (לא CI, אבל אותם מנועים)

מ־`lefthook.yml`:

| מתי | מה |
|-----|-----|
| pre-commit | `lint-staged` → Prettier + ESLint על staged |
| pre-push | `make check` → lint + typecheck + test-coverage |
| commit-msg | commitlint |

CI נשאר רשת ביטחון למי שעקף hooks או ששינה משהו שלא עבר ב־staged.

---

## 15. התנהגות כשל בין שלבים

- אין `allow_failure: true` על אף job (על `semgrep` ו־`gitleaks` אף כתוב במפורש `allow_failure: false`).
- נכשל job בשלב מסוים → השלבים אחריו **לא רצים** (ברירת מחדל GitLab).
- דוגמה: נכשל `lint` → לא מגיעים ל־typecheck/test/…/security.
- בתוך אותו שלב (למשל ארבעת ה־contract) — jobs אחרים שעוד רצים במקביל יכולים להסתיים, אבל `build` לא יתחיל אם אחד מהם נכשל.

`interruptible: true` (ב־default): pipeline חדש על אותו MR יכול לבטל ישן באמצע.

---

## 16. מיפוי כשל → פעולה

| Job / סימפטום | מה לעשות מקומית |
|---------------|-----------------|
| כשל ב־`pnpm install --frozen-lockfile` | עדכן וקמט `pnpm-lock.yaml` |
| Prettier | `pnpm prettier:write` |
| ESLint | `pnpm eslint:check` / `pnpm eslint:fix` |
| Steiger | `pnpm steiger` |
| knip | `pnpm knip` — מחק/חבר קוד מת או עדכן knip.config בזהירות |
| server-only | הוסף `import "server-only"` או פטור מתועד בסקריפט |
| cspell | תקן איות או הוסף ל־`cspell.config.yaml` → `words` אם זה מונח לגיטימי |
| Semgrep `process.env` | העבר ל־`core/config` |
| Semgrep segment config | הסר את ה־`export const dynamic/...` |
| Semgrep authz | הוסף בדיקת הרשאה ב־`service.ts` |
| typecheck | `pnpm typecheck` |
| test-unit | `pnpm test-unit` |
| coverage / ui | `pnpm test-coverage` |
| api-drift / openapi-drift | עדכן `schemas` / paths ואז `pnpm gen-api` |
| Spectral | תקן את הרישום ב־paths/schemas ואז `pnpm openapi:gen` |
| sql-lint | תקן SQL; התקן sqlfluff מקומית כדי לשחזר את CI |
| db-check | סנכרן schema ↔ migrations (`db:generate:*` בזהירות) |
| size-limit | הקטן chunks / פצל ייבואים; אל תעלה סף בלי דיון |
| Playwright / axe | הורד artifacts; מקומית: build ואז `pnpm exec playwright test` |
| audit | שדרג תלות production פגיעה |
| gitleaks | הסר סוד; סובב מפתחות אם כבר נדחף |
| main-from-dev | MR ל־`main` רק מ־`dev` |

---

## 17. סיכום «מה בדיוק נאכף» במשפט לכל job

| Job | נאכף |
|-----|------|
| `main-from-dev` | רק `dev` → `main` ב־MR |
| `lint` | פורמט + ESLint מחמיר (טיפוסים, FSD boundaries, env, עברית, React Compiler…) + Steiger + knip + server-only + cspell |
| `semgrep` | אין `process.env` מחוץ ל־config; אין segment config אסור; use cases ב־service מזכירים authz |
| `typecheck` | `next typegen` + `tsc --noEmit` נקי |
| `test-unit` | כל טסטי Vitest בפרויקט `unit` עוברים |
| `test-coverage` | unit+ui עוברים וכיסוי ≥80% על ה־include המוגדר |
| `api-drift` | `openapi.yaml` + `generated/` ≡ תוצאת `openapi:gen` / `gen-api` |
| `openapi-lint` | Spectral error-rules על ה־spec |
| `sql-lint` | בטיחות SQL + sqlfluff 3.4.2 על SQL ידני |
| `db-check` | `drizzle-kit check` ל־manage ול־work |
| `build-size` | `next build` מצליח + gzip: קוד כללי ≤ 620KB, AG Grid ≤ 460KB, OpenLayers ≤ 150KB |
| `e2e` | Playwright על `.next` מ־build מול Postgres (migrate+seed-e2e): smoke + Happy Path ניהול / היררכיה / axe+rtl |
| `audit` | אין ממצאי high+ ב־prod deps |
| `gitleaks` | אין secrets בקבצי העבודה (עם allowlist) |

---

*עודכן מול `/.gitlab-ci.yml`, `package.json`, והגדרות הכלים בריפו. אין קישור חובה ממסמכים אחרים — זה מסמך עצמאי.*
