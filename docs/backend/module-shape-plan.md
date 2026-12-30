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

# תוכנית: צורת מודול בקאנד

> **עדכון:** מאז השלמת התוכנית, טסטים של מודול נמצאים תחת `modules/<name>/tests/` ולא ליד הקוד. הכלל המחייב: [`code-quality.md`](./code-quality.md) §3.

**ענף:** `refactor/module-shape`  
**סטטוס:** **הושלם** — כל המודולים בצורת היעד; פטורי `contract`/`actions` הוסרו; שער `pnpm check` ירוק  
**מטרה:** שלד אחיד לכל מודול ב־`src/backend/modules`. בלי `contract`, בלי `domain` כמשבצת חובה, בלי שמות שורש מומצאים.

מסמך זה הוא רשומת המיגרציה. המסמכים הנורמטיביים (`architecture.md` §19.3, `code-quality.md`, `.claude/rules`, וכו') מתארים את **היעד** שכבר מיושם בקוד.

---

## 1. מה אמור להיות בשורש מודול

רק אלה — קובץ או תיקייה באותו שם:

```text
modules/<name>/
├── public.ts          # DAL: RSC / מודולים אחרים. קריאות קריאה ב־React.cache
├── router.ts          # או router/ + index.ts — HTTP דק, בלי לוגיקה
├── schemas.ts         # או schemas/ + index.ts — Zod + enums ל־OpenAPI
├── service.ts         # או service/ + index.ts — use-cases + לוגיקה טהורה
├── repository.ts      # או repository/ + index.ts — DB בלבד
└── errors.ts          # רק אם יש DomainError אמיתי של המודול
```

**תיקייה במקום קובץ** — כשעוברים ~350 שורות (הכלל הקיים). לא מפזרים `*-service.ts` בשורש.

**שם חדש בשורש המודול** — אסור. פיצול פנימי רק תחת אחת התיקיות למעלה.

`errors.ts` **לא** חובה. אם אין מחלקת שגיאה — אין קובץ. קבוע `MODULE_ID` שלא נצרך מחוץ ל־`public` נמחק.

---

## 2. כללי שכבות (אחרי השינוי)

| שכבה | כן | לא |
|------|----|----|
| `router` | `routeHandler`, parse body, `jsonResponse`, cookies | לוגיקה עסקית, DB |
| `schemas` | Zod, enums של API, `z.infer` | `server-only`, DB, Next |
| `service` | use-case, authz, UoW, מיפוי DTO, אלגוריתמים טהורים | SQL גולמי מחוץ ל־repository |
| `repository` | שאילתות Drizzle | authz, HTTP, Zod של API |
| `public` | חתימות יציבות למודולים / RSC | ייבוא ממודול אחר שלא דרך ה־`public` שלו |
| `errors` | `DomainError` של המודול | קבועי id לקישוט |

לוגיקה טהורה (בלי DB / Next / S3) חיה **תחת `service/`**, לא בשורש בשם `domain.ts`. קובץ טהור אפשר לבדוק ב־unit בלי מוקים של DB — זה הכלל, לא שם הקובץ.

---

## 3. `contract` → `schemas` (אילוץ OpenAPI)

היום Zod חי ב־`contract.ts` **בלי** `server-only`, ו־`schemas.ts` הוא re-export עם `server-only`. הסיבה: `pnpm openapi:gen` הוא CLI ב־Node; `import "server-only"` זורק מחוץ ל־Next.

**החלטה:** קובץ אחד (או תיקייה אחת). התוכן עובר ל־`schemas`. `contract.ts` נמחק.

איך הגנרטור ממשיך לעבוד:

1. `schemas.ts` וכל `schemas/**/*.ts` **בלי** `server-only`.
2. `scripts/check-server-only.mjs` פוטר את הנתיבים האלה במקום `contract.ts` / `actions.ts`.
3. ייבוא מותר ב־schemas: רק `zod` ואחים תחת אותו `schemas/` (לא מודולים אחרים, לא `service`).
4. Runtime (`router` / `service` / `public`) מייבא מ־`./schemas` ישירות.
5. הלקוח עדיין אסור לייבא `modules` (FSD / ESLint). אין צורך בקובץ עטיפה שני.

`actions.ts` (enums ל־OpenAPI) נבלע לתוך `schemas`.

אחרי ההחלפה: `openapi:gen` + `register-components.ts` + `openapi/paths/*` מייבאים מ־`@/modules/<name>/schemas` (או תת־קובץ). `make gen-api` באותו שינוי אם ה־YAML משתנה — בפועל הסכמות זהות, drift אמור להישאר ירוק.

---

## 4. תשתית משותפת לפני המודולים

שלב 0 — פעם אחת, לא לכל מודול:

1. **`parseIfMatchRowVersion`** מועתק ב־`catalogs/domain.ts` וב־`standards/domain.ts`. שייך ל־HTTP. מעבירים ל־`core/http` (קובץ חדש, למשל `if-match.ts`) עם הטסטים. המודולים קוראים ל־core.
2. **`check-server-only.mjs`** + **`gen-openapi.ts`** — פטור/`source` עוברים מ־`contract.ts`/`actions.ts` ל־`schemas` (המסמכים והכללים כבר מעודכנים).
3. **Vitest coverage:** היום `include` על `**/domain.ts`. אחרי המעבר — רשימה מפורשת של קבצי service טהורים (identity policy, hierarchy, conditions, catalog, …) במקום שם קסם.

לא פותחים מודול לפני ששלב 0 ירוק מספיק ל־codegen (הסקריפט חייב לעבוד מהמודול הראשון).

### סטטוס שלב 0

| פריט | מצב | מה נעשה |
|------|-----|---------|
| `parseIfMatchRowVersion` | בוצע | `core/http/if-match.ts` + `if-match.test.ts`; catalog/standards מייבאים מ־core; כפילות הוסרה מ־`domain.ts`; `standards/public` ממשיך לייצא את אותה חתימה (re-export מ־core) |
| `check-server-only.mjs` | בוצע (סגירה בשלב 10) | פטור ל־`schemas.ts` / `schemas/**` + בדיקת ייבואים (`zod` + אחים); פטורי `contract*` / `actions.ts` הוסרו בשלב 10 |
| `gen-openapi.ts` / `document.ts` | בוצע | הערות מקור → `schemas` (לא `contract.ts`) |
| Vitest coverage | בוצע | במקום `**/domain.ts` — רשימה מפורשת של קבצי `domain.ts` הקיימים + `identity/rate-limit-key.ts`; תתעדכן בכל מודול כשעוברים ל־`service/` |
| פתיחת מודולים | מאושר לתכנון; ביצוע מודול־מודול אחרי אישור | שלב 0 ירוק; ממשיכים לפי §5א |
| אימות מקומי | בוצע | `pnpm typecheck`, `pnpm lint`, `pnpm test-coverage` (סף 80%+), טסטי if-match/domain, `openapi:gen` יציב (רק שורת מקור ב־banner). `api-drift` המלא דורש `diff` יוניקס — ב־CI לינוקס; מקומית ב־Windows יש רעש CRLF על `generated/` אם מריצים `gen-api` — לא לכלול בשינוי |

---

## 5. איך עובדים מלמעלה

סדר מכוון: קטן → גדול, כדי לייצב את הכלל לפני `standards` / `identity`.

| שלב | מה | סטטוס | למה כך |
|-----|-----|--------|--------|
| 0 | תשתית (סעיף 4) | **בוצע** | בלי זה כל מודול נשבר ב־CI |
| 1 | `system` | **בוצע** | 4 קבצי שורש מיותרים, בלי תלויות פנימיות |
| 2 | `processing` | **בוצע** | `catalog` + `contract` קטנים |
| 3 | `runs` | **בוצע** | אין `schemas.ts` בכלל — מיישרים |
| 4 | `catalogs` | **בוצע** | `conditions` + `domain` דק |
| 5 | `datasets` | **בוצע** | `domain` דק + README זמני נשאר |
| 6 | `validation` | **בוצע** | כמעט כבר בצורת היעד · **יוחלף במודול `rules` (27.12.2026)** |
| 7 | `suggestions` | **בוצע** | כמו validation + `service/runs/` · **יוחלף במודול `rules` (27.12.2026)** |
| 8 | `identity` | **בוצע** | השורשים הכי מבלבלים (`auth/`, `authz/`, `actions`, `domain`) |
| 9 | `standards` | **בוצע** | הכי גדול: 3 חוזים, hierarchy, snapshot, 3 ראוטרים |
| 10 | docs + rules + knip + `pnpm check` | **בוצע** | סגירת מעגל |

כל מודול בנפרד (קומיט אחד או שניים למודול): העברת קבצים → תיקון ייבואים → העברת טסטים ליד הקובץ החדש → `make typecheck` / טסטים של המודול.

אין שינוי התנהגות. אין שינוי OpenAPI מכוון. אין שינוי חתימות `public.ts` מלבד נתיב הייבוא הפנימי.

### 5א. תכנון עבודה אופרטיבי (סדר ביצוע)

מקור אמת לצורה: סעיפים 1–3 + פירוט המודול (§6–14). מקורות נורמטיביים: `architecture.md` §§19–22, `code-quality.md` (shared + backend), FSD בפרונט (`docs/frontend/architecture.md`) — **הלקוח לא מייבא `modules`**. אין החלטות צורה חדשות מחוץ למסמך הזה.

#### כללי עבודה לכל שלב/מודול

1. **רק המודול הנוכחי** — בלי «תיקונים נלווים» במודולים אחרים, חוץ מייבוא חיצוני שחייב (§15) כשהמודול נפתח.
2. **בלי קיצורי דרך** — אין להשאיר `contract` / `domain` / `actions` / `auth/` / `authz/` בשורש אחרי סגירת המודול; אין שם שורש חדש.
3. **בלי שינוי התנהגות** — אותן חתימות `public`, אותו חוזה HTTP, אותן הרשאות; רק נתיבי ייבוא פנימיים.
4. **FSD / גבולות** — `app/api` → `@/modules/...` בלבד; מודול↔מודול רק דרך `public.ts`; `schemas` בלי `server-only` ובלי ייבוא מ־service/core/modules אחרים; פרונט נשאר על `shared/api/generated`.
5. **איכות** — בלי קוד מת, בלי החלשת ספי כיסוי/lint, פטור כלים רק בשורה בודדת עם סיבה; אנגלית בקוד; עברית רק בערוצים המוסכמים.
6. **שער סגירה** (לפני סקירה למשתמש):
   - `pnpm typecheck`
   - `pnpm lint` (כולל `check-server-only`, knip, cspell)
   - vitest על נתיב המודול (+ עדכון `vitest.config.ts` include אם הועבר קובץ טהור)
   - אם נגע ב־schemas/openapi: `pnpm openapi:gen` (תוכן חוזה ללא drift מכוון)
   - עדכון טבלת הסטטוס כאן + סעיף «מה בוצע» תחת המודול
7. **אחרי כל שלב** — סקירה למשתמש; **אין** לפתוח את השלב הבא בלי אישור.
8. **תיעוד** — כל שינוי צורה מתעדכן במסמך זה (סטטוס טבלה + הערת ביצוע תחת המודול). אין תיעוד מקביל במקום אחר כתחליף.

#### תבנית צ׳קליסט למודול

```text
[ ] קרא את סעיף המודול במסמך (§N) — רק מה שכתוב שם
[ ] contract (+ actions אם יש) → schemas (בלי server-only); מחק contract/actions
[ ] העבר לוגיקה טהורה / שורש מיותר → service/ (או מחק אם נבלע)
[ ] מחק errors.ts אם אין DomainError אמיתי / MODULE_ID בלבד
[ ] עדכן ייבואים פנימיים + openapi register/paths אם מצביעים על contract
[ ] העבר/עדכן טסטים ליד הקבצים החדשים; עדכן vitest include
[ ] שער סגירה (§5א.6) → סקירה → אישור → שלב הבא
```

#### פירוט לפי שלב

| שלב | מודול | עבודת ליבה (לפי §6–14) | סיכון / שימו לב | אחרי סגירה — שורש |
|-----|--------|-------------------------|------------------|-------------------|
| **1** | `system` | `contract`→`schemas`; `domain`→`service`; השאר `errors` | **בוצע** — ראו §6 | public, router, schemas, service, errors |
| **2** | `processing` | `contract`→`schemas`; `catalog`→`service/`; מחק `errors` (רק MODULE_ID); public בלי MODULE_ID | **בוצע** — catalog נבלע ב־`service.ts` (מתחת ל־350); ראו §7 | public, router, schemas, service |
| **3** | `runs` | `contract`→`schemas` (אין schemas היום); public מ־schemas; מחק `errors` | **בוצע** — ראו §8 | public, router, schemas, service, repository/ |
| **4** | `catalogs` | `contract`→`schemas`; `conditions`→`service/`; שאריות domain→`service/`; מחק domain + errors | **בוצע** — ראו §9 | public, router, schemas, service/, repository/ |
| **5** | `datasets` | `contract`→`schemas`; `lastPointWkt`→service; מחק domain + errors; **השאר README** | **בוצע** — `service/geometry.ts`; ראו §10 | public, router, schemas, service/, repository/, README |
| **6** | `validation` | יישור שם בלבד: `contract`→`schemas`; מחק errors | **בוצע** — ראו §11 | public, router, schemas, service/, repository/ · **יוחלף במודול `rules` (27.12.2026)** |
| **7** | `suggestions` | כמו validation; **השאר** `service/runs/` | **בוצע** — ראו §12 | כמו validation · **יוחלף במודול `rules` (27.12.2026)** |
| **8** | `identity` | actions+contract→schemas; domain→`service/policy`; auth→`require-user`; authz→`service/authz`; rate-limit→service; השאר errors | **בוצע** — ראו §13 | public, router, schemas, errors, service/, repository/ |
| **9** | `standards` | `schemas/` (fields/tree/views); hierarchy+snapshot→service; domain→`service/field-status`; `router/`; מחק errors | **בוצע** — ראו §14 | public, router/, schemas/, service/, repository/ |
| **10** | סגירה | הסר פטורי contract/actions מ־`check-server-only`; knip; יישור docs/rules שנשארו; `pnpm check` | **בוצע** — ראו §19 | — |

#### מעקב ביצוע (מתעדכן אחרי כל אישור)

| שלב | תאריך / הערה |
|-----|----------------|
| 0 | בוצע — ראו טבלת סטטוס §4 |
| 1 | בוצע ומאושר; ראו §6 |
| 2 | בוצע ומאושר; ראו §7 |
| 3 | בוצע ומאושר; ראו §8 |
| 4 | בוצע ומאושר; ראו §9 |
| 5 | בוצע ומאושר; ראו §10 |
| 6 | בוצע ומאושר; ראו §11 |
| 7 | בוצע ומאושר; ראו §12 |
| 8 | בוצע ומאושר; ראו §13 |
| 9 | בוצע ומאושר; ראו §14 |
| 10 | בוצע — ראו §19 |

---

## 6. מודול `system`

**מה זה:** health / ready. בלי DB עסקי; `getReady` בודק stores דרך `core/db/guards`.

**שורש היום:** `contract.ts`, `schemas.ts` (re-export), `domain.ts`, `errors.ts` (אמיתי), `public.ts`, `router.ts`, `service.ts`.

**מה לעשות:**

| קובץ | פעולה |
|------|--------|
| `contract.ts` (19 שורות) | להעביר תוכן ל־`schemas.ts`, למחוק `contract` |
| `schemas.ts` | התוכן עצמו, בלי `server-only` |
| `domain.ts` (`createOkHealth` / `isHealthy`) | למחוק; הלוגיקה נכנסת ל־`service.ts` (טריוויאלית) |
| `tests/unit/system-domain.test.ts` | לעדכן ייבוא ל־`service` או למחוק אם נבלע בטסט service |
| `errors.ts` | להשאיר — `SystemNotReadyError` |
| `router` / `public` / `service` | ייבוא מ־`./schemas` |

**אחרי:** `public.ts`, `router.ts`, `schemas.ts`, `service.ts`, `errors.ts`. אין repository (אין טבלאות מודול).

### סטטוס ביצוע — `system`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `domain.ts` → לוגיקה ב־`service.ts`; מחיקת `domain` | בוצע |
| `errors.ts` / `router` / `public` | ללא שינוי חתיכות; ייבוא schemas כבר היה / נשאר |
| `register-components.ts` | `@/modules/system/schemas` |
| טסטים | `tests/unit/system-domain.test.ts` → `modules/system/service.test.ts` (+ כיסוי getHealth/getReady עם mocks) |
| `vitest.config.ts` | `system/domain.ts` → `system/service.ts` |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `service.ts`, `service.test.ts`, `errors.ts`.

---

## 7. מודול `processing`

**מה זה:** קטלוג טרנספורמים ל־API `GET /api/transforms`. אין DB.

**שורש היום:** `contract.ts`, `catalog.ts`, `errors.ts` (רק `MODULE_ID`), `public.ts`, `router.ts`, `service.ts`. **אין `schemas.ts`.**

**מה לעשות:**

| קובץ | פעולה |
|------|--------|
| `contract.ts` | → `schemas.ts` |
| `catalog.ts` | → `service/catalog.ts` (או `service.ts` אם נשאר מתחת ל־350 יחד עם `getTransformList`) |
| `service.ts` | נשאר; מייבא קטלוג מאותה תיקייה |
| `errors.ts` | למחוק — `PROCESSING_MODULE_ID` לא בשימוש מחוץ ל־re-export |
| `public.ts` | להפסיק לייצא `MODULE_ID`; לייצא טיפוסים מ־`./schemas`, פונקציות מ־`./service` |
| `catalog.test.ts` | לעקוב אחרי הקובץ |

`router.ts` כבר דק (13 שורות) — בלי שינוי מבני.

### סטטוס ביצוע — `processing`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `catalog.ts` → נבלע ב־`service.ts` (יחד מתחת ל־350; יעד שורש: קובץ `service` יחיד) | בוצע |
| `errors.ts` / `PROCESSING_MODULE_ID` | נמחק; הוסר מ־`public` |
| `public.ts` | טיפוסים מ־`./schemas`, פונקציות מ־`./service` — אותן חתימות פונקציה/טיפוס |
| `register-components.ts` | `@/modules/processing/schemas` |
| טסטים | `catalog.test.ts` → `service.test.ts` |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `service.ts`, `service.test.ts`.

---

## 8. מודול `runs`

**מה זה:** מעקב הרצות אסינכרוניות (הצעות וכו'): יצירה / reuse, `GET /api/runs/:id`.

**שורש היום:** `contract.ts`, `errors.ts` (`MODULE_ID`), `public.ts`, `router.ts`, `repository/`, `service.ts`. **אין `schemas.ts`.** `public` מייצא סכמות ישר מ־`contract` (חריג).

**מה לעשות:**

| קובץ | פעולה |
|------|--------|
| `contract.ts` | → `schemas.ts` |
| `service.ts` / `repository/` / `router.ts` | ייבוא מ־`./schemas` |
| `public.ts` | לייצא טיפוסים/סכמות מ־`./schemas`; להוריד `MODULE_ID` |
| `errors.ts` | למחוק |

אין `domain`. המודול כמעט בצורת היעד אחרי החלפת השם.

### סטטוס ביצוע — `runs`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `errors.ts` / `RUNS_MODULE_ID` | נמחק; הוסר מ־`public` |
| `public.ts` | טיפוסים + סכמות מ־`./schemas`; `createOrReuseRun` מ־service |
| `service.ts` | ייבוא מ־`./schemas` |
| `register-components.ts` | `@/modules/runs/schemas` |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `service.ts`, `repository/`.

---

## 9. מודול `catalogs`

**מה זה:** מאגרים וטבלאות יעד. HTTP: list/create/patch/archive/delete, tables. DAL ל־RSC ולמודולים אחרים.

**שורש היום:** `contract.ts`, `schemas.ts` (re-export), `domain.ts`, `conditions.ts`, `errors.ts` (`MODULE_ID`), `public.ts`, `router.ts`, `service/`, `repository/`.

**`domain.ts` בפועל:** `parseConditionsV1`, `parseIfMatchRowVersion`, `nextRowVersion` — לא מודל עסקי.

**`conditions.ts`:** הערכת תנאים + קומפילציה ל־SQL. אלגוריתם אמיתי; במקום הלא נכון.

**מה לעשות:**

| קובץ | פעולה |
|------|--------|
| `contract.ts` (~140) | → `schemas.ts` (נשאר קובץ אחד) |
| `conditions.ts` | → `service/conditions.ts` + הטסט |
| `parseIfMatchRowVersion` | → `core/http` (שלב 0); למחוק מהמודול |
| `parseConditionsV1` / `nextRowVersion` | → `service/` (למשל `service/shared.ts` או `service/conditions.ts`) |
| `domain.ts` + `domain.test.ts` | למחוק אחרי פינוי |
| `errors.ts` + ייצוא `CATALOGS_MODULE_ID` | למחוק |
| `public.ts` | לייצא `evaluateConditions` / `compileConditionsToSql` מ־`./service/conditions`; `parseConditionsV1` מ־service; טיפוסים מ־`./schemas` |

`router.ts` (105) ו־`service/` / `repository/` — נשארים.

### סטטוס ביצוע — `catalogs`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `conditions.ts` → `service/conditions.ts` + טסט | בוצע |
| `parseConditionsV1` / `nextRowVersion` → `service/conditions.ts` | בוצע |
| `parseIfMatchRowVersion` | כבר ב־core (שלב 0) |
| `domain.ts` / `domain.test.ts` / `errors.ts` / `CATALOGS_MODULE_ID` | נמחקו |
| `public.ts` | conditions + parseConditionsV1 מ־`./service/conditions`; בלי MODULE_ID |
| `register-components.ts` | `@/modules/catalog/schemas` |
| `vitest.config.ts` | `catalogs/domain.ts` → `catalogs/service/conditions.ts` |
| טסטי schemas | `schemas.test.ts` (מגבלות מפתח / patch) |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `schemas.test.ts`, `service/`, `repository/`.

---

## 10. מודול `datasets`

**מה זה:** Dataset + שורות עבודה (יצירה, קריאה, patch תא, שיוך לטבלה, שכפול). גשר זמני לפי `README.md` עד ענף Dataset ייעודי.

**שורש היום:** `contract.ts`, `schemas.ts`, `domain.ts` (`lastPointWkt`), `errors.ts` (`MODULE_ID`), `public.ts`, `router.ts`, `service/`, `repository/`, `README.md`.

**מה לעשות:**

| קובץ | פעולה |
|------|--------|
| `contract.ts` | → `schemas.ts` |
| `lastPointWkt` | → `service/rows-actions.ts` (הצרכן היחיד) או `service/geometry.ts` אם רוצים קובץ טהור קטן |
| `domain.ts` + `domain.test.ts` | הטסט עובר ליד הפונקציה; `domain` נמחק |
| `errors.ts` / `MODULE_ID` | למחוק |
| `README.md` | **להשאיר** — זה תיעוד גשר, לא שכבת קוד |

`public.ts` מייצא גם מ־`@/core/physical/public` — לא משנים את החתיכות האלה במסגרת הצורה.

### סטטוס ביצוע — `datasets`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `lastPointWkt` → `service/geometry.ts` (קובץ טהור קטן; אופציית המסמך) + טסט | בוצע |
| `domain.ts` / `errors.ts` / `DATASETS_MODULE_ID` | נמחקו; הוסר מ־`public` |
| `README.md` | נשאר |
| `register-components` / `openapi/paths/datasets` | `@/modules/datasets/schemas` |
| `vitest.config.ts` | `datasets/domain.ts` → `datasets/service/geometry.ts` |
| חתיכות `public` מ־`core/physical` | ללא שינוי |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `service/`, `repository/`, `README.md`.

---

## 11. מודול `validation`

**מה זה:** כללי ולידציה + קישוריהם למאגר. כמעט כבר בצורת היעד.

**שורש היום:** `contract.ts`, `schemas.ts` (re-export), `errors.ts` (`MODULE_ID`), `public.ts`, `router.ts`, `service/` (`rules`, `links`, `link-check`, `rule-validate`, `shared`), `repository/`.

**אין `domain`.**

**מה לעשות:**

| קובץ | פעולה |
|------|--------|
| `contract.ts` (~146) | → `schemas.ts` |
| `errors.ts` / `MODULE_ID` | למחוק |
| `router` / `service` / `public` | ייבוא מ־`./schemas` |

אין העברות תיקייה. זה מודול «יישור שם» בלבד.

### סטטוס ביצוע — `validation`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `errors.ts` / `VALIDATION_MODULE_ID` | נמחק; הוסר מ־`public` |
| `router` / `service` / `public` | ייבוא מ־`./schemas` |
| `register-components.ts` | `@/modules/validation/schemas` |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `service/`, `repository/`.

---

## 12. מודול `suggestions`

**מה זה:** כללי הצעה, קישורים, והרצות (table / column / value) עם `runs`.

**שורש היום:** כמו validation, פלוס `service/runs/**`. `contract.ts` ~154 שורות.

**מה לעשות:** כמו validation — `contract` → `schemas`, מחיקת `MODULE_ID`.  
`service/runs/` **נשאר** — זו תיקייה פנימית לגיטימית, לא שם שורש חדש.

`public.rerunSuggestionsForDataset` ממשיך לייבא דינמית מ־`service/runs/...`.

### סטטוס ביצוע — `suggestions`

| פריט | מצב |
|------|-----|
| `contract.ts` → `schemas.ts` (בלי `server-only`); מחיקת `contract` | בוצע |
| `errors.ts` / `SUGGESTIONS_MODULE_ID` | נמחק; הוסר מ־`public` |
| `service/runs/` | נשאר ללא שינוי מבני |
| `rerunSuggestionsForDataset` | דינמי מ־`service/runs/...` כמקודם |
| `register-components.ts` | `@/modules/suggestions/schemas` |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `schemas.ts`, `service/` (כולל `runs/`), `repository/`.

---

## 13. מודול `identity`

**מה זה:** התחברות, משתמשים, צוותים, הרשאות. הכי משומש כ־DAL (`assertCan`, `requireActor`, …).

**שורש היום (מיותר):**

```text
actions.ts          # enums ל־OpenAPI
auth/get-current-user.ts
authz/assert-can.ts, can.ts, load-authz-snapshot.ts
rate-limit-key.ts
domain.ts           # ~308 שורות — מודל הרשאות אמיתי
contract.ts / schemas.ts
errors.ts           # אמיתי: InvalidCredentials, SessionExpired, RefreshReuse
router.ts           # 333 שורות — עדיין מתחת ל־350
```

`service/` כבר קיים: `auth.ts` (login/logout/refresh), `users*`, `teams.ts` (בדיוק 350 שורות — לא למזג לתוכו כלום).

**מה לעשות:**

| מקור | יעד |
|------|-----|
| `actions.ts` + `contract.ts` | `schemas.ts` אחד (~190 שורות): enums ואז Zod |
| `domain.ts` (evaluate*, טיפוסי snapshot, `normalizeEmail`, `ACCESS_TOKEN_MAX_AGE_SECONDS`) | `service/policy.ts` — **טהור**, בלי IO |
| `domain.test.ts` | `service/policy.test.ts` |
| `auth/get-current-user.ts` | `service/require-user.ts` (לא `service/auth.ts` — השם תפוס ב־login) |
| `authz/load-authz-snapshot.ts` + `assert-can.ts` + `can.ts` | `service/authz.ts` (שלושתם יחד ~90 שורות) |
| `rate-limit-key.ts` + הטסט | `service/rate-limit-key.ts` |
| `errors.ts` | **להשאיר** |
| `router.ts` | ייבוא policy (`isGlobalAction`) ו־rate-limit מ־`./service/...`; סכמות מ־`./schemas` |
| `public.ts` | אותן חתיכות ציבוריות; ייבוא פנימי מ־`service/require-user` ו־`service/authz` |

**אחרי (שורש):** `public.ts`, `router.ts`, `schemas.ts`, `errors.ts`, `service/`, `repository/`.

אין תיקיות `auth/` ו־`authz/` בשורש.

כיסוי: `vitest.config.ts` מחליף `domain.ts` ב־`identity/service/policy.ts` (+ `rate-limit-key.ts` כמו היום).

### סטטוס ביצוע — `identity`

| פריט | מצב |
|------|-----|
| `actions.ts` + `contract.ts` → `schemas.ts` (enums ואז Zod); מחיקה | בוצע |
| `domain.ts` → `service/policy.ts` + `policy.test.ts` | בוצע |
| `auth/get-current-user.ts` → `service/require-user.ts` | בוצע |
| `authz/*` → `service/authz.ts` | בוצע |
| `rate-limit-key` → `service/rate-limit-key.ts` (+ טסט) | בוצע |
| `errors.ts` | נשאר |
| `public` / `router` | ייבוא מ־`service/*` ו־`schemas`; חתימות ציבוריות ללא שינוי |
| `register-components` / `paths/users` | `@/modules/identity/schemas` |
| `vitest.config.ts` | `policy.ts` + `service/rate-limit-key.ts` |
| אין `auth/` / `authz/` / `actions` / `domain` / `contract` בשורש | בוצע |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI תוכן ללא שינוי מכוון |

**שורש נוכחי:** `public.ts`, `router.ts`, `router.test.ts`, `schemas.ts`, `errors.ts`, `service/`, `repository/`.

---

## 14. מודול `standards`

**מה זה:** ספריית שדות, תקן חי על טבלאות מאגר (שדות/ערכים/צמתים), Views, snapshot, lookup ב־work PG. המודול הגדול ביותר.

**שורש היום (מיותר):**

```text
contract.ts (~315) + contract-tree.ts + contract-views.ts
schemas.ts          # re-export חלקי — אפילו לא מייצא את כל החוזה
domain.ts           # מעברי סטטוס שדה + If-Match כפול
hierarchy.ts + hierarchy-cycle.ts + hierarchy-sanitize-path.ts
snapshot.ts + snapshot-extras.ts + snapshot-trees.ts
catalog-standard-router.ts + catalog-views-router.ts
router.ts           # רק field-definitions
errors.ts           # MODULE_ID
```

`service/` ו־`repository/` כבר מחולקים נכון (fields, table-fields, values, nodes, views, snapshot-load, work-lookup, …).

**schemas — חייבים תיקייה** (איחוד לשלושת החוזים יעבור 350):

```text
schemas/
├── index.ts       # re-export בלי server-only
├── fields.ts      # תוכן contract.ts בלי ה־re-export של tree
├── tree.ts        # contract-tree.ts
└── views.ts       # contract-views.ts
```

`contract.test.ts` → `schemas/fields.test.ts` (או `schemas.test.ts`).

**service — העברת האלגוריתמים:**

| מקור | יעד |
|------|-----|
| `hierarchy.ts` (325) | `service/hierarchy.ts` — בלי למזג; כבר ליד התקרה |
| `hierarchy-cycle.ts` | `service/hierarchy-cycle.ts` |
| `hierarchy-sanitize-path.ts` | `service/hierarchy-sanitize-path.ts` |
| `snapshot.ts` / `snapshot-extras.ts` / `snapshot-trees.ts` | `service/snapshot.ts` וכו' |
| טסטי hierarchy / snapshot | ליד הקבצים החדשים |
| `assertValidFieldKey` / `assertCanChangeKey` / `assertTransition` | `service/fields.ts` או `service/field-status.ts` (קטן) |
| `parseIfMatchRowVersion` | core (שלב 0) — למחוק מכאן |
| `domain.ts` | למחוק |

**ראוטרים:**

```text
router/
├── index.ts                 # מחבר ומייצא את שלושת המשטחים
├── field-definitions.ts     # router.ts הנוכחי
├── catalog-standard.ts         # catalog-standard-router.ts
└── views.ts                 # catalog-views-router.ts
```

`app/api` ממשיך לייבא את אותם שמות פונקציה מ־`@/modules/standards` / הקובץ ש־`router` מייצא. אם היום הייבוא הוא `from "@/modules/standards/router"` וכו' — מעדכנים לנתיב `router` החדש בלי לשנות את ה־handlers ב־`app/api` מעבר לנתיב.

**`public.ts`:** אותן חתיכות (`loadStandardSnapshot`, hierarchy helpers, …) — הייבוא הפנימי מ־`./service/hierarchy` ומ־`./service/snapshot`. להוריד `STANDARDS_MODULE_ID`. טיפוסי DTO מ־`./schemas`.

**`errors.ts`:** למחוק.

### סטטוס ביצוע — `standards`

| פריט | מצב |
|------|-----|
| `contract*` → `schemas/` (`fields` / `tree` / `views` + `index`); `schemas.test.ts` בשורש | בוצע |
| `hierarchy*` + `snapshot*` → `service/` (+ טסטים) | בוצע |
| `domain.ts` → `service/field-status.ts` (+ טסט); מחיקת domain | בוצע |
| `router/` (`field-definitions`, `catalog-standard`, `views`); `index` מייצא `standardsRouter` + `catalogStandardRouter` | בוצע |
| `errors.ts` / `STANDARDS_MODULE_ID` | נמחקו |
| `public.ts` | אותן חתיכות; ייבוא מ־`service/hierarchy` / `service/snapshot*`; DTOs מ־`schemas` |
| `app/api` | `catalog-standard-router` → `@/modules/standards/router` |
| `register-components` | `@/modules/standards/schemas` |
| `vitest.config.ts` | `service/field-status.ts` במקום `domain.ts` |
| שער | `typecheck`, `lint`, `test-coverage` ירוקים; OpenAPI banner בלבד (`schemas` במקום `contract.ts`) |

**שורש נוכחי:** `public.ts`, `router/`, `schemas/`, `schemas.test.ts`, `service/`, `repository/`.

---

## 15. מייבאים חיצוניים שחייבים לעדכן

לא רק בתוך המודול:

| מקום | היום | אחרי |
|------|------|------|
| `src/backend/openapi/register-components.ts` | `@/modules/*/contract` (+ `contract-views`) | `@/modules/*/schemas` |
| `src/backend/openapi/paths/*.ts` | כמה ייבואים מ־`contract` | `schemas` |
| `src/backend/openapi/document.ts` / `scripts/gen-openapi.ts` | טקסט «contract.ts» | «schemas» |
| `app/api/**` | כמעט רק `router` — לבדוק standards אחרי `router/` | נתיב חדש אם השתנה |
| `vitest.config.ts` | `**/domain.ts` | רשימת קבצי service טהורים |
| `knip` / comments | אם יש entries ל־contract | schemas |

ייבוא **בין מודולים** נשאר רק דרך `public.ts`. אחרי המעבר אסור ש־`datasets` יייבא `standards/hierarchy` ישירות — היום זה כבר דרך `public`, וכך נשאר.

---

## 16. מה לא עושים במסגרת הענף

- לא משנים חוזה HTTP, שמות שדות, או התנהגות הרשאות.
- לא ממזגים מודולים.
- לא «מסדרים» את `service/` הפנימי של standards/suggestions מעבר להעברת קבצי השורש פנימה.
- לא מוחקים את `datasets/README.md`.
- לא פותרים חובות Dataset / publishing / cubes — רק צורה.

---

## 17. בדיקות לסגירת כל שלב

לכל מודול:

- `make typecheck`
- טסטי המודול (`vitest` על הנתיב)
- אחרי שינוי schemas/openapi: `pnpm openapi:gen` ואם צריך `pnpm api-drift`
- בסוף הענף: `make check`

---

## 18. סיכום יעד לפי מודול

| מודול | שורש אחרי | הערות |
|-------|-----------|--------|
| `system` | public, router, schemas, service, errors | אין repository |
| `processing` | public, router, schemas, service | catalog בתוך service |
| `runs` | public, router, schemas, service, repository/ | |
| `catalogs` | public, router, schemas, service/, repository/ | conditions ב־service |
| `datasets` | public, router, schemas, service/, repository/ + README | |
| `validation` | public, router, schemas, service/, repository/ | · **יוחלף במודול `rules` (27.12.2026)** |
| `suggestions` | כמו validation | `service/runs/` נשאר · **יוחלף במודול `rules` (27.12.2026)** |
| `identity` | public, router, schemas, errors, service/, repository/ | policy + authz ב־service |
| `standards` | public, router/, schemas/, service/, repository/ | בלי domain/hierarchy/snapshot בשורש |

---

## 19. שלב 10 — סגירה

| פריט | מצב |
|------|-----|
| אין `contract*` / `actions.ts` / `domain.ts` בשורש אף מודול | בוצע |
| `check-server-only.mjs` — רק פטור `schemas` (+ בדיקת ייבואים); בלי פטורי מעבר | בוצע |
| `docs/ci-pipeline.md`, `docs/backend/code-quality.md`, `architecture.md` — בלי הערות מעבר | בוצע |
| `.cursor/rules/70-http-openapi.mdc`, `.claude/rules/http-openapi.md` — בלי glob/path ל־`contract.ts` | בוצע |
| knip | ירוק כחלק מ־`pnpm lint` / `pnpm check` |
| שער | `pnpm check` (lint + typecheck + test-coverage) |

---

## יישור `uploads` ו־`filters` אחרי המרג' מ־processing

המודולים הגיעו מ־`feature/processing` עם `uploads/domain/`, `uploads/parsers/` ובלי `tests/` ל־`filters`, ועברו CI כי שום שער לא בדק שמות תיקיות. תוקן: `domain/infer-column-type.ts` ← `uploads/service/`, `parsers/` ← `uploads/service/parsers/`, נוספו טסטים ל־`filters`, ונוסף השער `scripts/check-module-shape.mjs` ל־`pnpm lint`.


---

## עדכון 27.12.2026: איחוד `suggestions` ו-`validation` למודול `rules`

המודולים `suggestions` ו-`validation` יוחלפו במודול אחד, `rules`, במסגרת פישוט מנגנון הכללים. צורת השורש של `rules` לפי הקונבנציה: `public.ts`, `router/`, `schemas/`, `service/` (כולל `service/runs/`), `repository/`, `tests/`. הפירוט ב-[`catalog-standards-implementation-plan.md`](./catalog-standards-implementation-plan.md) §6.7. הסעיפים ל-`validation` ו-`suggestions` למעלה מתארים את מצב היישור לפני האיחוד.
