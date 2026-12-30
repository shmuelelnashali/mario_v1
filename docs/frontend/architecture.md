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

# Mario Frontend — ארכיטקטורה

החלטות מבניות לצד ה־UI באפליקציית Mario: גבולות מול השרת, סטאק, שכבות FSD, מבנה תיקיות, זרימת נתונים, סשן, ביצועים ובדיקות.

מסמך זה מתאר את **ארכיטקטורת ה־UI** באפליקציית Mario (Next.js). צד השרת — ב־[`docs/backend/architecture.md`](../backend/architecture.md).

---

## תוכן עניינים

1. גבולות מול השרת
2. טכנולוגיות
3. שכבות קוד (Feature-Sliced Design)
4. מבנה תיקיות
5. נתונים
6. סשן ושגיאות
7. Bundle וביצועים
8. בדיקות
9. פקודות

---

## 1. גבולות מול השרת

שני מסלולי נתונים באפליקציה המאוחדת, בתוספת MVT למפה. פעולות ארוכות (ייבוא, קוביות, ולידציה, פרסום) רצות בצד השרת כ־**Run**; הלקוח עוקב אחרי התקדמות ומרענן נתונים בסיום.

| מסלול | יעד | שימוש |
|-------|-----|--------|
| RSC → DAL (`modules`) | `public.ts` / `service` | מטען ראשוני ב־SSR — בלי HTTP פנימי; קריאות קריאה עטופות ב־`React.cache` |
| REST / JSON / SSE | Route Handlers ב־`/api` | **ברירת מחדל** ללקוח חי: טבלה, עריכה, אישורים, SSE/Runs, Idempotency / If-Match |
| Server Action דק | `'use server'` → אותו DAL | רק טופס פשוט בלי SSE / בלי חוזה OpenAPI נדרש ללקוח (ראו §5) |
| MVT | Martin (אחרי nginx `auth_request`) | מפת Workspace |

```text
UI
 ├── Server Components (_pages / *.server.ts)
 │      └──► modules/public (DAL)  +  React.cache לקריאות
 ├── Client Components
 │      ├──► /api  (OpenAPI client — ברירת מחדל למוטציות ו־Query)
 │      └──► Server Action דק (חריג — טופס פשוט בלבד)
 └── MVT ──► (proxy + auth_request) ──► Martin ──► work PG
```

FSD נשמר ללקוח: `"use client"` ו־`shared/api/client` לא מייבאים מ־`modules`/`core`. גשר השרת (`_pages`, `index.server.ts`, `*.server.ts`, קבצי `'use server'`) כן — עם בידוד שרת.

ב־Workspace, **Selection** מחבר מפה, טבלה ופאנלים. זה store factory per Dataset ב־`widgets/workspace` (Context) — לא singleton גלובלי ולא entity.

---

## 2. טכנולוגיות

| רכיב | טכנולוגיה | הערה |
|------|-----------|------|
| Framework | Next.js 16 (App Router) + React 19 | `reactCompiler`, `cacheComponents`, `partialPrefetching` ב־`next.config.ts` |
| שפה | TypeScript (`strict`) | מינימום TS 5.1 (דרישת Next 16); `strict` בכל הפרויקט; אין `any` בלי הצדקה נקודתית |
| Runtime | Node.js ≥ 20.9 | דרישת Next 16; מעוגן ב־`engines` ב־`package.json` |
| Bundler | Turbopack | ברירת מחדל ב־`next dev` / `next build` (Next 16) |
| מנהל חבילות | pnpm | lockfile נעול ב־CI (`--frozen-lockfile`) |
| Data fetching | Cache Components + RSC + `React.cache` + TanStack Query v5 | shell סטטי + stream דינמי; DAL בשרת; Query ללקוח חי; אופציונלי Promise+`use()` / `'use cache'` |
| API client | `@hey-api/openapi-ts` | טיפוסים, Zod לטפסים, client ו־query/mutation options → `shared/api/generated/` |
| מצב UI בצד לקוח | Zustand | selection, panels, hover; Selection = factory per Dataset ב־Workspace |
| טפסים | React Hook Form + Zod | schema ב־`model/` — **מ־Zod שנוצר מ־OpenAPI** כשהטופס תואם DTO (לא מ־`modules`) |
| עיצוב | Tailwind CSS v4 | tokens ב־`@theme` ב־`globals.css`, CSS-first |
| רכיבי UI | shadcn/ui על Radix | קוד בבעלות הפרויקט ב־`shared/ui`; variants דרך `cva` ו־`cn()` |
| טבלה | TanStack Table + TanStack Virtual | רק דרך `DataTable` הגנרי (וירטואליזציית שורות ועמודות) |
| מפה | OpenLayers | נטען ב־`dynamic(..., { ssr: false })` מתוך Client Component |
| Tiles | MVT דרך Martin | אחרי nginx `auth_request` |
| משוב | sonner | toasts |
| אייקונים | lucide-react | אייקון כיווני עם `rtl:rotate-180` |
| Layout | react-resizable-panels | פיצול מפה / טבלה ב־Workspace |
| פקודות | cmdk | command palette / קיצורי דרך |
| איכות | ESLint, Steiger, knip, Vitest, Playwright, size-limit | lint, typecheck, coverage, size-limit, e2e |

**RTL:** ממשק בעברית. `dir="rtl"` ו־`lang="he"` בשורש, Radix `DirectionProvider`. ב־Tailwind רק utilities לוגיים (`ms-*`, `pe-*`, `start-*`, `text-start`); `rtl:` רק כשאין חלופה לוגית.

רכיבי UI בסיסיים והרכבות גנריות חיים ב־`shared/ui` (shadcn על Radix). רכיב חדש מתווסף שם דרך ה־CLI של shadcn או באותו סגנון. בשאר האפליקציה מייבאים מ־`@/shared/ui/...`, לא מ־`@radix-ui/*`.

---

## 3. שכבות קוד (Feature-Sliced Design)

קוד ה־UI מאורגן לפי FSD. סדר השכבות (מלמעלה למטה):

```text
Next app/ (ניתוב בלבד)
  → src/_app
  → src/_pages
  → src/widgets
  → src/features
  → src/entities
  → src/shared
```

כל שכבה מייבאת רק משכבות מתחתיה — לא להפך, ולא הצידה. feature אחד לא מייבא feature אחר; אם שני features צריכים לעבוד יחד — מי שמרכיב אותם הוא **page** (או widget שמרכיב אזור במסך).

**למה `_app` ו־`_pages`:** שמות השכבות `app` / `pages` מתנגשים עם תיקיות Next. לפי מדריך FSD ל־Next — prefix (`_app`, `_pages`). תיקיית Next `app/` נשארת לניתוב בלבד.

ייבוא מ־slice רק דרך ה־`index.ts` שלו, עם alias `@/…`. אכיפה: `eslint-plugin-boundaries` ו־Steiger.

**Entity שצריך entity אחר.** Slice לא מייבא slice אחר מאותה שכבה, כולל ב־`entities`. כשישויות מתייחסות זו לזו (Dataset↔Catalog) — ה־entity הנצרך חושף טיפוס דרך נתיב `@x` (למשל `entities/catalog/@x/dataset.ts`). תלות כבדה יותר מטיפוס עוברת ל־feature או ל־page/widget.

### הפרדה מול צד השרת

| אזור | תפקיד |
|------|--------|
| `app/**` (UI routes) + `src/{_app,_pages,widgets,features,entities,shared}` | UI — FSD |
| `app/api/**` + `src/{core,modules}` + `sql/` | צד שרת — ראו מסמך הבקאנד |

**היברידי (FSD + DAL של Next):**

| מי | רשאי לייבא `@/modules` / `@/core` (`src/backend`) | איך |
|----|----------------------------------------|-----|
| `_pages/**`, `**/index.server.ts`, `**/*.server.ts`, קבצי `'use server'` | כן | קריאה ל־DAL (`public.ts` / `service`) — לא HTTP פנימי ל־`/api` |
| `"use client"`, שאר FSD בלי `.server`, `shared/api/client` | לא | `/api` דרך OpenAPI → `generated`; טפסי Zod מ־`generated` (לא מ־`modules`) |

טיפוסים: Client מ־OpenAPI/`generated`. SSR מ־חזרת ה־DAL / `z.infer` של `modules/*/schemas`. טפסי Client — Zod מ־`generated` (אותו חוזה). בלי DTO ידני שלישי.

### מה כל שכבה עושה

**Next `app/` — ניתוב בלבד.**
`page.tsx` / `layout.tsx` דקים: מייבאים ומציגים page מ־`_pages` (או layout מ־`_app` / widget של מעטפת). בלי לוגיקה עסקית, טפסים או קריאות API. דוגמה:

```tsx
// app/(app)/datasets/[datasetId]/workspace/page.tsx
export { WorkspacePage as default } from "@/_pages/workspace";
```

**`src/_app/` — עניינים ברמת האפליקציה.**
Providers (QueryClient, DirectionProvider, Tooltip, Toaster), סגנונות גלובליים שמחוברים ל־entry, קונפיגורציית מעטפת ברמת אפליקציה. שכבה בלי slices עסקיים — segments ישירות (למשל `providers`, `styles`).

**`src/_pages/` — מסך מלא.**
Page = מסך / route אחת מהזווית העסקית. מרכיב widgets ו־features; כאן חיה הרכבת המסך (גם אם אינה ממוחזרת). דוגמה: `_pages/workspace` מרכיב את בלוקי ה־Workspace. כ־Server Component הוא שואב מטען ראשוני בקריאה ישירה ל־`modules` (או דרך `index.server.ts` של ה־slice).

**`src/widgets/` — בלוק UI גדול.**
Widget הוא אזור עצמאי במסך, עדיף כשממוחזר או כשהמסך מורכב מכמה בלוקים גדולים נפרדים (מעטפת, מפת Workspace, טבלת Workspace, עורך workflow). **לא** מחליף page: מסך שלם חד־פעמי שייך ל־`_pages`.

**`src/features/` — דבר אחד שהמשתמש *עושה*.**
תרחיש עם התחלה וסוף: התחברות, העלאה, שליחה לאישור, הרצת קוביה. UI + קריאת שרת. לא כל כפתור במסך חייב feature — עדיף feature כשיש reuse או ערך מוצר ברור שכדאי למצוא במהירות בעץ.

**`src/entities/` — ישויות עסקיות שחוזרות במסכים.**
Dataset, Catalog, Run, User וכו'. טיפוסים, query keys, hooks, תצוגות קטנות. לא תהליך משתמש מלא.

**`src/shared/` — תשתית בלי דומיין עסקי.**
UI kit, API client, טקסטים, עזרי מפה, `cn()`. קוד שמזכיר Catalog / Dataset / אישור — לא כאן. שמות segments לפי **מטרה** (`ui`, `api`, `lib`, `config`, `map`) — לא לפי מהות טכנית (`hooks`, `components`, `types`).

### כלל אצבע לבחירת שכבה

| סוג הקוד | שכבה |
|----------|------|
| קובץ ניתוב של Next (`page` / `layout`) | `app/` (דק) |
| Provider / סגנון / כניסה ברמת כל האפליקציה | `_app/` |
| מסך שלם (גם בלי reuse) | `_pages/` |
| בלוק UI גדול במסך או ממוחזר בין מסכים | `widgets/` |
| פעולת משתמש (UI + תוצאה בשרת) | `features/` |
| מודל / משיכה / תצוגה של ישות עסקית חוזרת | `entities/` |
| תשתית בלי ידע על דומיין Mario | `shared/` |

### מבנה תיקיות בתוך slice

כל slice ב־`_pages` / `widgets` / `features` / `entities` בנוי אותו דבר:

```text
<slice>/
├── index.ts          # מה מותר לייבא מבחוץ — רק מכאן
├── index.server.ts   # Public API ל־server-only — כאן מותר ייבוא מ־modules
├── api/              # Client: query keys / mutations מ־OpenAPI; *.server.ts: קריאות ל־modules
├── ui/               # רכיבים
├── model/            # מצב מקומי, zod לטפסים (נגזר מ־OpenAPI כשאפשר), טיפוסים
└── lib/              # עזרים פנימיים ל־slice
```

### Server Components ו־Client Components

**ברירת מחדל: Server Components + Cache Components.** `_pages` הם Server Components. Next מפרידר shell סטטי ומזרים תוכן דינמי. הם שואבים נתונים דרך DAL (`public.ts`, קריאות ב־`React.cache` ל־dedupe בתוך request) ומעבירים לילדים: `initialData` ל־Query במסך אינטראקטיבי, או Promise ל־`use()` תחת Suspense ב־island איטי. קבצי Next ב־`app/` נשארים דקים ומייצאים את ה־page.

**Async Request APIs (Next 16):** `params`, `searchParams`, `cookies()`, `headers()`, `draftMode()` — תמיד עם `await`. אין ייצוא `dynamic` / `revalidate` / `fetchCache` / `runtime` בנתיבים.

**Client Component** (`"use client"`) רק כשיש צורך בדפדפן:

| צורך | דוגמאות |
|------|---------|
| ספרייה בלי SSR | OpenLayers (`dynamic(..., { ssr: false })` מתוך Client Component) |
| מצב UI חי / סנכרון אזורים | Selection, hover, פאנלים ב־Workspace |
| טבלה אינטראקטיבית כבדה | `DataTable` עם וירטואליזציה ו־infinite scroll |
| זרם התקדמות | SSE / Polling של Run |
| קלט עשיר אחרי טעינה | טפסים, עריכה עם If-Match, command palette |

מבנה טיפוסי למסך: Server Page מרכיב shell + נתונים ראשוניים; בתוכו Client islands לאינטראקציה. `"use client"` בשורש ה־island — לא על כל העץ ולא על ה־layout של Next כברירת מחדל.

**`proxy.ts` (Next.js 16):** מחליף את `middleware.ts`. קובץ בשורש ליד `app/`; הייצוא הוא `proxy` (לא `middleware`). רץ על Node בלבד (לא Edge). Gate אופטימי לפי cookie/`exp` (בלי verify) + silent refresh מאוחד per-token דרך `POST /api/auth/refresh` כש־access חסר/פג ו־refresh קיים. לא שכבת הרשאה יחידה — `(app)/layout` ו־DAL מאמתים. Matcher ממוקד; זוכרים ש־proxy רץ גם על prefetch (לכן refresh חייב single-flight).

---

## 4. מבנה תיקיות

### 4.1 שורש האפליקציה (דגש UI)

השורש דק (Next + כלי פיתוח). **כל ה־UI** תחת `src/frontend/`.  
צד השרת (`core`, `modules`, SQL, migrations, OpenAPI) — רק תחת `src/backend/` (מסמך הבקאנד).

```text
./
├── package.json
├── next.config.ts
├── tsconfig.json                 # @/* → src/frontend/* ; @/core|modules → src/backend/*
├── proxy.ts                      # Next 16 — ליד app/
├── app/                          # ניתוב בלבד
│   ├── globals.css
│   ├── layout.tsx                # providers מ־@/_app
│   ├── (auth)/login/page.tsx
│   ├── (app)/…/page.tsx
│   └── api/                      # Route Handlers — מסמך בקאנד
├── e2e/
└── src/
    ├── frontend/                 # FSD בלבד
    │   ├── _app/                 # §4.2
    │   ├── _pages/               # §4.3
    │   ├── widgets/              # §4.4
    │   ├── features/             # §4.5
    │   ├── entities/             # §4.6
    │   └── shared/               # §4.7 (כולל api/generated)
    └── backend/                  # לא FSD — ראו docs/backend
```

### 4.2 `src/frontend/_app` — רמת אפליקציה

```text
_app/
├── providers/                    # QueryClient, DirectionProvider, Tooltip, Toaster
└── index.ts
```

`app/layout.tsx` מרנדר את ה־providers מכאן. `app/globals.css` נטען מה־layout של Next (tokens של Tailwind ליד App Router).

### 4.3 `src/frontend/_pages` — מסכים

כל slice = מסך. `app/.../page.tsx` מייצא אותו בלבד.

```text
_pages/
├── login/
├── home/
├── catalogs-list/
├── catalog-layout/                # מעטפת מאגר (לשוניות)
├── catalog-details/                # לשונית «פרטי מאגר»
├── catalog-tables/
├── catalog-fields/                 # «ניהול שדות» / עורך תקן
├── catalog-views/                  # רשימת שאילתות VIEW ונתוני השאילתא
├── admin-field-library/          # ספריית שדות גלובלית
├── admin-rules/                  # ספריית כללים
├── admin-users/                  # משתמשים, צוותים והרשאות
├── datasets/                     # מסך «קבצים»: רשימת Datasets והעלאה
├── dataset-workspace/            # Dataset: טבלאות גלם/העשרה ומפה
└── api-docs/
# מתוכנן (לא בריפו עדיין): workspace, approvals, runs, audit
```

### 4.4 `src/frontend/widgets` — בלוקים גדולים

```text
widgets/
├── app-shell/                    # תפריט, כותרת, מעטפת (app)/layout
├── catalog-shell/                  # לשוניות מאגר
├── synced-grids/                 # גרידים מסונכרנים של גלם והעשרה
└── feature-map/                  # מפת הישויות של Dataset
# מתוכנן: workspace/, approvals-inbox/, catalog-data-view/, workflow-builder/
```

### 4.5 `src/frontend/features` — פעולות משתמש

```text
features/
├── auth/
├── create-catalog/
├── manage-catalog/                 # עריכה / ארכוב מאגר
├── manage-catalog-table/           # טבלאות יעד
├── edit-catalog-standard/         # עורך תקן חי (שדות, ערכים, עץ, כללים)
├── manage-field-library/         # ספריית שדות גלובלית
├── manage-rules/                 # ספריית כללים (בדיקות וטרנספורמציות מילוי)
├── manage-catalog-views/           # יצירה, עריכה, בחירת גרסה ומחיקת גרסה של שאילתות VIEW של המאגר
├── manage-users/                 # יצירה / עריכת משתמש אדמין (+ particular)
├── manage-teams/                 # יצירה / עריכה / מחיקת צוות (SA)
├── manage-team-catalogs/           # שיוך / הסרת מאגר לצוות (SA)
├── upload-dataset/               # העלאת קובץ (ידנית / API)
├── delete-dataset/
├── select-dataset-rows/          # בחירת שורות בגריד ההעשרה
├── system-status/
└── theme-toggle/
# מתוכנן: workspace flows, …
```

### 4.6 `src/frontend/entities` — ישויות עסקיות

```text
entities/
├── catalog/
├── dataset/                      # שורות, עמודות, ישויות ובחירה
├── run/                          # מעקב אחרי הרצות
├── session/                      # me / authz helpers ל־UI
├── standard/                     # fields, values/nodes, rules/links, views, HierarchyPreview
├── system/
├── team/                         # צוותים, חברים, מאגרים מקושרים
└── user/                         # רשימת משתמשים אדמין + מוטציות
# מתוכנן: feature, commit, workflow, publish-approval
```

רכיב עם ידע עסקי (למשל `RunStatusBadge`) חי ב־`entities/*/ui`, לא ב־`shared`.

### 4.7 `src/frontend/shared` — תשתית

```text
shared/
├── ui/                           # primitives + הרכבות גנריות — בלי barrel
│   ├── button.tsx  input.tsx  textarea.tsx  label.tsx  native-select.tsx  select.tsx  switch.tsx
│   ├── dialog.tsx  alert-dialog.tsx  sheet.tsx  dropdown-menu.tsx  tooltip.tsx
│   ├── tabs.tsx  badge.tsx  card.tsx  separator.tsx  skeleton.tsx  avatar.tsx
│   ├── form.tsx  sidebar.tsx  breadcrumb.tsx  collapsible.tsx  sonner.tsx
│   ├── empty-state.tsx  error-state.tsx  confirm-dialog.tsx
│   ├── page-skeleton.tsx  route-error.tsx  brand-logo.tsx  login-redirect.tsx
│   ├── direction.tsx
│   ├── conditions-editor/        # Filter DSL UI לקישורי כללים
│   └── data-table/               # טבלה גנרית (header/row/toolbar)
├── api/
│   ├── generated/                # types + client + Zod מ־OpenAPI — לא לערוך ידנית
│   ├── client.ts
│   ├── session-fetch.ts
│   ├── unwrap.ts  problem.ts  apply-problem-to-form.ts  invalidate-on-stale.ts
│   └── index.ts
├── copy/                         # טקסט משתמש בעברית
└── lib/
    ├── utils.ts                  # cn()
    ├── field-key.ts  login-href.ts  safe-next-path.ts  use-mobile.ts
    ├── auth/                     # JWT cookie / silent refresh / gate
    └── conditions/               # Filter DSL v1
# מתוכנן: theme/, map/, query/, filter-builder/, tree-view/, …
```

---

## 5. נתונים

### חוזה API

צד השרת מפרסם חוזה HTTP מ־`modules/*/schemas` + רישום paths ב־`src/backend/openapi/` → `pnpm openapi:gen` כותב `openapi.yaml` → `pnpm gen-api` מייצר ל־`shared/api/generated/` **טיפוסים, client ו־Zod לטפסים**. SSR וה־DAL משתמשים ב־`schemas` / `public.ts` ישירות. אין עריכה ידנית של `openapi.yaml` או `generated/`, ואין DTO ידני שכבר קיים בחוזה.

### Cache Components, DAL, וזרימת SSR

ב־`next.config.ts`: `cacheComponents: true` ו־`partialPrefetching: true` (חובה לציין את שניהם לפי תיעוד Next 16). שליפת נתונים דינמית כברירת מחדל; cache רק במפורש עם `'use cache'`.

בבקאנד, `modules/*/public.ts` (+ `service`) הוא ה־**Data Access Layer**: authz, DTO מינימלי תואם OpenAPI, בלי סודות ללקוח. קריאות **קריאה** ש־RSC צורך מיוצאות מ־`public.ts` עטופות ב־`React.cache` (memoization **בתוך אותו request** — לפי תיעוד Next ל־DAL/ORM). זה לא מחליף `'use cache'`.

| מנגנון | תפקיד |
|--------|--------|
| `React.cache` | dedupe של אותה קריאת DAL בתוך request אחד |
| `'use cache'` + `cacheLife` / `cacheTag` | cache מפורש של תוכן/נתונים שניתן לשתף בין בקשות — לא לנתוני סשן גולמיים |
| `<Suspense>` | עוטף חלקים שתלויים ב־runtime data כדי לא לחסום את ה־shell |
| TanStack Query | מקור אמת בצד **לקוח** אחרי אינטראקציה / רענון |

**בשרת (SSR):** `_pages` / `index.server.ts` / `api/*.server.ts` קוראים ל־DAL ישירות. אין `fetch` ל־`/api` מתוך אותו process. ערבוב DAL (SSR) + HTTP OpenAPI (Client) הוא מכוון: Next ממליץ על גישה אחת כברירת מחדל, אבל באפליקציית Workspace עם חוזה OpenAPI/SSE נשמרים שני המסלולים עם גבול ברור.

**סטרים ל־Client island (Promise + `use()`):** כשחלק מהמסך איטי ואפשר להציג shell מיד — ה־Server Component מתחיל את ה־Promise בלי `await`, מעביר לילד Client בתוך `<Suspense>`, והילד קורא `use(promise)`. מתאים לנתונים חד־פעמיים בפאנל. אחרי שהמשתמש מתחיל אינטראקציה/רענון — TanStack Query הוא מקור האמת בצד לקוח.

**Hydrate ל־Query:** למסכים אינטראקטיביים (טבלה, Workspace) — מעבירים תוצאת SSR כ־`initialData` / hydrate (אותו DTO כמו ה־operation).

### TanStack Query (לקוח חי)

רענון אחרי מוטציות, infinite scroll / keyset, מעקב Run, cache חי. Hook מ־`entities/*/api` או `features/*/api` על options מ־`generated`; בקשה דרך `shared/api/client.ts`. אין ייבוא מ־`modules`/`core`; אין ייבוא מ־`generated` מחוץ לתיקיות `api/`.

- מפתחות רק מ־`xxxQueryKey()`; invalidation לפי `_id`.
- רשימות גדולות: `useInfiniteQuery` + keyset.
- אחרי mutation — invalidation או `setQueryData`; סיום Run לפי סוג משימה.
- `412` → דיאלוג קונפליקט; Run/Commit → `Idempotency-Key`.

### מוטציות: REST מול Server Actions

| מקרה | מסלול |
|------|--------|
| Workspace, Runs/SSE, Idempotency, If-Match, כל operation שכבר ב־OpenAPI | **REST** + mutation מ־`generated` |
| טופס פשוט, progressive enhancement, בלי SSE ובלי צורך ב־Query client לאותה פעולה | **Server Action** דק ב־`'use server'` שקורא לאותו DAL; לא משכפל לוגיקה ולא מחליף endpoint קיים ב־OpenAPI |

Server Action חי בקובץ שרת (לא ב־`"use client"`), נשאר בגבול FSD של גשר השרת, ומחזיר רק DTO בטוח ללקוח.

### Zustand

משמש רק ל־UI: selection (ב־Workspace), hover, מצב פאנל, פילטר בבנייה. לא מעתיקים אליו תשובות API. מצב שצריך לשרוד רענון או קישור משותף — ב־`searchParams`.

### טפסים

`useForm` + `zodResolver` + `@/shared/ui/form`. כשהטופס תואם DTO של API — ה־schema ב־`model/` מייבא/עוטף **Zod מ־`shared/api/generated`** (תוצר `gen-api`), לא מ־`modules/*/schemas.ts`. הרחבות UI-only (שדות מקומיים) ב־`model/` מעל הבסיס שנוצר. `422` → `setError` לפי Problem Details.

### Workspace

```text
_pages/workspace          # המסך — מרכיב את הבלוקים
widgets/workspace
├── map/                  # OpenLayers על MVT; highlight לפי Selection
├── table/                # DataTable (infinite / keyset)
├── panels/
├── workflow-bar/
└── model/                # Selection Context
```

אובייקט ה־`Map` ושכבות OL ב־refs, לא ב־React state. מאזינים עם `unByKey` ב־cleanup. כתובות tiles רק ב־`shared/map`. כל טבלה דרך `DataTable`.

פעולה ארוכה:

```text
POST /api/… → run_id
  → SSE (ברירת מחדל) / Polling (fallback)
  → בסיום: invalidation + רענון מפה/טבלה
```

---

## 6. סשן ושגיאות

| נושא | איך |
|------|-----|
| Tokens | cookies מסוג `HttpOnly` — קוד JS לא רואה אותם |
| Refresh | ב־`401`, `shared/api` מרענן פעם אחת ומנסה שוב; בקשות מקבילות באותו טאב מאוחדות (mutex). ב־`proxy.ts` — אותו רעיון per refresh-token (prefetch/ניווט מקבילי). 401 על refresh → ניקוי cookies; 429/5xx/רשת → לא מוחקים. סנכרון בין טאבים — טרם |
| Guard | `(app)/layout` (`requirePageUser`) ו־`proxy.ts` (`export function proxy`) מפנים למסך התחברות; silent refresh כש־access חסר/פג ו־refresh קיים — הרשאה אמיתית ב־DAL/service. `next` אחרי login רק דרך `safeNextPath` / `resolveSafeNextUrl` |
| שגיאת API | `Problem` מ־`client.ts`; הודעה מ־`shared/copy` לפי `type`, אחרת `title` |
| מצבי טעינה | SSR מספק תוכן ראשוני; ב־Client — Skeleton / ErrorState עם retry / EmptyState לפי הצורך |
| שגיאה לא צפויה | `trace_id` שניתן להעתיק |

---

## 7. Bundle וביצועים

| כלל | פירוט |
|------|--------|
| React Compiler | בלי `useMemo` / `useCallback` ידניים כברירת מחדל |
| Cache Components | בלי `force-dynamic` / `runtime` segment; Suspense ל־runtime data; `'use cache'` רק לנתונים בטוחים לשיתוף |
| Lazy load | OpenLayers, workflow-builder, FilterBuilder ב־`dynamic()` |
| טבלאות | רק `DataTable` עם וירטואליזציה |
| Budget | `size-limit` לפי נתיב; חריגה נכשלת ב־CI |
| Formatters | `Intl.*` / regex כבדים ברמת מודול, לא ב־render |

---

## 8. בדיקות

| שכבה | כלי | מה |
|------|-----|-----|
| `_pages` / `widgets` / `features` / `entities` / `shared` | Vitest + Testing Library + MSW | hooks, טפסים, מצבי שגיאה |
| Happy Path | Playwright + axe | מקצה לקצה + WCAG |
| חוזה API | `make api-drift` | `openapi.yaml` + `generated/` תואמים ל־`schemas` / paths |
| מבנה FSD | Steiger + eslint boundaries | שכבות ו־public API |
| קוד מת | knip | קבצים וייצואים מתים (entries אמיתיים; ראו `knip.config.ts`) |

---

## 9. פקודות

| פקודה | מה |
|--------|-----|
| `make gen-api` | `openapi:gen` + טיפוסים/client/Zod ל־`shared/api/generated/` |
| `make lint` | Prettier, ESLint, Steiger, knip |
| `make typecheck` | `tsc --noEmit` |
| `make test-ui` | Vitest עם coverage |
| `make size` | `next build` ואז size-limit |
| `make e2e` | Playwright מול סטאק שכבר רץ |
| `pnpm dev` | שרת פיתוח |

</div>
