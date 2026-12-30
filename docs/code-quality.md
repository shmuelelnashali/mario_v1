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

# Mario — סטנדרטי איכות קוד (משותף)

כללים שחלים על כל קוד האפליקציה — UI וצד שרת.

| מסמך | תחום |
|------|------|
| [`frontend/code-quality.md`](./frontend/code-quality.md) | UI / FSD / React |
| [`backend/code-quality.md`](./backend/code-quality.md) | Route Handlers / modules / SQL |
| [`code-quality-enforcement-plan.md`](./code-quality-enforcement-plan.md) | תוכנית הטמעת כלי אכיפה (שלבים + CI) |

**MUST** = חובה. **SHOULD** = ברירת מחדל; סטייה דורשת נימוק. **AVOID** = רק כשאין חלופה סבירה. ליד כלל מופיע הכלי שאוכף אותו כשיש כזה.

אין להחליש שערים כדי לקבל ירוק: אין להוריד ספי כיסוי, אין לדלג על בדיקות, ואין להשתיק lint לקובץ שלם. פטור מכלי (`eslint-disable`, `@ts-expect-error`) רק לשורה בודדת, עם קוד הכלל ונימוק:

```ts
// eslint-disable-next-line react-hooks/incompatible-library -- useVirtualizer required for DataTable virtualization; scoped here only
```

---

## תוכן עניינים

1. שפה ומינוחים
2. Naming
3. צורת קוד
4. TypeScript
5. חוזה HTTP ו־OpenAPI
6. בדיקות — כללים רוחביים
7. שערי CI בסיסיים
8. סקירת MR — מינימום משותף

---

## 1. שפה ומינוחים

1. **MUST** — קוד, מזהים, לוגים, הודעות commit ושמות ענפים באנגלית.
2. **MUST** — טקסט משתמש בעברית רק בערוצים מוסכמים: בפרונט דרך `shared/copy` (ו־`title`/`detail` מ־Problem Details); בשרת ב־Problem Details למשתמש ובתיעוד. אין מחרוזות עברית מפוזרות בקוד.
3. **MUST** — מונחים עסקיים אחידים בכל השכבות (DB, TypeScript, OpenAPI, UI): `Catalog` (בעברית «מאגר»), `CatalogTable`, `Dataset`, `Cube`, `Commit`, `Run`. אין לקרוא לאותו מושג בשמות שונים. `repository` הוא שם שכבת הגישה ל־DB בלבד, לא הישות העסקית. אין ישות `CatalogSubTable`.
4. **MUST** — הערות בקוד (`//`, `/** */`) מותרות בעברית או באנגלית, ומסבירות *למה* (אינווריאנט לא ברור, trade-off, מגבלה חיצונית של DB/Next/דרייבר) — לא *מה* שהקוד והטיפוסים כבר מראים. בלי JSDoc טקסי לפונקציות מובנות מאליהן. אם צריך להסביר מה הקוד עושה — לשנות שם או לפצל.
5. **SHOULD** — תיקיות מרכזיות (כמו מודול ב־`src/backend/modules/<name>/` או תחום ב־`src/backend/core/<area>/`) כוללות `README.md` קצר בעברית — תבנית ב־[`backend/code-quality.md`](./backend/code-quality.md) §13. זו קונבנציה ל־CR ולעבודת צוות, לא חסימת CI.

---

## 2. Naming

| מה | מוסכמה |
|----|--------|
| משתנה / פונקציה | `camelCase` |
| טיפוס / רכיב / מחלקה | `PascalCase` |
| קבוע ברמת מודול | `UPPER_SNAKE` |
| Boolean | קידומת `is` / `has` / `can` / `should` |
| קובץ | `kebab-case.ts(x)` |
| שדה JSON ב־API | `snake_case` כמו ב־OpenAPI — בלי המרה |

---

## 3. צורת קוד

1. **MUST** — פונקציה עושה דבר אחד.
2. **MUST** — מורכבות ציקלואטית עד 10.
3. **MUST** — עד 3 פרמטרים מיקוםיים; מעבר לכך — keyword-only או אובייקט אפשרויות. פרמטר בוליאני שמשנה את אופי הפעולה — לפצל לפונקציות או להחליף ב־`Literal` / יוניון.
4. **MUST** — בלי קוד מת, בלי קוד מוסתר בהערות, בלי ייצואים/קבצים לא בשימוש (`knip`; entries אמיתיים בלבד — ראו `knip.config.ts`).
5. **MUST** — בלי `console.log` לדיבוג. לוגים דרך המנגנון המוסכם בכל צד (לוגר מובנה בשרת; בפרונט — לפי מדיניות הצד, מותר `warn` / `error` מבוקרים).
6. **MUST (backend modules)** — קובץ תחת `src/backend/modules/**` עד **350** שורות (לא סופרים שורות ריקות והערות; `[eslint max-lines]`). חריגה = לפצל לפי תחום use-case **לפני** שממשיכים להוסיף. פירוט מבנה הפיצול — ב־[`backend/code-quality.md`](./backend/code-quality.md) §3.

---

## 4. TypeScript

הגדרות חובה ב־`tsconfig`: `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`. בלי `enum` / `namespace` — מצבים כ־unions של literals. `exactOptionalPropertyTypes` כבוי כשמתנגש עם טיפוסים שנוצרים מ־OpenAPI.

1. **MUST** — בלי `any`. במקום: `unknown` עם narrowing, generics, או טיפוס מ־OpenAPI / schemas. `[eslint no-explicit-any]`
2. **MUST** — בלי non-null assertion (`!`). לטפל ב־`undefined` / `null` במפורש. `[eslint no-non-null-assertion]`
3. **AVOID** — `as`. מותר אחרי בדיקת runtime או `as const`. `as unknown as X` אסור. `[eslint consistent-type-assertions]`
4. **MUST** — מצבים כ־discriminated union ו־`switch` שמכסה את כל המקרים. `[eslint switch-exhaustiveness-check]`
5. **SHOULD** — `type` כברירת מחדל. `interface` רק כשצריך `extends` (למשל props של רכיב), עם נימוק.
6. **MUST** — ייבוא טיפוסים ב־`import type`. `[tsc verbatimModuleSyntax]`
7. **MUST** — Promise לא נשאר מרחף: `await`, `void` מפורש, או `.catch`. `[eslint no-floating-promises]`
8. **MUST** — משתנה בוליאני עם קידומת `is` / `has` / `can` / `should`. `[eslint naming-convention]`

אין סודות בקוד שרץ בדפדפן. `NEXT_PUBLIC_*` ציבורי בלבד.

---

## 5. חוזה HTTP ו־OpenAPI

1. **MUST** — שגיאות API בפורמט Problem Details (RFC 9457): לפחות `type`, `title`, `status`. בשגיאה לא צפויה — גם `trace_id`.
2. **MUST** — חוזה ה־HTTP בין **Client** ל־Route Handlers נגזר מ־`modules/*/schemas` + `src/backend/openapi/paths` (`pnpm openapi:gen` → `openapi.yaml` → `gen-api`). שינוי שובר נחסם ב־CI (`openapi-drift` + `api-drift`). אין DTO ידני שכבר קיים בחוזה. מטען SSR נשלף מ־DAL (`modules/*/public.ts`, אותם schemas); טפסי Client משתפים ולידציה דרך **Zod שנוצר ב־`gen-api`** ל־`shared/api/generated` — לא דרך ייבוא מ־`modules` (FSD).
3. **MUST** — אחרי שינוי חוזה מריצים `pnpm gen-api` באותו שינוי (מייצר `openapi.yaml` + generated). אין עריכה ידנית של `openapi.yaml` או `generated/`.
4. **MUST** — יצירת Run או Commit דורשת `Idempotency-Key` (פעם אחת לפעולת משתמש, לא לכל retry רשת).
5. **MUST** — עדכון משאב גירסאי דורש `If-Match`; כישלון → `412`.
6. **MUST** — רשימות גדולות ב־keyset pagination (`next_cursor` / מקביל). בלי offset על אוספים שמשתנים בזמן גלילה.
7. **MUST** — הלקוח והשרת מחליפים מזהים לוגיים בלבד — לא שמות טבלאות/עמודות SQL.

---

## 6. בדיקות — כללים רוחביים

1. **MUST** — באג שתוקן מגיע עם בדיקה שנכשלת בלי התיקון.
2. **MUST** — שם הבדיקה מתאר תרחיש ותוצאה.
3. **MUST** — מבנה Arrange / Act / Assert. Act אחד לבדיקה.
4. **MUST** — בדיקות לא תלויות בסדר הרצה או ברשת חיצונית אמיתית; זמן נשלט (`vi.useFakeTimers` כשצריך).
5. **MUST** — בדיקה לא יציבה מתוקנת מיד, או מסומנת `skip` עד תיקון.
6. **AVOID** — בדיקה בלי assert משמעותי על התנהגות; snapshot כתחליף לבדיקת התנהגות.
7. **MUST** — כיסוי הוא רצפה, לא יעד. סף מינימום על לוגיקת ליבה: **80% branches** (פירוט האזורים — במסמך כל צד). הורדת סף ב־MR אסורה בלי החלטת צוות מתועדת.

---

## 7. שערי CI בסיסיים

חובה בכל שינוי רלוונטי:

| שער | פקודה | תפקיד |
|-----|--------|--------|
| Typecheck | `make typecheck` | `tsc --noEmit` תחת `strict` |
| Lint | `make lint` | Prettier + ESLint (+ כלים ייעודיים לפי צד) |
| חוזה API | `make api-drift` | YAML + generated תואמים ל־schemas/paths |

כל צד מוסיף שערי בדיקות וכלים ייעודיים במסמך שלו (Steiger / Playwright / integration / SQL lint וכו').

Alias בפרויקט: `@/*` → `src/*`.

**Next.js 16 (חובה בפרויקט):** Node ≥ 20.9, TypeScript ≥ 5.1; ב־`next.config.ts`: `reactCompiler`, `cacheComponents`, `partialPrefetching`; בלי `next lint` (ESLint ישירות). פירוט Cache Components / Async Request APIs — במסמכי הפרונט והבקאנד.

---

## 8. סקירת MR — מינימום משותף

לפני אישור בודקים לפחות:

| נושא | שאלה |
|------|------|
| שערים | האם lint / typecheck / api-drift ירוקים בלי להחליש ספים |
| חוזה | האם OpenAPI / Problem Details / קודי שגיאה יציבים; SSR לא עוקף ב־DTO נפרד |
| Next 16 | האם אין `force-dynamic` / `runtime` segment; `await` ל־Request APIs |
| מינוחים | האם אין שם חדש לאותו מושג עסקי |
| בדיקות | האם יש בדיקה שתופסת את הסיכון האמיתי של השינוי |
| אבטחה בסיסית | אין סודות ב־Client; אין disable גורף |

הרחבות (FSD, SQL-first, Authz, a11y…) — במסמך הצד הרלוונטי.

</div>
