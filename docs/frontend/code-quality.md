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

# Mario Frontend — סטנדרטי איכות קוד ואכיפה

כללים ספציפיים לצד ה־UI: FSD, React, Query, עיצוב, נגישות ובדיקות מסך.

כללים משותפים לכל האפליקציה — ב־[`../code-quality.md`](../code-quality.md).  
מבנה השכבות — ב־[`architecture.md`](./architecture.md).

---

## תוכן עניינים

1. כלי איכות — UI
2. קבצים, ייצואים ו־FSD
3. React 19 ו־Next.js 16
4. שליפת נתונים: SSR ו־TanStack Query
5. Zustand
6. טפסים — React Hook Form + Zod
7. עיצוב — Tailwind v4 ו־shadcn
8. OpenLayers ו־Workspace
9. ביצועים
10. נגישות (a11y)
11. שגיאות במסך
12. בדיקות UI
13. סקירת MR — UI

---

## 1. כלי איכות — UI

ב־Next 16 אין `next lint`, ו־`next build` לא מריץ lint. ESLint רץ ישירות.

| כלי | איך מריצים | מה בודק |
|-----|------------|---------|
| TypeScript | `make typecheck` | טיפוסים תחת `strict` |
| ESLint | חלק מ־`make lint` (`--max-warnings=0`) | React, FSD, a11y, Tailwind, Query |
| Prettier | חלק מ־`make lint` | עיצוב + סדר מחלקות Tailwind |
| Steiger | חלק מ־`make lint` | מבנה FSD: public API, cross-imports, segments |
| knip | חלק מ־`make lint` | קבצים וייצואים מתים (לא catch-all על `src/frontend/**`) |
| Vitest | `make test-ui` | unit / component + coverage |
| size-limit | `make size` | תקציב bundle לפי נתיב |
| api-drift | `make api-drift` | `openapi.yaml` + `generated/` תואמים ל־schemas/paths |
| Playwright | `make e2e` | Happy Path + axe |

`make lint` (בצד UI) = Prettier + ESLint + Steiger + knip.

- Steiger רץ על `src/frontend` (`_app`, `_pages`, `widgets`, `features`, `entities`, `shared`). `src/backend` מחוץ לסריקה.
- בתיקיית Next `app/` נאכפים רק כללים רלוונטיים לניתוב; `page` / `layout` / `route` אינם segments של FSD.
- `eslint-plugin-boundaries` (או מקביל): ייבוא מ־`@/modules` / `@/core` מותר **רק** מ־`_pages/**`, `**/index.server.ts`, `**/*.server.ts`, וקבצי `'use server'`. אסור מכל קובץ עם `"use client"` ומ־`shared/api/client`.

טקסט משתמש בעברית בצד הלקוח — רק דרך `shared/copy` (בנוסף ל־`title` / `detail` מ־Problem Details). `[eslint no-restricted-syntax]`

---

## 2. קבצים, ייצואים ו־Feature-Sliced Design

```text
Next app/ (ניתוב) → src/_app → src/_pages → widgets → features → entities → shared
```

| שכבה | תפקיד |
|------|--------|
| Next `app/` | ניתוב בלבד — `page` / `layout` דקים שמייצאים מ־`_pages` / `_app` |
| `src/frontend/_app` | providers ומעטפת ברמת אפליקציה |
| `src/frontend/_pages` | מסך מלא — הרכבה של widgets ו־features |
| `widgets/` | בלוק UI גדול במסך או ממוחזר |
| `features/` | פעולת משתמש אחת (טופס, mutation, דיאלוג) |
| `entities/` | מודל עסקי: queries, keys, UI מצגתי |
| `shared/` | בלי ידע עסקי: ui, api, copy, map, lib |

מבנה slice:

```text
<slice>/
├── index.ts
├── index.server.ts
├── api/
├── ui/
├── model/
└── lib/
```

1. **MUST** — שם רכיב בתוך הקובץ ב־`PascalCase`. Hook בקובץ `use-xxx.ts` בשם `useXxx`. `[eslint unicorn/filename-case]`
2. **MUST** — named exports בלבד. Default export רק כש־Next דורש (`page`, `layout`, `error`, `loading`, config). `[eslint import/no-default-export]`
3. **MUST** — רכיב מיוצא אחד לקובץ. רכיבי עזר פרטיים באותו קובץ מותרים.
4. **MUST** — שכבה מייבאת רק משכבות מתחתיה. feature לא מייבא feature. ייבוא מחוץ ל־slice רק דרך `index.ts`, עם alias (`@/entities/dataset`). בלי `../../`. `[eslint boundaries]` `[steiger]`
5. **AVOID** — barrel בתוך `shared/ui`. ייבוא מ־`@/shared/ui/button`.
6. **MUST** — מודול עם `import "server-only"` נחשף דרך `index.server.ts` (או קובץ `*.server.ts`) נפרד מה־public API של הלקוח.
7. **MUST** — segments לפי הצורך: `api/` · `ui/` · `model/` · `lib/`.
8. **MUST** — היברידי מול השרת:
   - `_pages/**`, `index.server.ts`, `*.server.ts`, קבצי `'use server'` — רשאים לייבא מ־`@/modules` / `@/core` (`src/backend`); קריאה ל־DAL (`public.ts` / `service`), בלי HTTP פנימי ל־`/api`.
   - כל שאר שכבות FSD (כולל Client ב־`api/`, `shared/api/client`) — **לא** מייבאות `modules`/`core`; תקשורת HTTP רק דרך `/api` וה־client מ־OpenAPI.

---

## 3. React 19 ו־Next.js 16

React Compiler מופעל (`reactCompiler: true` ב־`next.config.ts`).  
Cache Components מופעל (`cacheComponents: true` + `partialPrefetching: true`) — מודל ה־rendering/caching הרשמי של Next 16.

1. **MUST** — בלי `useMemo` / `useCallback` / `memo` ידניים כברירת מחדל. מותר עם נימוק מדיד (Profiler) או כשספרייה דורשת ייחוס יציב (למשל OpenLayers).
2. **MUST** — render טהור, בלי מוטציה של props/state, hooks לא תחת תנאים. `[eslint react-hooks]`
3. **MUST** — אין API לא תואם ל־Compiler. בפרט: RHF רק `useWatch` (לא `watch`); TanStack Table / Virtual רק בתוך `DataTable` (עם disable מנומק ל־`useVirtualizer`).
4. **MUST** — ברירת מחדל SSR: `_pages` כ־Server Components. `"use client"` נמוך ככל האפשר — על island אינטראקטיבי בלבד.
5. **MUST** — `page.tsx` / `layout.tsx` של Next דקים: re-export מ־`_pages` / `_app`.
6. **MUST** — Async Request APIs: ב־Server Components / pages / layouts — `await params`, `await searchParams`, `await cookies()`, `await headers()`, `await draftMode()`. אין גישה סינכרונית (הוסרה ב־Next 16).
7. **MUST** — בלי `export const dynamic` / `revalidate` / `fetchCache` / `runtime` / `experimental_ppr` בנתיבי UI. תחת Cache Components אלה אסורים; דינמיות = קריאת runtime data / DB בלי cache, או עטיפה ב־`<Suspense>` (ולעתים `connection()` לפני IO סינכרוני כמו `Date.now()`).
8. **MUST** — קריאות runtime (`cookies` / `headers` / `searchParams`) לא חוסמות את כל ה־shell: הרכיב שקורא אותן (או את הילדים התלויים) עטוף ב־`<Suspense>` עם fallback — לפי מודל Cache Components.
9. **MUST** — `React.cache` = memoization **בתוך אותו request** (DAL). `'use cache'` (+ `cacheLife` / `cacheTag`) = cache מפורש של תוכן/נתונים בטוחים לשיתוף. אין לבלבל ביניהם; אין `'use cache'` על נתונים תלויי סשן/הרשאה בלי תיוג והפרדה נכונים.
10. **MAY** — `instant = false` על segment רק כ־opt-out זמני בזמן מיגרציה ל־Cache Components; לא כתחליף קבוע ל־`force-dynamic`.
11. **MUST** — אין `useEffect` לשליפת נתונים, למצב נגזר, או לתגובה לאירוע משתמש. `useEffect` לסנכרון עם מערכת חיצונית (OL, SSE, DOM) + cleanup; ערך טרי ב־listener דרך `useEffectEvent`.
12. **MUST** — `key` ברשימות = מזהה ישות יציב, לא index כשהרשימה משתנה. `[eslint react/no-array-index-key]`
13. **MUST** — לכל מקטע נתיב משמעותי: `loading.tsx` ו־`error.tsx`. אזור עצמאי (מפה, פאנל) ב־error boundary משלו.
14. **MUST** — מצב ששורד רענון / קישור משותף — ב־`searchParams` (עם `await` בשרת), לא ב־Zustand.
15. **SHOULD** — סטרים ל־island איטי: Promise מ־RSC בלי `await` → `<Suspense>` → Client עם `use(promise)` (תיעוד Next Fetching Data). לא מחליף TanStack Query אחרי אינטראקציה.
16. **SHOULD** — `type XxxProps` מעל הרכיב, עם destructuring בחתימה.
17. **AVOID** — רכיב מעל ~150 שורות או עם יותר מ־3 `useState`.

---

## 4. שליפת נתונים: SSR ו־TanStack Query

1. **MUST** — מטען ראשוני נשלף מ־`_pages` / `index.server.ts` / `api/*.server.ts` דרך DAL (`modules/*/public.ts`). אין `fetch` ל־`/api` מתוך SSR, ואין `fetch` חופשי ברכיב UI.
2. **MUST** — קריאות בצד לקוח רק דרך options מ־`shared/api/generated`, ורק מ־`entities/*/api` ו־`features/*/api`. אין ייבוא מ־`generated` מחוץ לתיקיות האלה, ואין ייבוא מ־`modules`/`core`. `[eslint no-restricted-imports]`
3. **MUST** — אחרי שינוי `modules/*/schemas` / `openapi/paths`: `make gen-api` באותו שינוי (מייצר `openapi.yaml` + טיפוסים/Zod/client). אין לערוך `openapi.yaml` או `generated/` ביד.
4. **MUST** — מסך אינטראקטיבי: hydrate / `initialData` מתוצאת SSR באותה צורת DTO כמו ה־operation — בלי בקשה כפולה ובלי DTO ידני שלישי.
5. **SHOULD** — פאנל/island איטי חד־פעמי: Promise + `use()` תחת Suspense (לא כתחליף ל־Query אחרי מוטציות).
6. **MUST** — מפתחות שאילתה רק מ־`xxxQueryKey()`. invalidation רחב לפי `_id` (למשל `byOperation`), לא מפתח ידני כמו `["datasets"]`.

```ts
export const datasetKeys = {
  detail: (id: DatasetId) => datasetsGetQueryKey({ path: { dataset_id: id } }),
  everything: () => byOperation("datasetsList", "datasetsGet", "datasetFeaturesList"),
};
```

7. **MUST** — `staleTime` ברירת מחדל ב־`query-client.ts`.
8. **MUST** — אחרי mutation מ־OpenAPI: invalidation מפורש או `setQueryData`. סיום Run (SSE) → invalidation לפי סוג משימה.
9. **MUST** — מוטציות עם SSE / Idempotency / If-Match / operation ב־OpenAPI — רק דרך REST + `generated`, לא Server Action מקביל.
10. **MAY** — Server Action דק (`'use server'`) לטופס פשוט בלי SSE ובלי צורך ב־Query לאותה פעולה; קורא לאותו DAL; מחזיר DTO מינימלי בלבד.
11. **SHOULD** — optimistic update רק לעריכות נקודתיות ב־Workspace, עם שחזור ב־`onError`.
12. **MUST** — `Idempotency-Key` / `If-Match` דרך `shared/api/client.ts` (ראו גם המסמך המשותף).
13. **MUST** — `412` במסך: דיאלוג «הנתונים השתנו» עם רענון, לא toast גנרי.
14. **MUST** — רשימות גדולות בצד לקוח: `useInfiniteQuery` + keyset.
15. **MUST** — `QueryClient` יציב; כל קלט ל־`queryFn` במפתח. `[eslint @tanstack/query]`

---

## 5. Zustand

1. **MUST** — רק מצב UI: selection, hover, פאנל, פילטר בבנייה. אין להעתיק תשובות API.
2. **MUST** — צריכה דרך selector, לא כל ה־store.
3. **MUST** — selector שמחזיר אובייקט/מערך חדש — עם `useShallow`.
4. **MUST** — Selection per Dataset = factory + Context, לא singleton גלובלי.
5. **SHOULD** — actions בתוך ה־store; בלי `setState` מבחוץ.

---

## 6. טפסים — React Hook Form + Zod

1. **MUST** — `useForm` + `zodResolver` + `@/shared/ui/form`. בלי `useState` לכל שדה.
2. **MUST** — כשהטופס תואם DTO של API: סכמת Zod ב־`model/` מייבאת/עוטפת Zod מ־`shared/api/generated` (תוצר `gen-api`). **אסור** לייבא `modules/*/schemas.ts` ללקוח (שובר FSD / `server-only`).
3. **MUST** — שדות UI-only שלא בחוזה: הרחבה ב־`model/` מעל הסכמה שנוצרה — לא שכפול ידני של שדות ה־DTO.
4. **MUST** — `422` → `setError` לפי `errors[]` ב־Problem Details.
5. **MUST** — כפתור שליחה מושבת ב־`isSubmitting`; פעולה הרסנית דרך `ConfirmDialog`.
6. **MUST** — ערך ב־render רק עם `useWatch`, לא `watch()`.

---

## 7. עיצוב — Tailwind v4 ו־shadcn

ממשק RTL מלא. tokens ב־`@theme`. shadcn/ui על Radix ב־`shared/ui`.

1. **MUST** — מחלקות מותנות רק ב־`cn()`.
2. **MUST** — בלי arbitrary / צבעי פלטה גולמיים מחוץ ל־tokens (חריג ב־`shared/ui` רק עם disable מנומק).
3. **MUST** — utilities לוגיים בלבד; `rtl:` רק בלי חלופה לוגית.
4. **MUST** — variants ב־`cva` + `VariantProps`; הצרכן לא משנה צבעים ב־`className`.
5. **SHOULD** — `className` אחרון ב־`cn()` להתאמות layout.
6. **MUST** — ייבוא UI רק מ־`@/shared/ui/*`; בלי Radix ישיר מחוץ ל־`shared/ui`; בלי ספריית UI נוספת.
7. **MUST** — אייקונים מ־`lucide-react`; כיווני עם `rtl:rotate-180`.
8. **MUST** — `style={}` רק לערכים דינמיים.
9. **MUST** — סדר מחלקות מ־`prettier-plugin-tailwindcss`.

---

## 8. OpenLayers ו־Workspace

1. **MUST** — `Map` פעם ל־mount ב־`useRef`; cleanup עם `map.setTarget(undefined)`.
2. **MUST** — שכבות/sources/interactions ב־refs; עדכון OL מתורגם מ־React state, בלי יצירת מפה מחדש.
3. **MUST** — listeners עם `unByKey` ב־cleanup; ערך טרי ב־`useEffectEvent`.
4. **MUST** — `Style` מ־cache; לא `Style` חדש לכל feature בכל frame.
5. **MUST** — מפה ב־`dynamic(..., { ssr: false })`.
6. **MUST** — כתובות tiles רק דרך `shared/map`.

---

## 9. ביצועים

1. **MUST** — כל טבלה דרך `DataTable` (וירטואליזציית שורות ועמודות); בלי `@tanstack/react-table` מחוץ לו.
2. **MUST** — OpenLayers / workflow-builder / FilterBuilder ב־`dynamic()`.
3. **MUST** — תקציב bundle ב־`size-limit.config.mjs`; חריגה נכשלת ב־CI.
4. **MUST** — `Intl.*` / regex כבדים ברמת מודול, לא ב־render.

---

## 10. נגישות (a11y)

1. **MUST** — אינטראקציה ב־`button` / `a` / `shared/ui` — בלי `div onClick`.
2. **MUST** — כל פעולה מהמקלדת; `focus-visible:`; דיאלוגים לא עוקפים focus trap של Radix.
3. **MUST** — `label` לכל שדה; `aria-label` מכפתור־אייקון מ־`shared/copy`.
4. **MUST** — סטטוס לא בצבע בלבד.
5. **SHOULD** — הודעות דינמיות עם `aria-live`.
6. **MUST** — Happy Path עובר axe (WCAG 2.2 A/AA) בלי הפרות.

---

## 11. שגיאות במסך

1. **MUST** — שגיאת API כ־`Problem` מ־`shared/api/client.ts`; הודעה מ־`shared/copy` לפי `type`, אחרת `title`.
2. **MUST** — שאילתת Client: Skeleton / ErrorState+retry / EmptyState. SSR מספק תוכן ראשוני; מצבי Client לרענון ואינטראקציה.
3. **MUST** — בשגיאה לא צפויה: `trace_id` שניתן להעתיק.

---

## 12. בדיקות UI

כללי בדיקה רוחביים — במסמך המשותף. כאן רק מה שספציפי ל־UI:

| אזור | כלי | מה |
|------|-----|-----|
| `_pages` / `widgets` / `features` / `entities` | Vitest + Testing Library + MSW | hooks, טפסים, מצבי שגיאה |
| `shared/ui`, `shared/lib` | Vitest | התנהגות |
| Happy Path | Playwright + axe | E2E + נגישות |
| OpenAPI | `make api-drift` | generated תואם |

1. **MUST** — שאילתות במסך: `getByRole` / `getByLabelText`; אינטראקציה ב־`userEvent`; `data-testid` רק בלי חלופה סמנטית.
2. **MUST** — MSW על בסיס טיפוסי OpenAPI; אין לדמות hooks של Query.
3. **MUST** — Server Components אסינכרוניים מכוסים ב־Playwright, לא ב־Vitest.
4. **AVOID** — snapshot של רכיבים.

### כיסוי (UI)

| אזור | סף |
|------|-----|
| `features` / `entities` | 80% branches |
| `shared/lib` | 80% branches |

---

## 13. סקירת MR — UI

בנוסף למינימום המשותף:

| נושא | שאלה |
|------|------|
| היברידי | האם SSR → DAL, Client → OpenAPI; Server Action רק כחריג מותר |
| Zod | האם טופס DTO נשען על Zod מ־`generated`, לא על `modules` |
| גבולות | האם `"use client"` / `client.ts` מייבאים בטעות `modules`/`core` |
| Cache Components | האם אין `dynamic`/`runtime`; runtime APIs תחת Suspense; `React.cache` מול `'use cache'` נכון |
| Async APIs | האם `await` ל־`params` / `searchParams` / `cookies` / `headers` |
| Hydrate / stream | `initialData` למסך אינטראקטיבי; Promise+`use()` רק ל־island חד־פעמי |
| FSD | public API / Steiger / בלי cross-import בין features |

</div>
