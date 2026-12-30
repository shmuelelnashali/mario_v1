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

# Mario Backend — סטנדרטי איכות קוד ואכיפה

כללים ספציפיים לצד השרת: Modular Monolith, Route Handlers, SQL-first, Authz, Runs ובדיקות אינטגרציה.

כללים משותפים לכל האפליקציה — ב־[`../code-quality.md`](../code-quality.md).  
ארכיטקטורה — ב־[`architecture.md`](./architecture.md).

---

## תוכן עניינים

1. כלי איכות — שרת
2. TypeScript שרת ו־`server-only`
3. גבולות שכבות (Modular Monolith)
4. Route Handlers (Next.js 16 + Cache Components)
5. ולידציה בשרת
6. OpenAPI, תיעוד endpoint ו־Scalar
7. Authz ואבטחה
8. גישת נתונים — Drizzle + SQL-first (cubes)
9. Runs, SSE ופעולות ארוכות
10. Config ו־Observability
11. בדיקות שרת
12. סקירת MR — שרת
13. תיעוד תיקיות (`README.md`)

---

## 1. כלי איכות — שרת

| כלי | איך מריצים | מה בודק |
|-----|------------|---------|
| TypeScript | `make typecheck` | `strict` על `src/backend/core`, `src/backend/modules`, `app/api` |
| ESLint | חלק מ־`make lint` | ייבואים, גבולות שכבות, `no-floating-promises` |
| Prettier | חלק מ־`make lint` | עיצוב |
| knip | חלק מ־`make lint` | קבצים וייצואים מתים (entries = app/scripts/tests/`modules/*/public.ts` בלבד — לא כל `src/backend/**`) |
| Vitest (unit) | `make test-unit` | לוגיקה טהורה תחת `service/`, helpers ב־`core`, service עם fakes |
| Integration | `make test-integration` | שני ה־PGs (± Oracle) |
| api-drift / contract | `make api-drift` | OpenAPI / snapshot תואם |
| OpenAPI lint (Spectral או מקביל) | חלק מ־CI / `make lint` | שלמות תיעוד לכל operation |
| SQL lint (כשמופעל) | CI | `sql/` (sqlfluff) + safety על `migrations/` |

`make check` = lint + typecheck + unit (חובה לפני push). CI מוסיף integration + contract + OpenAPI lint + סריקות אבטחה.

אכיפת גבולות: `eslint-plugin-boundaries` על `app/api` → `modules` → `core`. Steiger / FSD לא חלים על `core` / `modules`.

זמנים ב־UTC עם timezone בכל שכבות השרת; המרה לזמן מקומי רק בתצוגה.  
מזהי מערכת דרך `core/ids` בלבד (ULID / `PREFIX-ULID`); מזהים מוקלדים (`DatasetId` ≠ `CatalogId`).  
שמות פיזיים ב־SQL — לפי `core/physical` ומיגרציות.

---

## 2. TypeScript שרת ו־`server-only`

1. **MUST** — כל מודול תחת `src/backend/core` ו־`src/backend/modules` מסומן `import "server-only"` (או מיובא רק ממודול שכבר מסומן כך), **חוץ מ:**
   - `core/db/schema/**` — הגדרות טבלאות טהורות ל־drizzle-kit / CLI;
   - `core/db/create-manage-client.ts` — factory לסקריפטי `tsx` (בלי Next bundler);
   - `modules/<name>/schemas.ts` ו־`modules/<name>/schemas/**` — משטח codegen ל־OpenAPI (בלי `server-only`). מייבא רק מ־`zod` ומאחים תחת אותו `schemas/` (enums של API נמצאים כאן, לא ב־`actions.ts` נפרד). נאכף ב־`scripts/check-server-only.mjs`.
2. **MUST** — סודות, DSNs, מפתחות וגישת DB/S3/Oracle בזמן ריצת האפליקציה רק במודולי `server-only` (`getManageDb` / UoW). סקריפטי CLI משתמשים ב־`createManageScriptClient` + אותה schema.
3. **MUST** — מצבי דומיין כ־discriminated union עם `switch` ממצה.

---

## 3. גבולות שכבות (Modular Monolith)

```text
app/api (Route Handlers)     ─┐
_pages / *.server.ts (RSC)    ─┼─►  modules (DAL)  →  core
'use server' (Server Actions) ─┘
```

| שכבה | אחריות |
|------|--------|
| `app/api/**/route.ts` | HTTP ללקוח חי / SSE / אינטגרציות |
| `_pages` / `*.server.ts` | SSR — קריאה ל־DAL (לא HTTP פנימי) |
| `'use server'` | Server Action דק — חריג לטופס פשוט; אותה DAL |
| `modules/<name>/` | **DAL + use cases**: authz, DTO מינימלי, טרנזקציה |
| `core/` | תשתית; לא מייבא `modules` |
| `sql/` | נוסחאות קוביות / פונקציות DB |

```text
modules/<name>/
├── public.ts         # DAL חיצוני: RSC / Actions / מודולים אחרים; קריאות קריאה ב־React.cache
├── router.ts         # או router/ + index.ts
├── schemas.ts        # או schemas/ + index.ts — Zod + enums (מקור ל־openapi:gen; בלי server-only)
├── service.ts        # או service/ + index.ts — use cases + לוגיקה טהורה
├── repository.ts     # או repository/ + index.ts
├── errors.ts         # רק אם יש DomainError של המודול
├── README.md         # אופציונלי (מומלץ) — סקירה קצרה בעברית (תפקיד, מקום בשרשרת, אילוצים)
└── tests/            # טסטי יחידה של המודול
```

כשצריך **יותר מקובץ אחד** באותה שכבה — לא מפזרים `*-service.ts` בשורש המודול. יוצרים תיקייה:

```text
modules/<name>/
├── service/
│   ├── auth.ts
│   ├── users.ts
│   ├── teams.ts
│   ├── policy.ts     # לוגיקה טהורה (בלי IO) — לא domain.ts בשורש
│   └── index.ts      # barrel לייצוא ל־router / public
├── repository/       # אותו כלל: יותר מקובץ אחד → תיקייה + index.ts
│   ├── users.ts
│   ├── sessions.ts
│   └── index.ts
├── tests/            # משקף את מבנה המודול
│   ├── router.test.ts
│   └── service/
│       └── policy.test.ts
└── …
```

1. **MUST** — כניסות ל־`modules`: `app/api`, גשר SSR, ו־Server Actions דקים בלבד; אחר כך `modules` → `core`; `core` לא מייבא `modules`.
2. **MUST** — `app/api/**` מייבא רק מ־`@/modules/...` — **לא** מ־`@/core` ישירות (eslint boundaries).
3. **MUST** — מודול↔מודול רק דרך `public.ts`.
4. **MUST** — `public.ts` הוא משטח ה־DAL ל־RSC/Actions: מחזיר DTO מינימלי תואם חוזה OpenAPI (לא רשומת DB גולמית); קריאות **קריאה** מיוצאות עטופות ב־`React.cache` (memoization בתוך אותו request).
5. **MUST** — לוגיקה טהורה בלי IO (DB / Next / S3 / Oracle) חיה תחת `service/` — לא כקובץ/שם שורש נפרד (`domain.ts`, `actions.ts`, וכו').
6. **MUST** — `router` דק: עוטף ב־`routeHandler`, ולידציה → service → `jsonResponse` / זריקת `DomainError`. RSC / Server Action לא עוברים דרך `router` — קוראים ל־`public.ts` / `service` עם אותם DTOs.
7. **MUST** — שכבת ה־service בודקת הרשאות לכל use case וקובעת UoW — גם מ־RSC וגם מ־Server Action.
8. **MUST** — שכבת ה־repository ניגשת ל־DB בלבד; commit רק דרך UoW של ה־service.
9. **MUST** — קובץ בודד תחת `modules/**` עד **350** שורות (בלי שורות ריקות/הערות; `max-lines`). חריגה → פיצול לפי תחום use-case.
10. **MUST** — פיצול: אם יותר מקובץ אחד באותה שכבה → תיקייה + `index.ts`. **אסור** לזרוק כמה `*-service.ts` בשורש המודול. אותו כלל ל־`repository/` / `schemas/` / `router/`. **אסור** שם שורש חדש מחוץ לשלד.
11. **MUST** — Oracle / Schema Sync / S3 / Redis רק דרך עטיפות `core` (`getRedisClient` / `assertRateLimit` — לא לקוח Redis ישיר ב־modules).
12. **MUST** — DDL דינמי ל־staging רק ב־`core/physical`; DDL ל־Oracle רק דרך Schema Sync.
13. **MUST** — טסטי יחידה של מודול נמצאים רק תחת `modules/<name>/tests/`, בנתיב שמשקף את קובץ המקור (`service/x.ts` → `tests/service/x.test.ts`). לא ליד קובץ המקור. טסט שדורש DB אמיתי או חוצה מודולים — ב־`tests/integration`. `[eslint no-restricted-syntax]`

---

## 4. Route Handlers (Next.js 16 + Cache Components)

בפרויקט מופעלים `cacheComponents: true` ו־`partialPrefetching: true` ב־`next.config.ts` (מודל Next 16 הרשמי). תחת Cache Components **אין** לייצא `dynamic` / `revalidate` / `fetchCache` / `runtime` — כולל `dynamic = "force-dynamic"` ו־`runtime = "nodejs"`. ה־runtime הוא Node כברירת מחדל של Cache Components.

1. **MUST** — `app/api/.../route.ts` עם מתודות HTTP על Web Request/Response או NextRequest/NextResponse.
2. **MUST** — `await` ל־`params` (וב־pages/layouts גם ל־`searchParams`, ו־`await cookies()` / `await headers()` / `await draftMode()` כשמשתמשים בהם). ב־Next 16 הגישה הסינכרונית הוסרה.
3. **MUST** — בלי `export const dynamic` / `revalidate` / `fetchCache` / `runtime` ב־Route Handlers ובנתיבי UI. נתונים חיים / auth רצים ב־request time כברירת מחדל; cache מפורש רק עם `'use cache'` (+ `cacheLife` / `cacheTag` לפי הצורך) בפונקציית עזר — לא על ה־`GET` עצמו.
4. **MUST** — handler דק ב־`app/api`; לוגיקה ב־service.
5. **MUST — HTTP envelope:** כל Route Handler רגיל (JSON) עובר `routeHandler` מ־`core/http/handler` **בתוך** `modules/*/router.ts` (context + `trace_id` + מיפוי שגיאות). הצלחה דרך `jsonResponse`; שגיאות נזרקות — לא `Response.json(problem)` ידני ב־router.
6. **MUST** — Server Components / גשר SSR / Server Actions לא קוראים ל־Route Handlers ב־HTTP פנימי — קריאה ל־DAL (`public.ts`). פירוט FSD — במסמך הפרונט.
7. **MUST** — מוטציות שדורשות SSE, `Idempotency-Key`, `If-Match`, או שכבר מתועדות ב־OpenAPI ללקוח חי — נשארות ב־Route Handlers; לא מוחלפות ב־Server Action מקביל.
8. **MAY** — Server Action דק (`'use server'`) לטופס פשוט בלי SSE/OpenAPI-client; דלגציה ל־`service` / `public.ts` בלבד; החזרת DTO מינימלי.
9. **MUST** — `Cache-Control: public` רק לתשובות בטוחות לכולם.
10. **MUST** — מגבלות גוף, content-type ו־timeouts לנתיבים רגישים.
11. **MUST** — `/api/health` מול `/api/ready` נפרדים.
12. **AVOID** — `'use cache'` על תשובות תלויות סשן / הרשאות / נתונים אישיים. רוב ה־API המאומת נשאר דינמי (קריאת DB/auth בלי cache directive).

```ts
// app/api/.../route.ts — modules only
import { datasetRouter } from "@/modules/datasets/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ datasetId: string }> },
) {
  const { datasetId } = await ctx.params;
  return datasetRouter.get(request, datasetId);
}

// modules/datasets/router.ts
import { jsonResponse, routeHandler } from "@/core/http/handler";

export const datasetRouter = {
  get(request: Request, datasetId: string) {
    return routeHandler(request, async () =>
      jsonResponse(await getDataset(datasetId)),
    );
  },
};
```

---

## 5. ולידציה בשרת

1. **MUST** — כל קלט חיצוני עובר Zod מ־`schemas` לפני ה־service.
2. **MUST** — גוף JSON ב־Route Handlers: `parseJsonBody` / `parseWithSchema` מ־`core/http/validate` — לא `request.json()` + בדיקות ידניות כשיש schema.
3. **MUST** — סכמות ה־API ב־`modules/*/schemas` הן מקור החוזה בשרת; `pnpm openapi:gen` בונה את `openapi.yaml`; `pnpm gen-api` מייצר ללקוח טיפוסים **וגם Zod** תחת `shared/api/generated/` (טפסים ב־FSD בלי לייבא `modules`). אין לערוך `openapi.yaml` ידנית.
4. **MUST** — drift נכשל ב־CI אם OpenAPI / generated (כולל Zod) לא תואמים.
5. **MUST** — שגיאות דומיין יורשות `DomainError` (או תת־מחלקות ב־`core/errors` / `modules/*/errors.ts`) עם `code` / `status` / `title`; המיפוי ל־Problem Details הוא מרכזי (`toProblemResponse` דרך `routeHandler`) — בלי stack trace ללקוח.
6. **MUST** — Selection מהלקוח מקומפל ל־`WHERE` רק דרך `core/query`.

(חוזי `Idempotency-Key` / `If-Match` / keyset / Problem Details — במסמך המשותף.)

---

## 6. OpenAPI, תיעוד endpoint ו־Scalar

1. **MUST** — לכל Route Handler ציבורי / פנימי מתועד יש operation מלא ב־OpenAPI. אין endpoint בלי רשומה ב־spec.
2. **MUST** — לכל operation: `operationId`, `summary`, `description`, `tags`, פרמטרים עם schemas, request body כשיש, ו־responses להצלחה ולשגיאות הרלוונטיות (כולל Problem Details ל־`4xx`/`5xx` הצפויים).
3. **MUST** — פעולות ארוכות (SSE / Run): מתועדים `run_id`, אירועי progress, ו־Polling המקביל.
4. **MUST** — שינוי route או schema מתעדכן ב־`schemas` / `openapi/paths` באותו שינוי ואז `pnpm gen-api`; `openapi-drift` + `api-drift` + Spectral נכשלים על חוסר סנכרון או תיעוד.
5. **MUST** — תצוגת התיעוד האנושית היא **Scalar** (למשל `app/docs/api`), שטוענת את אותו spec. Scalar לא משנה את החוזה.
6. **MUST** — ב־production תצוגת Scalar מאחורי auth פנימי או כבויה; ב־dev/staging זמינה לצוות.

---

## 7. Authz ואבטחה

1. **MUST** — אימות והרשאה בכל use case ב־service; לא להסתמך על `proxy.ts` בלבד.
2. **MUST** — JWT קצר־חיים: זהות + `token_version` בלבד; הרשאות מה־DB.
3. **MUST** — Refresh אטום, hashed, rotation; reuse → פסילת שרשרת.
4. **MUST** — cookies: `HttpOnly` + `Secure` + `SameSite=Strict`.
5. **MUST** — סיסמאות רק ב־`core/security` (Argon2id או מקביל מאושר).
6. **MUST** — הרשאות פרטניות חיות על **Team Membership** ונאכפות עם שיוך צוות→מאגר בכל פעולה רלוונטית: `action` על החברות בצוות T **ורק** למאגרים של T. אין particular על User שדבוק לכל הצוותים.
7. **MUST** — העלאות: גודל, magic bytes, checksum, quotas. יעד: מפתח S3 פנימי דרך `core/storage`. **v1:** temp disk (`UPLOAD_TEMP_DIR`) מותר עד חיבור S3 — לתעד ב־MR.
8. **MUST** — `/api/internal/authz/tile` אחרי authz; Martin לא חשוף ישירות.
9. **MUST** — בלי סודות/tokens/PII מיותר בלוגים; Audit לאירועים רגישים.
10. **SHOULD** — `assertRateLimit` על auth, העלאה ופעולות כבדות (לפני העבודה היקרה).  
    - **Auth (login/refresh):** מפתח IP לפי `TRUSTED_PROXY_HOPS` (לוקחים מהימין ב־XFF — לא leftmost שניתן לזייף) + bucket לפי hash אימייל ב־login. כש־Redis נופל: `redisFailure: "memory"` — **אסור** fail-open על auth.  
    - נתיבים אחרים: ברירת מחדל `degraded` ב־`core` (לא מונה כפול ידני ב־module).

---

## 8. גישת נתונים — Drizzle + SQL-first (cubes)

**אין מסלול מקביל ל־Drizzle.** כל גישה לטבלאות מובנות (כולל scripts) היא Drizzle. `pg` הוא רק ה־driver מתחת ל־`drizzle-orm/node-postgres` ב־`core/db` — לא שכבת גישה נפרדת.

1. **MUST** — DB לטבלאות מובנות רק דרך `core/db` (Drizzle) + UoW (`withManageUow` / `withWorkUow`).
2. **MUST** — סכמה ב־`core/db/schema/{manage,work}` בלבד; שינוי → `pnpm db:generate:*` → review SQL → `pnpm migrate`. אסור SQL ידני מקביל / runner ישן / תיקיות legacy.
3. **MUST** — repository רשאי לייבא `drizzle-orm` (operators) + schema מ־`@/core/db`; service/router/public לא מייבאים `pg`, `Pool`, או טבלאות schema ישירות.
4. **MUST** — scripts שכותבים/קוראים טבלאות (seed וכו') משתמשים ב־`createManageScriptClient` (או מקביל work) + אותה schema — לא `new Pool` / `client.query` מחוץ ל־`core/db`.
5. **MUST** — bind params / Drizzle query API בלבד; identifiers דינמיים רק ב־`core/physical`.
6. **MUST** — עיבוד כבד על staging כ־SQL על work PG — לא לולאות שורה ב־TS בהיקפים גדולים.
7. **MUST** — קוביות תחת `sql/cubes/<cube_id>/` דרך `core/sql` עם גרסה (לא Drizzle schema).
8. **MUST** — DML ל־Oracle ב־batches אידמפוטנטיים; DDL מבנה רק Schema Sync.
9. **MUST** — מיגרציות: `migrations/manage`, `migrations/work` (פלט drizzle-kit בלבד; שני configs).
10. **AVOID** — טרנזקציות ארוכות שתוקעות pool.
11. **SHOULD** — PgBouncer מול ה־PGs מחוץ ל־dev בודד.
12. **MUST** — Pool/Drizzle client כ־singleton עם `globalThis` ב־dev (מניעת דליפת חיבורים תחת HMR של Next).

---

## 9. Runs, SSE ופעולות ארוכות

1. **MUST** — פעולה ארוכה יוצרת Run ומחזירה `run_id` מיד.
2. **MUST** — מחזור חיי הביצוע אינו תלוי בחיבור SSE; ביטול ב־`cancel_requested`.
3. **MUST** — SSE עם `ReadableStream`, `request.signal`, heartbeats, ומניעת buffering מאחורי proxy.
4. **MUST** — progress נשמר על Run; כל instance משרת לפי `run_id`.
5. **MUST** — Polling כ־fallback.
6. **MUST** — timeouts ב־config (statement + HTTP/SSE).
7. **MUST** — Pipeline בודק ביטול בין שלבי קוביה.

---

## 10. Config ו־Observability

1. **MUST** — DSNs והגדרות רגישות ב־`core/config` מ־env; חסר = fail fast; בלי `process.env` ישיר ב־modules (רק דרך helpers ב־`config`, למשל `loadRedisUrl`).
2. **MUST — Logging:** לוגים רק דרך `logger` מ־`@/core` / `core/observability` (pino). **AVOID** — `console.log` / `console.info` / `console.debug` ב־`src/backend` ו־`app/api`.
3. **MUST** — לוג מובנה: אובייקט שדות ראשון + הודעה באנגלית; בלי סיסמאות / tokens / cookies (redact ב־core — לא לעקוף במחרוזות).
4. **MUST** — `trace_id` מגיע מ־AsyncLocalStorage אוטומטית תחת `routeHandler` / `withRequestContext` (+ כותרת `x-trace-id`). לא להמציא מזהה בקשה מקביל. אחרי אימות: **SHOULD** — `bindRequestUser(userId)`.
5. **MUST** — `trace_id` ב־Problem Details בשגיאה לא צפויה (דרך `toProblemResponse`).
6. **SHOULD** — OpenTelemetry על API + SQL + µsvc.
7. **MUST** — מדדים: latency/errors של `/api`, Runs, SQL timeouts, publish, pools.
8. **MUST** — כשל Redis = לפי מדיניות הנתיב: cache/כללי → degraded; **auth rate-limit → memory, לא fail-open**.

---

## 11. בדיקות שרת

כללי בדיקה רוחביים — במסמך המשותף. כאן רק מה שספציפי לשרת:

| שכבה | כלי | מה |
|------|-----|-----|
| unit | Vitest | לוגיקה טהורה תחת `service/`, `core` helpers, service עם fakes |
| integration | Vitest + DB | שני PGs; SQL קוביות/ולידציה; tile authz; Oracle לפי סביבה |
| contract | snapshot / OpenAPI | `make api-drift` + שלמות תיעוד |

1. **MUST** — integration לא מדמה SQL של קוביות קריטיות — רצה מול work PG אמיתי (או container ב־CI).
2. **MUST** — שינוי חוזה API מתעדכן ב־`schemas` / `openapi/paths` באותו שינוי, ואז `pnpm gen-api` (מייצר `openapi.yaml` + `generated/`).
3. **MUST** — טסטי יחידה של מודול נמצאים רק תחת `modules/<name>/tests/`, בנתיב שמשקף את קובץ המקור (`service/x.ts` → `tests/service/x.test.ts`). לא ליד קובץ המקור. טסט שדורש DB אמיתי או חוצה מודולים — ב־`tests/integration`. טסטים של `core` נשארים ליד הקוד.

### כיסוי (שרת)

| אזור | סף |
|------|-----|
| לוגיקה טהורה תחת `service/` (policy, hierarchy, conditions, …) | 80% branches |
| `core` (ids, query, problems, security helpers) | 80% branches |

---

## 12. סקירת MR — שרת

בנוסף למינימום המשותף:

| נושא | שאלה |
|------|------|
| גבולות | האם לוגיקה זלגה ל־`route.ts` או ל־`core` עסקי |
| DAL | האם RSC/Action דרך `public.ts`; DTO מינימלי; קריאות קריאה ב־`React.cache` |
| SSR | האם מטען ראשוני לא עושה HTTP פנימי ל־`/api` |
| Cache Components | האם אין `dynamic` / `revalidate` / `fetchCache` / `runtime`; cache רק ב־`'use cache'` כשמתאים |
| Actions | האם אין Server Action מקביל ל־endpoint OpenAPI/SSE/Idempotency |
| Authz | האם כל use case חדש בודק הרשאה (גם מ־RSC / Action) |
| גודל קובץ | האם `service`/`repository` חרגו מ־350 שורות בלי פיצול לתיקייה? |
| SQL | identifier מהלקוח? לולאת JS במקום SQL-first? |
| אידמפוטנטיות | Run / Commit / batch בטוחים ל־retry |
| Run lifecycle | האם הביצוע תלוי ב־SSE בטעות |
| OpenAPI | האם לכל endpoint חדש/משתנה יש תיעוד מלא ב־spec (Scalar משקף) |
| תשתית | סודות, cache ציבורי, העלאה, tiles |

---

## 13. תיעוד תיקיות (`README.md`)

1. **SHOULD** — לכל מודול (`src/backend/modules/<name>/`) ולכל תיקיית תחום ב־`core/` (`src/backend/core/<area>/`) יש `README.md` קצר בעברית (~20–50 שורות).
2. מבנה מומלץ:
   - `## תפקיד` — משפט–שלושה: איזו בעיה עסקית או תשתיתית התיקייה פותרת.
   - `## מקום בשרשרת` — מי קורא לזה (`app/api`, RSC, מודולים אחרים) ומה זה צורך (DB, Redis, S3, מודולים אחרים).
   - `## החלטות ואילוצים` (אופציונלי) — רק אינווריאנטים, trade-offs או אילוצים חיצוניים שלא ברורים מקריאה מהירה של הקוד.
3. **AVOID** — רשימת קבצים או פונקציות בתוך ה־`README.md` (מתיישנת מהר וחוזרת על הקוד).
4. זו קונבנציה ל־CR ולעבודת צוות — **לא** חסימת CI (`check-module-shape` מתיר `README.md` בשורש מודול ולא מחייב אותו).

</div>
