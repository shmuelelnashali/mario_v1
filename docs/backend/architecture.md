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

# Mario Backend — ארכיטקטורה (SQL-first / Next.js)

ארכיטקטורת הבקאנד: עולמות עסקיים, שכבות, מסלולי קריאה/כתיבה, עיבוד SQL-first, שלושה מסדי נתונים, פרסום ל־Oracle, אבטחה, תצפית, פריסה ומבנה הקוד.

**אפליקציית Next.js אחת** — UI וצד שרת (Route Handlers / API) באותו פרויקט. מסמך זה מתאר את **ארכיטקטורת צד השרת** (SQL-first, שלושה stores, קוביות/pipelines, פרסום ל־Oracle). מבנה מסכי ה־UI אינו מפורט כאן.

---

## תוכן עניינים

1. מטרה, עולמות ומסע משתמש
2. עקרון מנחה: SQL-first + Next.js דק
3. תרשים שכבות
4. שלושה מסדי נתונים
5. מסלולי קריאה, כתיבה והרצת קוביות
6. פעולות ארוכות: SSE ו־Polling
7. קוביות כנוסחאות SQL
8. Pipelines — רצף קוביות («קוביה גדולה»)
9. ולידציות (Validation)
10. פרסום ל־Oracle ו־Schema Sync
11. טכנולוגיות
12. ארכיטקטורת נתונים (Staging מול יעד)
13. Commits, פרסום ו־Leases
14. זהות, הרשאות ואישורים
15. אבטחה, Auth ו־Audit
16. Observability ו־Caching
17. Workflow Orchestrator
18. גבולות המוצר (אפליקציה אחת)
19. Modular Monolith
20. עץ תיקיות
21. `src/backend/core`
22. `src/backend/modules`
23. Entrypoints ותהליכים
24. Infra לפיתוח (מחוץ לריפו)
25. פרודקשן, Scaling ו־DR
26. חוזים רוחביים
27. OpenAPI ו־Scalar
28. בדיקות
29. זרימה מקצה לקצה
30. סיכום

---

## 1. מטרה, עולמות ומסע משתמש

Mario היא פלטפורמת עבודה לנתונים גאוגרפיים (נקודות, קווים, פוליגונים) בהיקפים גדולים: ייבוא, שיוך והעשרה לפי תקן מאגר, עיבוד וולידציה על **טבלאות עבודה**, ואז **פרסום החוצה** ליעדים סופיים — עם מפה וטבלה מסונכרנות ב־Workspace על נתוני העבודה.

המערכת מנהלת:

- **מטא־דאטה וניהול** ב־Postgres ניהול ייעודי
- **סביבת עבודה (staging)** ב־Postgres עבודה ייעודי
- **פרסום שורות** ליעדים סופיים ב־**Oracle** בחיבור רגיל
- **יצירה/שינוי סכימה** ביעדים הסופיים דרך **מיקרו־שירות** ייעודי (arcpy / פעולות סכימה מול SDE)

הבקאנד (צד השרת באותה אפליקציית Next.js) הוא **Modular Monolith**: גבולות מודולים קשיחים, תשתית משותפת ב־`core`, ורוב העיבוד הכבד כ־**SQL על שרת מסד הנתונים** — לא לולאות באפליקציה.

### 1.1 ארבעה עולמות + ביצוע

| עולם | תפקיד ארכיטקטוני |
|------|------------------|
| **ניהול והגדרות** | מאגרים כיעדי פרסום, סכימות, **תקני מאגר** (שדות, ערכים, היררכיות, כללים), הרשאות, workflow, allowlist של קוביות — ב־Postgres ניהול |
| **Staging / Dataset** | סביבת עבודה ב־Postgres עבודה: העלאה, ייבוא, שיוך לטבלת יעד, הצעות ערכים, עריכה, ולידציה |
| **Processing** | Cubes ו־Pipelines — נוסחאות SQL מורכבות על תצוגת העבודה ב־staging |
| **Publishing** | בקשות אישור, Commits, דחיפת שורות ל־Oracle; סנכרון סכימה דרך מיקרו־שירות |

מעל העולמות: **מעקב הרצות** (Run/Operation ב־Postgres ניהול) עם התקדמות ב־SSE / Polling.

```text
┌──────────────┬──────────────┬──────────────┬────────────────┐
│ Admin &      │ Dataset      │ Processing   │ Publishing     │
│ Definitions  │ Staging      │ SQL Cubes    │ → Oracle rows  │
│ (PG manage)  │ (PG work)    │ (on PG work) │ + schema µsvc  │
└──────┬───────┴──────┬───────┴──────┬───────┴────────┬───────┘
       └──────────────┴───────┬──────┴────────────────┘
                              ▼
                 Next.js app — thin orchestration (Route Handlers)
                              ▼
              Run tracking + SSE / Polling progress
```

### 1.2 מסע משתמש (מבט ארכיטקטוני)

```text
בחירת מאגר → יצירת Dataset (נבנה מהתקן החי של המאגר)
  → העלאה + ייבוא לגלם (+ טבלת עבודה; שורה אחת לכל טבלת יעד)
  → שיוך / הצעות ערכים / קוביות (בכל סדר סביר)
  → בחירת שורות → ולידציה → שלח לאישור → אישור
  → Publish שורות לטבלאות היעד ביעד החיצוני (חיבור רגיל)
```

עקרונות:

- משתמש רואה רק מאגרים שמותר לו, ועובד על Datasets ב־Workspace.
- התקן נערך חי, בלי גרסאות. שינוי מבני בתקן (הוספה והסרה של שדה, שינוי טיפוס, הוספת טבלה) כשיש Dataset לא נחסם: השרת מחזיר 409 עם `confirm_structure_change`, והממשק מבקש אישור לפני ההמשך.
- עבודה כבדה רצה בעיקר **על שרת ה־SQL**; ה־API מתזמר, מאשר ומדווח התקדמות.
- אישור publish דורש הרשאת `publish` על **חברות בצוות** שמקושר למאגר (לא flag גלובלי על המשתמש).
- פרסום חלקי מותר; אחרי publish ה־Workspace ממשיך על אותו Dataset ב־staging.

### 1.3 מונחים ארכיטקטוניים

| מונח | משמעות |
|------|--------|
| **מאגר (Catalog)** | יעד פרסום לוגי; מוגדר במטא־דאטה ב־Postgres ניהול (יעד חיצוני בעתיד — מחוץ להיקף ניהול התקן) |
| **טבלת יעד (CatalogTable)** | טבלה לוגית בתוך מאגר; **עליה מוגדר התקן** (שדות, ערכים, היררכיה) ושדה מזהה אחד, `<key>_id`, שנוצר אוטומטית |
| **Dataset** | סביבת עבודה זמנית ב־**Postgres עבודה**, מקושרת למאגר אחד ונבנית מהתקן החי שלו |
| **גלם / עבודה** | שתי טבלאות staging דינמיות ב־Postgres עבודה (`gen` / `wrk`). שורת עבודה = טבלת יעד אחת. אין שכבת מיפוי נפרדת |
| **תצוגת עבודה** | מה שה־Workspace מציג מטבלת העבודה (לפי טבלאות יעד / פילטרים שנבחרו) |
| **Cube** | יחידת עיבוד; ברוב המקרים נוסחת/סקריפט SQL מורכב על staging |
| **Pipeline** | רצף קוביות מורכב («קוביה גדולה») עם תנאים/ענפים; רץ על הדאטה כיחידה אחת |
| **ValidationSnapshot** | תוצאת ולידציה עסקית על staging לפני אישור/פרסום. במודול `rules`: העמודה `validation_issues` (וה־`validation_status` המחושב) של שורת העבודה ב־work PG |
| **Run / Operation** | שורת מעקב ב־Postgres ניהול להרצה ארוכה (סטטוס, progress, שגיאה) |
| **Commit** | יחידת פרסום מאושרת; דחיפת שורות ליעד חיצוני בחיבור רגיל |
| **Schema Sync Service** | מיקרו־שירות חיצוני ליצירה/שינוי מבנה טבלאות ביעד (מחוץ להיקף ניהול התקן) |
| **Selection** | בחירת שורות: ids מפורשים או filter + excluded |
| **`mario_id` / `source_id`** | בטבלאות staging, `mario_id` הוא UUID ש-Postgres מייצר (`gen_random_uuid()`); מזהי מערכת אחרים הם ULID. `source_id` הוא מזהה עסקי של **טבלת היעד** |

---

## 2. עקרון מנחה: SQL-first + Next.js דק

| שכבה | כן | לא |
|------|----|----|
| **Next.js (Route Handlers / server)** | Auth, הרשאות, ולידציית קלט, בחירת קוביה/SQL, bind params, טרנזקציה/קריאה ל־DB או µsvc, מעקב Run, SSE | לולאות שורה־שורה על מיליוני רשומות; לוגיקה גאו כבדה ב־JS; שירות API נפרד מה־UI |
| **Postgres עבודה** | ייבוא/עיבוד/הצעות/ולידציה כבדים כ־SQL (functions, CTEs, `UPDATE` ממוקד, PostGIS) | — |
| **Postgres ניהול** | מטא־דאטה, הרשאות, runs, commits, audit, הגדרות | נתוני גאומטריה של Dataset |
| **Oracle** | אחסון היעדים הסופיים; הוספת שורות בשוטף (insert בלבד), מתהליך ה־publish worker | DDL של טבלאות היעד ישירות מהאפליקציה |
| **Schema Sync µsvc** | יצירה / שינוי סכימות טבלאות ב־Oracle | דחיפת שורות שוטפת |

**כלל אצבע:** אם הפעולה היא טרנספורמציה על staging או דחיפת שורות — היא SQL (או קריאת Oracle רגילה). אם היא יצירה/שינוי מבנה ביעד הסופי — היא קריאה למיקרו־שירות הסכימה. אם היא אימות + כתיבת מטא־דאטה קצרה — היא ב־Route Handler.

עיבוד כבד רץ ב־SQL; התקדמות מדווחת ב־SSE (עם Polling כ־fallback).

---

## 3. תרשים שכבות

```text
┌────────────────────────────────────────────────────────────┐
│              אפליקציית Next.js אחת (תהליך פריסה אחד)        │
│  ┌──────────────────────────┐  ┌─────────────────────────┐ │
│  │ UI · OpenLayers          │  │ Route Handlers / SSE    │ │
│  │ Workspace על staging     │──│ (same-origin /api)      │ │
│  └──────────────────────────┘  └───────────┬─────────────┘ │
└────────────────────────────────────────────┼───────────────┘
                │ MVT (proxy + auth_request) │ REST/SSE (proxy אופציונלי מול האפליקציה)
                ▼                            │
        ┌───────────────┐                    │
        │    Martin     │                    │
        │ tiles מ־work  │                    │
        └───────┬───────┘                    │
                │                            │
    ┌───────────┼───────────┬────────────────┘
    ▼           ▼           ▼
┌─────────┐ ┌─────────┐ ┌──────────────┐
│ PG manage│ │ PG work │ │  Oracle      │
│ meta    │ │ staging │ │  יעדים סופיים│
│ runs    │ │ PostGIS │ │              │
└─────────┘ └─────────┘ └──────┬───────┘
                               │ שורות: חיבור רגיל מהאפליקציה
                               │ DDL: Schema Sync µsvc
                               ▼
                        ┌──────────────┐
                        │ Schema Sync  │
                        │ (arcpy/SDE)  │
                        └──────────────┘

       ┌──────────────────────────────────────┐
       │ Object Storage (S3 API)              │
       └──────────────────────────────────────┘

       ┌──────────────────────────────────────┐
       │ Redis — cache / rate limit בלבד      │
       └──────────────────────────────────────┘
```

**אין** שירות Frontend נפרד משירות API: UI ו־Route Handlers הם אותה אפליקציית Next.js. Martin ו־Schema Sync הם השירותים החיצוניים (יחד עם ה־DBs / S3 / Redis).

---

## 4. שלושה מסדי נתונים

פיצול קשיח — שלושה stores עם אחריות שונה. אין לערבב מטא־דאטה ניהולי לתוך DB העבודה, ואין לשמור גאומטריית Dataset ב־Postgres ניהול.

### 4.1 Postgres ניהול (Management)

כל מה שאינו «משתמש מעלה קובץ ויוצר Dataset ביומיום»:

| תוכן | דוגמאות |
|------|---------|
| זהות והרשאות | users, teams, team_members, user_global_permissions, team_member_permissions, team↔catalog, token_version |
| הגדרות מאגרים ותקן | catalogs, catalog_tables (key, alias, display_name, פרטי SDE), field_definitions, table_fields/values/nodes, catalog_views, catalog_view_versions, rules (ספריית בדיקות וטרנספורמציות), field_rules (קישור לשדה, מילוי ובדיקה), table_routes (שיוך לטבלה), leases |
| תהליכים | workflows, cube allowlist (כולל transforms לתקן) |
| מעקב עסקי | datasets (מטא), runs/operations, commits, approvals, validation snapshots |
| תפעול | audit, physical registry (מצביעים לאובייקטים ב־PG עבודה) |

מיגרציות סכימת הניהול חיות כאן בלבד (Drizzle schema ב־`core/db/schema/manage` + SQL שנוצר תחת `migrations/manage`).

### 4.2 Postgres עבודה (Staging)

טבלאות עבודה **דינמיות** per Dataset/version:

| שכבה | תפקיד |
|------|--------|
| גלם (`gen`) | geometry + עמודות מקור + מפתחות שורה |
| עבודה (`wrk`) | שדות התקן (עמודה לכל `field_key`), `target_table_id` יחיד לשורה, סטטוסים, שדות נגזרים; **unique (raw_row_id, target_table_id)** |
| עזרים | scratch / תוצאות ביניים של קוביות |

הצעות (`rules/`) כותבות ישר ל־`wrk` — אין טבלת מיפוי נפרדת.

הרחבות: PostGIS (ו־`ltree` / `pg_trgm` כאן או רק בניהול — לפי מימוש).  
Martin וה־Workspace קוראים **מכאן**.  
רוב נוסחאות ה־SQL של הקוביות רצות **כאן**.

### 4.3 Oracle — יעדים סופיים

- DB נפרד; יעד הפרסום העסקי.
- **שורות בשוטף** (אחרי שיוך / הצעות / עיבוד / אישור): **חיבור Oracle רגיל** מתהליך ה־publish worker, **insert בלבד** (בלי update ובלי upsert).
- **יצירה / שינוי סכימת טבלאות** («סנכרון תקן»): דרך API של **Schema Sync Service** (בתוכו arcpy / SDE לפי הצורך).

### 4.4 Object Storage ו־Redis

| רכיב | תפקיד |
|------|--------|
| S3 | uploads מקוריים, ארטיפקטי ייצוא, ארכוב audit |
| Redis | cache / rate limit בלבד; נפילה = degraded לנתיבים כלליים, **לא** ל־auth rate-limit (`memory`) |

---

## 5. מסלולי קריאה, כתיבה והרצת קוביות

### 5.1 Read Path (Workspace)

| מסלול | טכנולוגיה | שימוש |
|-------|-----------|--------|
| גיאוגרפי | proxy → authz → Martin → PostGIS `ST_AsMVT` על **PG עבודה** | מפה |
| עסקי | Client → `/api` → modules → PG; SSR → modules ישיר → PG | טבלה, חיפוש, פרטים, הגדרות |

```text
OpenLayers (Dataset Workspace)  — בתוך אותה אפליקציית Next.js
   ├── MVT  → (proxy + auth_request) → Martin → work PostgreSQL (staging)
   └── REST/SSE → /api (Route Handlers) → work PG + manage PG
```

**עקביות קריאה:** Workspace של Dataset — מ־primary של Postgres עבודה (read-your-writes אחרי עריכה / הרצת הצעות).

### 5.2 Write / Processing Path (SQL-first)

```text
Client → Next.js Route Handler
           │
           ├─ validate authz + input
           ├─ INSERT/UPDATE run (manage PG)  [אם ארוך]
           ├─ EXECUTE cube/validation SQL  (work PG)
           ├─ stream progress (SSE) / עדכון שורת run
           └─ finalize status
```

הביצוע קורה **בתוך** מסלול ה־Route Handler (אותו תהליך Next שמחזיק את חיבור ה־SSE כשיש). קוביות/ולידציה/staging = SQL על **work PG**; דחיפת שורות מאושרות = INSERT ל־**Oracle** מתהליך **publish worker** נפרד (§10.1), לא מתהליך ה־Next; DDL מבנה = Schema Sync µsvc.

### 5.3 Publish Path (שורות)

```text
אישור → Commit (manage PG)
  → publish worker: INSERT ל־Oracle (חיבור רגיל, batches אידמפוטנטיים)
  → עדכון סטטוס שורות ב־work PG + Commit ב־manage PG
  → progress ב־SSE / Polling
```

### 5.4 Schema Sync Path

```text
שינוי סכימה רצוי / סנכרון תקן
  → Next.js קורא ל־Schema Sync Service API
  → ה־µsvc מבצע DDL מול Oracle (arcpy / SDE)
  → הבקאנד מעדכן מטא־דאטה ב־manage PG לפי התוצאה
```

### 5.5 Tiles + הרשאות

Martin מגיש tiles מ־**PG עבודה** בלבד. אינו חשוף ישירות. ה־proxy מבצע `auth_request` ל־endpoint פנימי ב־Next.js; רק אחרי 200 מועברת הבקשה ל־Martin. Role מוגבל + RLS כ־defense in depth.

---

## 6. פעולות ארוכות: SSE ו־Polling

### 6.1 חוזה לקוח

| ערוץ | תפקיד |
|------|--------|
| **SSE (ברירת מחדל)** | זרם אירועי התקדמות להרצה (`progress`, `stage`, `completed`, `failed`) |
| **Polling (fallback)** | `GET` סטטוס הרצה לפי `run_id` כש־SSE לא זמין (proxy, רשת, לקוח ישן) |

הלקוח מתחיל פעולה (`POST` → `run_id` + פתיחת SSE אופציונלית) ומציג progress עד סיום.

### 6.2 מודל Run

שורה ב־**Postgres ניהול** לכל הרצה משמעותית:

- id, סוג פעולה, `dataset_id` / `commit_id`, יוצר, סטטוס
- `progress` (0–100 או מונה שורות), `stage`, הודעת שגיאה
- זמני התחלה/סיום, מפתח אידמפוטנטיות

ה־SQL עצמו רץ ב־work PG / Oracle; ה־Run הוא רשומת **מעקב התקדמות** ב־manage PG.

### 6.3 ביטול ו־Timeouts

- ביטול: דגל `cancel_requested` על ה־Run; נבדק בין שלבים / אחרי batches.
- Timeouts ברמת statement ב־DB וברמת HTTP/SSE — מוגדרים בהגדרות.
- Timeouts וביטול מספיקים למודל הנוכחי: הביצוע קשור ל־Run ולחיבור SSE/Polling.

---

## 7. קוביות כנוסחאות SQL

### 7.1 עקרון

רוב (או כל) הקוביות הלוגיות הן **נוסחאות SQL מורכבות** (קובץ `.sql`, פונקציית DB, או תבנית SQL עם פרמטרים) שרצות על **Postgres עבודה** מול תצוגת העבודה / שכבות staging.

Next.js:

1. בודק allowlist + הרשאות + Selection.
2. מכין bind params בטוחים (בלי identifiers חופשיים מהלקוח).
3. מריץ את ה־SQL (לעיתים בטרנזקציה / ב־batches).
4. מדווח progress ל־Run / SSE.

### 7.2 חוזה מימוש

| נושא | כלל |
|------|-----|
| מיקום | `sql/cubes/<cube_id>/` (או מקביל) + מטא־דאטה בקטלוג ב־manage PG |
| פרמטרים | bind params בלבד; שמות טבלאות/עמודות מ־`physical` registry |
| Selection | קומפילציה ל־`WHERE` דרך `core/query` |
| אידמפוטנטיות | מפתח מ־`dataset_version` + cube + קלט קנוני; או כתיבה לטבלת תוצאה עם מפתח יציב |
| גרסאות | גרסת אלגוריתם SQL נרשמת; שינוי נוסחה = גרסה חדשה |
| היקפים | שורות נבחרות / סינון נוכחי / כל ה־Dataset — לפי allowlist המאגר |

### 7.3 גבולות הקוביה

נוסחת ה־SQL של הקוביה אחראית לטרנספורמציה על staging.  
אורקסטרציה עסקית — ב־`modules/*/service`: הרשאות, אישור publish, יצירת Dataset, קריאות ל־Schema Sync.

---

## 8. Pipelines — רצף קוביות («קוביה גדולה»)

### 8.1 עקרון

**Pipeline** הוא מתכון עיבוד לשימוש חוזר: **רצף (או גרף) של קוביות** שמרכיבים יחד «קוביה גדולה» שרצה על הדאטה כיחידה אחת.

- כל שלב הוא קוביה (בדרך־כלל SQL על work PG) לפי §7.
- בין השלבים (ומעליהם) אפשר להגדיר **תנאים מורכבים**: מתי שלב רץ, על איזה Selection / תוצאת שלב קודם, דילוג, עצירה בכשל, ענפים וכו'.
- ההרצה נראית ללקוח כ־Run אחד (SSE / Polling), עם progress לפי שלב קוביה.

```text
Pipeline = Cube₁ → [תנאי] → Cube₂ → [תנאי] → … → Cubeₙ
              └──────────── «קוביה גדולה» ────────────┘
```

### 8.2 חלוקת אחריות (SQL-first)

| שכבה | אחריות |
|------|--------|
| **הגדרת Pipeline** | מטא־דאטה ב־manage PG: שלבים, סדר/edges, תנאים, פרמטרי ברירת מחדל, גרסה |
| **אורקסטרציה** | Next.js (`modules/processing`): הערכת תנאים, בחירת השלב הבא, פתיחת sub-progress, ביטול בין שלבים |
| **ביצוע שלב** | אותה מנגנון קוביה כמו הרצה ידנית — SQL על work PG |
| **Workflow** | Pipeline יכול להיות **שלב** ב־Workflow DAG של המאגר; הרצה ידנית של Pipeline (אם מותרת) אינה בהכרח מקדמת Workflow — כמו קוביה ידנית מול שלב משובץ |

האורקסטרציה (תנאים, סדר שלבים) חיה ב־API; העבודה הכבדה בכל שלב נשארת ב־SQL.

### 8.3 חוזה הרצה

| נושא | כלל |
|------|-----|
| נקודת שחזור | לפני התחלת Pipeline (ו/או לפני שלב כבד), לפי חוזה DatasetVersion |
| שלב = operation | כל שלב קוביה בתוך Pipeline הוא `dataset_operation` נפרד — אפשר לחזור לכל נקודה בתוכו |
| אידמפוטנטיות | ברמת PipelineRun + ברמת כל שלב (אותם כללי קוביה) |
| כשל | כשל בשלב עוצר את השרשרת (אין דילוג אוטומטי אלא אם התנאי מגדיר זאת במפורש) |
| ביטול | `cancel_requested` נבדק **בין** שלבי קוביה |
| Progress | SSE: `stage` = מפתח שלב / שם קוביה; אחוז כולל או per-step |

### 8.4 גבולות Pipeline מול מושגים קרובים

| מושג | תפקיד |
|------|--------|
| **Pipeline** | רצף קוביות + תנאים על staging |
| **קוביה** | פעולה אטומית אחת |
| **Workflow** | מסגרת מחזור־חיים של Dataset (ייבוא → … → פרסום); יכולה לכלול שלב Pipeline |
| **Publish / Schema Sync** | פרסום שורות ומבנה יעד — מחוץ לשרשרת העיבוד על staging |

---

## 9. ולידציות (Validation)

### 9.1 מה זה כאן

**ולידציה עסקית על staging** — לפני «שלח לאישור» / Publish — אינה ולידציית קלט של Route Handler (Zod). זו הרצה על שורות ב־**work PG** שמייצרת **ValidationSnapshot** (מטא ב־manage PG) + מועמדים/כשלים.

דוגמאות בדיקות (לפי אפיון המוצר): עמידה ב־`publish_requirements`, סכימת עמודות/חובה, ערך מותר ונתיב היררכיה לפי התקן, תקינות גאומטריה (PostGIS), סוג גאומטריה, וכו'. `error` חוסם שליחה לאישור; `warning` מוצג בלבד.

### 9.2 SQL-first

| שכבה | אחריות |
|------|--------|
| **הגדרות / snapshot** | manage PG: כללים, `ValidationSnapshot`, סטטוס, קישור ל־Selection / Dataset |
| **ביצוע הבדיקות** | SQL / פונקציות על work PG (PostGIS וכו') — לא לולאת JS על מיליוני שורות. **מימוש נוכחי ב־`rules`:** קוד טהור על אצוות של 1000 שורות (תנאי הכללים ובדיקות הערך המותר הם קוד); מעבר ל־SQL רק אם יידרש בקנה מידה |
| **אורקסטרציה** | Next.js: הרשאות, יצירת Run, קריאה ל־SQL, SSE/Polling, כתיבת תוצאות למטא |
| **Staleness** | שינוי ב־staging אחרי snapshot → snapshot לא בתוקף לפרסום עד הרצה מחדש (לפי חוזה המוצר) |

### 9.3 מול קוביה / Pipeline

ולידציה אינה Pipeline. אפשר ש־Workflow יכלול שלב בדיקת תקינות; ההרצה עצמה SQL-first + Run tracking, כמו קוביה כבדה.

---

## 10. פרסום ל־Oracle ו־Schema Sync

### 10.1 דחיפת שורות (שוטף)

הפרסום הוא **insert בלבד**. הוא רץ בתהליך נפרד (`pnpm publish-worker`), כדי שהפעלה מחדש של הווב לא תקטע אותו.

```text
אישור שורות (work PG, טרנזקציה אחת)
  ├─ approved_* + commit_id על השורות
  └─ רשומה ב־commit_outbox
       → העתקה ל־commits + Run (manage PG; מיד אחרי האישור, וגם בכל סיבוב של ה־worker)
            → worker: claim עם lease → בדיקת מבנה היעד → batches → סטטוס
```

- **שני מסדי נתונים, בלי טרנזקציה משותפת:** ה־Commit נרשם קודם ליד השורות ב־work PG ומועתק ל־manage. אישור לא יכול לאבד Commit, ולא יכול להשאיר Commit בלי שורות.
- **התור הוא טבלת `commits`** (`FOR UPDATE SKIP LOCKED` ו־lease). אין תלות בספריית תור.
- **batch = טרנזקציה אחת ב־Oracle**, ואחריה סימון `published_at` או `publish_error` לכל שורה ב־work PG.
- **אין כפילויות:** אינדקס unique על `ENTITY_ID` בכל טבלת יעד. לפני כתיבה נרשם `publish_started_at`; אחרי נפילה, שורה שהתחילה וכבר קיימת ביעד נחשבת שפורסמה. שורה שלא התחילה וה־id שלה קיים ביעד היא התנגשות אמיתית ונדחית.
- **שורה שנדחתה לא עוצרת את האחרות.** ה־Commit מסתיים כ־`failed` עם הסיבה לכל שורה, ואפשר לנסות שוב (`POST /api/commits/{id}/retry`).
- **תקלת חיבור** חוזרת לתור עם המתנה גדלה, עד `PUBLISH_MAX_ATTEMPTS`. סיסמה שגויה או מבנה שלא מתאים נכשלים מיד.
- **ביטול אישור** אפשרי עד שכתיבת השורה מתחילה.

### 10.1.1 טבלאות היעד ב־SDE

לכל טבלת יעד יש feature class לכל סוג גאומטריה: `<SDE_OWNER>.<KEY>_<POINT|LINE|POLYGON|MULTIPOINT|EMPTY>`, עד 30 תווים. `EMPTY` היא טבלה רגילה, בלי גאומטריה.

המגבלה נאכפת כבר בעריכת התקן: מפתח של טבלה חדשה עד 19 תווים (מקום ל־`_MULTIPOINT`), ושם פיזי של שדה עד 25 (מקום ל־`_TEMP`, שמתווסף בשינוי טיפוס של עמודה). שמות ארוכים שנקבעו לפני כן נשארים, והכתיבה נחסמת אם שם הטבלה המלא עובר 30.

לפני השורה הראשונה נבדקות כל טבלאות היעד של ה־Commit. הכתיבה נחסמת אם:

- חסרה טבלה או עמודה, טיפוס לא מתאים לתקן, או שיש עמודת חובה שאף שדה לא ממלא.
- אין אינדקס unique על `ENTITY_ID` לבדו.
- הטבלה מנוהלת ב־versioning או archiving, או שיש לה domains, subtypes, relationship classes או attribute rules. Esri לא תומכת בעריכת SQL עליהן.
- מערכת הקואורדינטות שונה מזו שבתקן.
- המבנה השתנה מאז שאושר (`sde_feature_classes`). המבנה מאושר אוטומטית בפעם הראשונה; שינוי דורש אישור מפורש ב־retry.

| טיפוס בתקן | עמודה ב־Oracle | הערה |
|---|---|---|
| מזהה (`is_id`) | `ENTITY_ID` ‏NVARCHAR2/VARCHAR2 | `{GUID}` באותיות גדולות |
| `text` | NCLOB / NVARCHAR2 | ערך ארוך מהעמודה נדחה |
| `short`, `long` | NUMBER שלם | הטווח נבדק ב־Mario |
| `double` | NUMBER עם scale / FLOAT | |
| `bool` | NUMBER שלם | 0/1 |
| `date` | TIMESTAMP | UTC; פורמט ISO בלבד. ‏Oracle DATE נחסם |
| `guid` | טקסט של 38 תווים ומעלה | |
| `wkt` | ST_GEOMETRY | X ו־Y בלבד |

עמודות editor tracking נכתבות במפורש, כי כתיבת SQL עוקפת את המנגנון. מספר השורה מגיע מ־`sde.gdb_util.next_rowid`, וה־SRID נקרא מהיעד ולא מונח מראש.

### 10.2 סנכרון תקן (סכימה)

יצירת טבלאות / שינוי מבנה ביעד הסופי:

1. משתמש / אדמין מגדיר desired schema ב־manage PG.
2. הבקאנד קורא ל־**Schema Sync Service**.
3. המיקרו־שירות מבצע את ה־DDL הנדרש מול Oracle (arcpy / SDE בתוך אותו שירות).
4. הבקאנד רושם הצלחה/כשל ומשקף במטא־דאטה.

כלי ArcGIS כבדים (arcpy / SDE DDL) חיים ב־Schema Sync Service; האפליקציה קוראת אליו ב־HTTP.

### 10.3 Leases

נשמרים ב־manage PG — בקרת מקביליות בין פרסום שורות, סנכרון סכימה ותחזוקה:

| | commit (publish שורות) | schema (סנכרון תקן) | maintenance |
|--|------------------------|---------------------|-------------|
| **commit** | לא (בלעדי מול עצמו; אפשר per טבלת יעד) | לא | כן |
| **schema** | לא | לא | לא |
| **maintenance** | כן | לא | כן (סוגים שונים) |

`schema` הוא stop-the-world להגדרות המאגר: ממתינים וחוסמים publishes חדשים. Lease עם heartbeat — קריא ל־UI ולניטור.

---

## 11. טכנולוגיות

### 11.1 Runtime

| רכיב | בחירה | הערה |
|------|--------|------|
| אפליקציה | **Next.js 16** (App Router: UI + Route Handlers) | `cacheComponents` + `partialPrefetching`; מסמך זה = צד השרת |
| שפה | TypeScript ≥ 5.1 | אנגלית בקוד; דרישת Next 16 |
| Runtime | Node.js ≥ 20.9 | ברירת מחדל של Cache Components; בלי `export const runtime` בנתיבים |
| ולידציית קלט | סכמות מוקלדות (למשל Zod) | מקור חוזה ה־API |
| לקוחות DB | Postgres client + Oracle client | שני PGs + Oracle; עטיפות רק ב־`core` |

### 11.2 מסדי נתונים וחיבורים

| Store | טכנולוגיה |
|-------|-----------|
| ניהול | PostgreSQL |
| עבודה | PostgreSQL + PostGIS |
| יעדים סופיים | Oracle |
| Pooling | PgBouncer (או מקביל) מול שני ה־PGs לפי צורך |

### 11.3 שירותים סמוכים

| רכיב | תפקיד |
|------|--------|
| Martin | MVT מ־work PG |
| Schema Sync µsvc | DDL ל־Oracle |
| S3 | קבצים |
| Redis | cache / rate limit |
| Proxy (nginx וכו') | TLS, ניתוב, `auth_request` ל־tiles |

---

## 12. ארכיטקטורת נתונים (Staging מול יעד)

### 12.1 היררכיית מאגר לוגית

חיה ב־**manage PG**; מגדירה את יעד הפרסום הלוגי:

```text
Catalog                        # מאגר
└── CatalogTable               # טבלת יעד — עליה התקן + שדה מזהה אחד (<key>_id)
        ├── geometry layer POINT
        ├── geometry layer LINE
        └── geometry layer POLYGON
```

לכל **טבלת יעד**: סכימת עמודות (מהתקן החי) + שדה מזהה אחד, `<key>_id`. סינון שורות — ב־Dataset / Workspace בלבד (לא ישות ניהול).

### 12.2 Staging של Dataset

נוצר ב־**work PG**; נרשם ב־physical registry ב־**manage PG** (מצביעים / שמות לוגיים→פיזיים).

ה־Workspace תמיד מול תצוגת העבודה. קוביות כותבות ל־staging עם lineage לפי חוזה הקוביה.

### 12.3 Desired מול Physical

- **Desired** — חוזה ב־manage PG (נגזר מהתקן של המאגר; בסיס להצעות ולפרסום עתידי).
- **Physical (work PG)** — טבלאות staging בפועל.
- **Physical (יעד חיצוני)** — טבלאות יעד; שינוי מבנה רק דרך Schema Sync Service (מחוץ להיקף ניהול התקן).
- הלקוח שולח מזהים לוגיים, לא identifiers של SQL.

### 12.4 מזהים

- מזהי מערכת: ULID, מוצגים כ־`MAR-…` / `PREFIX-ULID`.
- זהות לפרסום: `(טבלת יעד, source_id)`.

---

## 13. Commits, פרסום ו־Leases

### 13.1 Commit

יחידת פרסום מאושרת ב־manage PG: מי אישר, אילו שורות/טבלאות יעד, סטטוס הדחיפה ל־Oracle. ה־Workspace ממשיך על staging.

### 13.2 סדר ומקביליות

1. ברגע האישור נוצר Commit (+ נעילה/lease על המאגר לפי הצורך).
2. מקביליות מותרת ל־Commits עם `write_set` זר; חפיפה → המתנה.
3. ביצוע: batches אידמפוטנטיים של DML ל־Oracle + progress.

### 13.3 שלבי Publish

```text
בחירת שורות (staging) → ValidationSnapshot → בקשת אישור
  → אישור (הרשאת publish) → Commit
  → batches → Oracle (חיבור רגיל)
  → עדכון סטטוס (published / failed) + SSE
```

---

## 14. זהות, הרשאות ואישורים

פירוט מימוש זמני: [`identity-authz-plan.md`](./identity-authz-plan.md) (נמחק אחרי המימוש). המודל כאן הוא מקור האמת הקבוע.

### 14.1 מודל זהות

ב־manage PG:

```text
User
  ├── is_super_admin
  ├── global_permissions
  │
  └── Team Membership ── particular permissions (per team)
            │
            └── Team ── Catalogs
```

- משתמש משויך לצוות אחד או יותר.
- צוות משויך למאגר אחד או יותר — זה מקור **היקף** המאגרים למשתמש.
- **הרשאות פרטניות שייכות לחברות בצוות** (`team_member_permissions`) — לא למשתמש כולו. אותו משתמש יכול לקבל `publish` בצוות A ורק `view_datasets` בצוות B.
- על חברות בצוות יכול להיות **טייטל אופציונלי** (למשל «ראש צוות») — תווית בלבד, **לא** מעניק הרשאות.
- **Super Admin** (`is_super_admin`) עוקף כל הגבלת הרשאה (גלובלי, פרטני, ניהול משתמשים והרשאות), אחרי בדיקת `disabled`.

### 14.2 הרשאות

שני סוגי הרשאות — לא roles כטבלה ב־MVP, ולא grants נפרדים per-catalog בתוך צוות:

| סוג | איפה נשמר | איפה חל |
|-----|-----------|---------|
| **גלובלי** | על ה־User (`user_global_permissions`) | כלל המערכת |
| **פרטני** | על Team Membership `(team_id, user_id)` | רק מאגרים של **אותו** צוות |

**גלובלי (דוגמה):** `approve_field_standards` — אישור שדות בספרייה הגלובלית של התקן.

**הרשאות פרטניות:**

| פעולה | משמעות |
|-------|--------|
| `upload` | העלאת קובץ |
| `view_datasets` | צפייה בקבצים / דאטהסט |
| `update_table` | עדכון ועבודה על טבלה |
| `edit_catalog_schema` | עריכת מבנה / תקן מאגר (השינוי חל מיד, בלי גרסאות) |
| `manage_cubes` | ניהול קוביות במאגר |
| `publish` | הזרמה / פרסום **נתונים** (Commit) |
| `manage_permissions` | ניהול **כל** ההרשאות הפרטניות **בתוך אותו צוות בלבד** (כולל הענקת `manage_permissions` לאחרים/לעצמו) |

בדיקת הרשאה פרטנית על מאגר:

```text
∃ team T such that:
  user ∈ members(T)
  AND catalogId ∈ catalogs(T)
  AND membership(T, user) has action
```

אין «flag אחד לכל המאגרים של כל הצוותים». בלי שיוך צוות→מאגר — אין גישה למאגר גם אם יש אותה פעולה בצוות אחר.

`manage_permissions` בצוות T כולל גם (בנוסף ל־particular): צפייה ברשימת משתמשים שחברים ב־T; הוספת/הסרת חבר ב־T (כולל `title`); יצירת User חדש **רק** עם שיוך מיידי ל־T ובלי `is_super_admin` / global. רשימות אדמין (`GET /users`, `GET /teams`, `GET /teams/{id}`) ו־DTO מסוננים בשרת לפי סקופ (בלי לדלוף memberships מחוץ ל־T; מחוץ לסקופ → 404). `GET /teams/{id}/catalogs` זמין גם לחבר הצוות (לא רק למנהל הרשאות). CRUD של Team, שיוך team↔catalog, global permissions ו־`is_super_admin` — **Super Admin בלבד**.

נבדקות ב־**service** בכל use case; נקראות מה־DB (snapshot / memo בתוך request), **לא** מ־claims של JWT.  
מודולים אחרים קוראים רק דרך `identity` (`requireUser` / `assertCan`) — לא SQL הרשאות עצמאי.

### 14.3 אישור publish

בקשה → ממתין → אישור → Commit → דחיפת שורות ל־Oracle.  
אישור דורש `publish` על חברות בצוות שמקושר למאגר; מגיש הבקשה יכול לאשר אם עומד באותו תנאי (או Super Admin).

---

## 15. אבטחה, Auth ו־Audit

### 15.1 Authentication

| רכיב | חוזה |
|------|------|
| Access token | JWT קצר־חיים; זהות + `token_version` — **לא** רשימת הרשאות |
| Refresh token | אטום, hashed ב־DB, rotation; reuse → פסילת שרשרת |
| העברה | Cookies `HttpOnly` + `Secure` + `SameSite=Strict` |
| שלילה | `token_version++` |
| סיסמאות | Argon2id (או מקביל מאושר) דרך `core/security` בלבד |

### 15.2 גבול tiles

Martin מאחורי proxy + `auth_request` ל־Next.js. Role בלי `SELECT` ישיר — פונקציות tile; RLS כשכבה נוספת.

### 15.3 Upload

מגבלות גודל; magic bytes; checksum; quotas.  
**יעד:** מפתח S3 ממזהה פנימי דרך `core/storage`.  
**v1 (זמני):** קבצי מקור על דיסק temp (`UPLOAD_TEMP_DIR`) עד ש־S3 מחובר; אין לשמור נתיבי temp ב־API ללקוח.

### 15.4 SQL דינמי

אין identifiers חופשיים מהלקוח. רק registry / quote בטוח ב־`core/physical`. ערכים = bind params. DDL דינמי על work PG — רק דרך `core/physical`. DDL על Oracle — רק Schema Sync Service.

### 15.5 Audit

יומן append-only ב־manage PG; hash chain; ארכוב ל־S3.

---

## 16. Observability ו־Caching

### 16.1 לוגים ו־Tracing

לוגים מובנים עם `trace_id`, `run_id`, `dataset_id`, `catalog_id`, `commit_id`.  
OpenTelemetry מקצה לקצה על בקשת API + ביצוע SQL / קריאות µsvc.  
`trace_id` גם ב־Problem Details.

### 16.2 Metrics

| תחום | דוגמאות |
|------|---------|
| Next.js `/api` | latency, errors, rate-limit |
| Runs | משך, הצלחה/כשל, ביטולים לפי סוג פעולה |
| Cubes / SQL | משך statement, rows affected, timeouts |
| Publish | throughput מול Oracle, כשלי batch |
| Schema Sync | latency/errors מול µsvc |
| Tiles | latency, cache hit |
| DB pools | חיבורים לשני ה־PGs ול־Oracle |

### 16.3 Caching

Tiles לפי dataset/version; מטא־דאטה API ב־Redis עם invalidate בכתיבה.

---

## 17. Workflow Orchestrator

ה־Orchestrator הוא רכיב לוגי ב־`modules/workflows` (בתוך האפליקציה).

**Pipeline ו־Workflow:** Workflow = מסגרת מחזור־החיים של Dataset; Pipeline = רצף קוביות (§8) שניתן לשבץ כשלב ב־DAG או להריץ כמתכון עיבוד.

1. הגדרות workflow (גרסאות) למאגר / Dataset.
2. הרצה מתקדמת לפי השלמת Run / אירועי דומיין (נרשמים ב־manage PG).
3. כל צעד כבד = ביצוע SQL / Pipeline / publish / קריאת µsvc, עם מעקב Run.
4. Reconciliation קל למצבים תקועים (Run שנשאר `running` אחרי timeout וכו').

---

## 18. גבולות המוצר (אפליקציה אחת)

```text
Mario Next.js app     # אפליקציה אחת: UI + Route Handlers / API
  ├── UI              # מסכים ו־App Router UI
  └── server / API    # נושא המסמך: modules, core, sql/cubes, migrations, …
gitops (אופציונלי)    # מצב רצוי בקלאסטר — ריפו תפעולי
schema-sync           # מיקרו־שירות DDL ל־Oracle (arcpy) — השירות החיצוני היחיד מחוץ לאפליקציה
```

חוזה HTTP: OpenAPI בין **Client** ל־Route Handlers (+ Zod ב־`generated` לטפסים); Scalar (§27). **SSR** → DAL (`public.ts`, עם `React.cache` לקריאות בתוך request). Cache Components: בלי `dynamic` / `runtime` segment; cache מפורש רק ב־`'use cache'` כשמתאים. Server Actions — חריג לטופס פשוט בלבד. פירוט UI — מסמך הפרונט.

ה־UI **לא** מתואר במסמך זה מעבר לגבולות האלה (RSC→modules, HTTP/SSE/MVT) ולכך שהוא חלק מאותו Next.js.

---

## 19. Modular Monolith — עקרונות

### 19.1 שלוש שכבות קוד

```text
app/api (Route Handlers)     ─┐
_pages / *.server.ts (RSC)    ─┼─►  modules (DAL)  →  core
'use server' (Actions דקים)  ─┘
```

| שכבה | אחריות |
|------|--------|
| `app/` | App Router: נתיבי UI + Route Handlers / SSE / health |
| `_pages` / `*.server.ts` / Actions | גשר FSD↔DAL — בלי HTTP פנימי |
| `modules/` | Bounded contexts = **DAL** (authz + DTO) + לוגיקה עסקית |
| `core/` | תשתית רוחבית; **לא** מייבא modules |
| `sql/` | נוסחאות קוביות ופונקציות DB — נטענות דרך `core` / מודול processing |

### 19.2 כללי תלות (נאכפים ב־CI)

1. כניסות ל־`modules`: Route Handlers, גשר SSR, ו־Server Actions דקים; אחר כך `modules → core`; `core` לא מייבא modules.
2. מודול מייבא מודול אחר **רק** דרך `public.ts`.
3. `public.ts` חושף DAL ל־RSC/Actions: DTO מינימלי; קריאות קריאה ב־`React.cache`.
4. לוגיקה טהורה (בלי DB / Next / S3) חיה תחת `service/` — לא כשם שורש נפרד (`domain.ts` וכו').
5. DDL דינמי ל־staging — רק ב־`core/physical`.
6. קריאות Oracle / Schema Sync / S3 — רק דרך עטיפות `core`.
7. Client (FSD ללא `.server`) לא מייבא `modules`/`core` — OpenAPI → `/api`; Zod לטפסים מ־`generated`.
8. Server Action לא מחליף Route Handler שכבר ב־OpenAPI / SSE / Idempotency / If-Match.
9. תחת Cache Components: אין `export const dynamic` / `revalidate` / `fetchCache` / `runtime` ב־`app/`; API מאומת נשאר דינמי כברירת מחדל.
10. שם חדש בשורש המודול — אסור; פיצול רק תחת `service/` / `repository/` / `schemas/` / `router/`.

### 19.3 שלד מודול אחיד

```text
modules/<name>/
├── public.ts         # DAL + ממשק למודולים אחרים; reads ב־React.cache
├── router.ts         # או router/ + index.ts — חיבור ל־Route Handlers, בלי לוגיקה
├── schemas.ts        # או schemas/ + index.ts — Zod + enums לחוזה HTTP (מקור ל־openapi:gen; בלי server-only)
├── service.ts        # או service/ + index.ts — use cases, authz, UoW + לוגיקה טהורה
├── repository.ts     # או repository/ + index.ts — גישת DB
├── errors.ts         # DomainError של המודול — רק אם יש
├── README.md         # אופציונלי (מומלץ) — סקירה קצרה בעברית (תפקיד, מקום בשרשרת, אילוצים)
└── tests/            # טסטי יחידה של המודול, בנתיב שמשקף את קובץ המקור
```

כשצריך **יותר מקובץ אחד** באותה שכבה — תיקייה + `index.ts` (לא כמה `*-service.ts` בשורש המודול). אותו כלל ל־`repository/` / `schemas/` / `router/`.  
גבול גודל: עד **350** שורות לקובץ תחת `modules/**` (בלי ריקות/הערות; `max-lines`) — פירוט ב־[`code-quality.md`](./code-quality.md) §3.  
הכלל נאכף ב־`pnpm lint` (`scripts/check-module-shape.mjs`): שמות שורש מותרים בלבד, לא קובץ ותיקייה באותה שכבה, `index.ts` בכל תיקיית שכבה, ו־`tests/` בכל מודול עם `service`.  
רשומת מיגרציית השלד הישן (`contract.ts` / `domain.ts` בשורש): [`module-shape-plan.md`](./module-shape-plan.md).

הרצת קוביה = קריאה מ־`processing` ל־SQL תחת `sql/cubes`.

---

## 20. עץ תיקיות — אפליקציית Next.js (דגש: צד שרת)

עץ זה הוא **אפליקציה אחת**. השורש נשאר דק: Next + סקריפטים + docs.
**כל צד השרת** חי תחת `src/backend/`. **כל צד ה־UI (FSD)** חי תחת `src/frontend/`.
תשתית deploy (compose / nginx / Martin / SeaweedFS) **אינה** חלק מריפו האפליקציה.

```text
./
├── package.json
├── next.config.ts                # cacheComponents + partialPrefetching (+ reactCompiler)
├── tsconfig.json                 # @/* → frontend; @/core|modules → backend
├── Makefile
├── .gitlab-ci.yml
├── proxy.ts                      # Next 16: ליד app/
├── app/                          # App Router דק — ניתוב בלבד (+ Route Handlers)
│   ├── (auth)/ …
│   ├── (app)/ …
│   ├── docs/api/                 # Scalar — תצוגת OpenAPI (§27)
│   └── api/                      # REST / SSE / internal → modules
│
├── src/
│   ├── frontend/                 # FSD — ראו docs/frontend/architecture.md
│   └── backend/                  # כל צד השרת במקום אחד
│       ├── core/                 # תשתית שרת — §21
│       ├── modules/              # bounded contexts — §22
│       ├── openapi/
│       │   ├── document.ts       # מרכיב OpenAPI מ־schemas + paths
│       │   ├── paths/            # רישום operations (method/path/responses)
│       │   └── openapi.yaml      # artifact נוצר (openapi:gen) — לא לערוך ביד
│       ├── sql/
│       │   ├── cubes/
│       │   ├── pipelines/
│       │   ├── functions/
│       │   └── manage/
│       └── migrations/
│           ├── manage/
│           └── work/
│
├── tests/                        # integration + עזרי בדיקה; טסטי יחידה של מודול ב־modules/<name>/tests/
│   ├── integration/
│   ├── msw/
│   ├── mocks/
│   └── helpers/
├── e2e/
├── scripts/
└── docs/
```

---

## 21. `core/` — תשתית רוחבית

```text
core/
├── config.ts                 # DSNs: manage PG, work PG, Oracle, Redis, S3, µsvc URL, timeouts
├── errors.ts
├── ids.ts                    # ULID / MAR-
├── storage.ts                # S3 — העטיפה היחידה
│
├── db/
│   ├── manage.ts             # Pool + Drizzle client ל־manage PG
│   ├── work.ts               # Pool + Drizzle client ל־work PG
│   ├── schema/               # Drizzle TS schema per store (manage / work)
│   ├── uow.ts                # Unit of Work per store (Drizzle transactions)
│   └── guards.ts             # אילוצי startup
│
├── oracle/                   # חיבור Oracle, קריאת מבנה היעד, INSERT (רק ל־publish worker)
├── physical/                 # DDL דינמי + resolver ל־staging ב־work PG
├── query/                    # Filter DSL, Selection, keyset
├── hashing/
├── sql/                      # טעינת קבצי SQL, גרסאות, execute עם binds
│
├── http/
│   ├── problems.ts           # RFC 9457
│   ├── idempotency.ts
│   ├── etag.ts
│   ├── sse.ts                # עזרי SSE + חוזה אירועים
│   └── rate-limit.ts
│
├── security/                 # jwt, סיסמאות, refresh אטום
├── schema-sync/              # לקוח HTTP ל־Schema Sync Service בלבד
└── observability/            # logging, trace context
```

**כלל עטיפה:** modules לא מדברים ישירות עם drivers/S3/µsvc — רק דרך `core`.

**Drizzle מול SQL-first:**  
- **טבלאות מובנות** (users, runs, …) — **רק Drizzle**: schema ב־`core/db/schema/{manage,work}`, מיגרציות ב־`drizzle-kit generate` / `pnpm migrate` (שני configs). אין runner מקביל, אין SQL ידני כמקור־אמת לסכמה, אין תיקיות legacy.  
- **עיבוד כבד / קוביות** — קבצי SQL תחת `sql/` דרך `core/sql` (SQL-first). לא לולאות שורה ב־TS ולא Drizzle query-builder במקום cubes.  
- **`pg`** — driver בלבד מתחת ל־Drizzle ב־`core/db`; אסור כ־API גישה ב־modules / scripts עסקיים.

---

## 22. `modules/` — Bounded Contexts

| מודול | אחריות |
|-------|--------|
| `identity/` | users, teams, team↔catalog, global permissions (User), particular permissions (Team Membership), JWT + refresh, `assertCan` |
| `catalog/` | הגדרות מאגרים, טבלאות יעד, leases, חוזה פרסום |
| `standards/` | ספריית שדות, שדות/ערכים/היררכיה לטבלת יעד, שאילתות VIEW עם גרסאות, snapshot חי של התקן + lookup |
| `schema/` | desired מול physical מול יעד חיצוני; Schema Sync (מחוץ להיקף ניהול התקן) |
| `workflows/` | הגדרות/גרסאות, orchestrator, הרצות workflow |
| `datasets/` | dataset, תצוגת עבודה, בחירת שורות, פעולות שורה, lineage |
| `uploads/` | uploads, inspect, ייבוא ל־staging (SQL/COPY כשאפשר); פורמטים ו־GDB — [ingestion-formats.md](./ingestion-formats.md) |
| `runs/` | הרצות אסינכרוניות: התקדמות, ביטול, SSE |
| `rules/` | ספריית כללים גלובלית (בדיקות וטרנספורמציות מילוי), קישורי כללים לשדות (מילוי ובדיקה), שיוך שורה לטבלה, והרצות על Dataset (שיוך ← מילוי עם בדיקת ערך מותר והיררכיה); בדיקה על שורות העבודה תחת `service/work-validation/` (בדיקות מערכת: טיפוס/גאומטריה דרך PostGIS/ערך מותר + נתיב; בדיקות `field_rules`; אזהרת `table_routes`; תוצאה בעמודה `validation_issues` של השורה; רצה אחרי כל כתיבה). מחליף את `suggestions/` ו-`validation/` |
| `processing/` | קטלוג קוביות, allowlist (כולל transforms לתקן), הרצת SQL cubes, Pipelines |
| `publishing/` | commits, תור הפרסום, ה־worker שכותב ל־Oracle, retry (האישור עצמו ב־`datasets/`) |
| `exports/` | ייצוא |
| `runs/` | מודל Run, SSE, polling, ביטול |
| `tiles/` | `/internal/authz/tile` |
| `audit/` | יומן append-only |
| `maintenance/` | GC, בדיקת drift קלה, ניקוי staging |

---

## 23. Entrypoints ותהליכים

| תהליך | תפקיד |
|-------|--------|
| **Next.js app** | UI + REST + SSE + tile authz + health/ready — תהליך הווב היחיד |
| **Martin** | MVT מ־work PG |
| **Publish worker** | כתיבת שורות מאושרות ל־Oracle; אותו קוד, פקודת הפעלה אחרת (`pnpm publish-worker`), בלי HTTP |
| **Schema Sync µsvc** | DDL ל־Oracle (שירות נפרד) |
| **CLI / scripts** | migrate, seed, כלי תחזוקה |

אותה אפליקציית Next.js מגישה UI ו־API. ה־publish worker נפרס לצידה מאותו ריפו.

### 23.1 מחזור חיים של האפליקציה (צד שרת)

1. טעינת הגדרות (fail fast אם חסר DSN).
2. Init pools: manage PG, work PG, Redis, S3 (חיבורי Oracle רק ב־publish worker).
3. Guards בסיסיים.
4. Route Handlers תחת `app/api` + tile authz פנימי; נתיבי UI באותה אפליקציה.
5. `/health` — התהליך חי; `/ready` — שני ה־PGs חובה; Redis/Oracle לפי מדיניות degraded.

---

## 24. Infra לפיתוח (מחוץ לריפו האפליקציה)

Compose / nginx / PgBouncer / Martin / SeaweedFS וכו' **לא נמצאים בריפו הזה**.  
ריפו האפליקציה מכיל רק את קוד Mario (`app/`, `src/frontend`, `src/backend`) ואת חוזי ה־SQL/OpenAPI תחת `src/backend/`.

סביבת הפיתוח המקומית (שירותים נלווים) מנוהלת בריפו/מקום נפרד לתשתית. האפליקציה מצפה לשירותים חיצוניים דרך `src/backend/core/config` (DSNs / URLs).

| שירות חיצוני | תפקיד |
|--------------|--------|
| Postgres manage | מטא־דאטה והרשאות |
| Postgres work (+ PostGIS) | staging / עיבוד |
| Redis | cache / rate limit |
| S3-compatible storage | קבצים |
| Martin | MVT |
| Schema Sync µsvc | DDL ליעדי Oracle |
| Reverse proxy | TLS / routing / tile auth_request |

Oracle בפיתוח: מופע ייעודי / stub לפי זמינות הצוות; ה־worker נבדק ב־`pnpm test-oracle` מול Oracle אמיתי עם תחליף לסכימת SDE; לא חלק מה־CI.

---

## 25. פרודקשן, Scaling ו־DR

### 25.1 טופולוגיה

```text
Reverse Proxy (TLS, routing, rate limit, tile auth_request)
 ├── Next.js app xN (UI + API; סטטלסי ככל האפשר; SSE sticky/timeout לפי infra)
 └── Martin xN
        └── work PG (+ HA)
Next.js app --> manage PG (+ HA)
Publish worker --> manage PG, work PG, Oracle (row INSERT)
Next.js app --> Schema Sync µsvc --> Oracle (DDL)
Object Storage (S3)
Redis (cache)
```

### 25.2 Scaling

| רכיב | איך |
|------|-----|
| Next.js app | אופקי; לשים לב ל־SSE (timeouts, sticky sessions או תשתית stream מתאימה) |
| Publish worker | אופקי; Commit אחד לתהליך, טבלת יעד אחת ל־Commit בכל רגע |
| Martin | אופקי מאחורי proxy |
| Manage / work PG | אנכי + HA / replicas לפי עומס קריאה |
| Schema Sync | scale נפרד; לרוב סריאלי / קיבולת נמוכה |
| Redis | יחיד ל־cache / rate limit; כשל = degraded (cache) / memory (auth limits) |

### 25.3 Backup / DR

גיבוי נפרד ל־manage PG, work PG, ומדיניות Oracle ארגונית. Versioning ב־S3. תרגילי restore תקופתיים.

---

## 26. חוזים רוחביים

### 26.1 HTTP

- Problem Details (RFC 9457).
- פעולות ארוכות: יצירת Run + **SSE** (ברירת מחדל) / **Polling** (fallback).
- `Idempotency-Key` על POSTs שיוצרים Run/Commit.
- `If-Match` / ETag → 412.
- רשימות גדולות: keyset pagination + Filter DSL.

### 26.2 אידמפוטנטיות

מפתחות יחידת עבודה נגזרים מישויות עסקיות (`commit_id+batch_id`, `dataset_version+cube`, …), לא ממזהה תור.

### 26.3 Physical / Query / SQL Cubes

DDL דינמי ל־staging — `core/physical`.  
Filter/Selection — `core/query`.  
תבניות קוביות — `sql/cubes` דרך `core/sql`.

ולידציות כבדות — SQL על work PG + snapshot ב־manage PG (§9).

---

## 27. OpenAPI ו־Scalar

### 27.1 מקור החוזה

סכמות Zod ב־`modules/*/schemas.ts` (או `schemas/`) + רישום paths תחת `src/backend/openapi/` הן מקור האמת. מהן **נוצר** מסמך יציב:

```text
modules/*/schemas + openapi/paths  →  pnpm openapi:gen  →  openapi.yaml
                                                          →  Scalar + gen-api + api-drift
                                                          └─► shared/api/generated/
                                                                (types + client + Zod לטפסי FSD)
```

`openapi.yaml` הוא artifact — **לא לערוך ביד**. `schemas` הוא משטח codegen (בלי `server-only`); router/service/public מייבאים ממנו ישירות. לקוח לא מייבא מ־`modules`.

### 27.2 מה מתועד לכל endpoint

לכל operation ב־OpenAPI:

| שדה | חובה |
|-----|------|
| `operationId`, `summary`, `description` | כן |
| `tags` לפי bounded context | כן |
| path / query / header params + schemas | כן |
| request body (כשיש) | schema מלא + דוגמה כשמועיל |
| responses | הצלחה + שגיאות רלוונטיות (`401`/`403`/`404`/`412`/`422` וכו') ב־Problem Details |
| SSE / Runs | תיעוד `run_id`, אירועי progress, ו־Polling מקביל |
| `security` | לפי חוזה ה־cookies / auth |

אין Route Handler בלי רשומה מלאה ב־spec.

### 27.3 הצגה ב־Scalar

- UI תיעוד: **Scalar** בנתיב ייעודי (למשל `app/docs/api`) שטוען את ה־spec מ־`/api/openapi` או מקובץ ה־yaml.
- Scalar מציג בלבד — לא משנה את החוזה.
- **dev / staging:** זמין לצוות. **production:** מאחורי auth פנימי או כבוי לפי מדיניות האבטחה.

### 27.4 אכיפה

- שינוי סכמה / route → עדכון `schemas` + `openapi/paths` באותו שינוי, ואז `pnpm gen-api`.
- CI: `openapi-drift` + `api-drift` + Spectral — נכשל אם ה־YAML או ה־generated לא תואמים למקור, או אם חסרים `description` / responses / schemas.

---

## 28. בדיקות כחלק מהארכיטקטורה

| שכבה | תפקיד |
|------|--------|
| unit | לוגיקה טהורה תחת `service/` (טסטים ב־`modules/<name>/tests/`) + helpers ב־`core` (טסטים ליד הקוד) |
| integration | שני ה־PGs האמיתיים; SQL של קוביות/ולידציה; DML ל־Oracle לפי סביבה; tile authz; לקוח Schema Sync (חוזה) |
| contract | snapshot חוזה API + שלמות תיעוד OpenAPI |

---

## 29. זרימה מקצה לקצה

```text
1. Auth + הרשאה פרטנית על חברות בצוות + היקף צוות→מאגר/dataset
2. Upload → S3; ייבוא ל־גלם ב־work PG (SQL/COPY)
3. Workspace על טבלת עבודה; שיוך לטבלאות יעד / הצעות ערכים
4. Cubes / Pipelines = SQL לפי שלב על work PG; progress ב־SSE/Polling
5. Validation snapshot
6. שליחה לאישור → אישור → Commit (manage PG)
7. Publish שורות → יעד חיצוני (חיבור רגיל) + עדכון סטטוס ב־staging
8. (בנפרד) סנכרון סכימה → Schema Sync µsvc — מחוץ להיקף ניהול התקן
9. Export / audit לפי הצורך
```

---

## 30. סיכום

Mario Backend הוא modular monolith על **Next.js + TypeScript**: API דק שמתזמר, מאשר ומדווח progress, ומעביר עיבוד כבד ל־**SQL** — בעיקר על **Postgres עבודה**. Pipelines מרכיבים רצף קוביות עם תנאים ל«קוביה גדולה».

שלושה stores:

1. **Postgres ניהול** — מטא־דאטה ומערכת  
2. **Postgres עבודה** — staging / Workspace / cubes  
3. **Oracle** — יעדים סופיים (DML רגיל לשורות; DDL דרך מיקרו־שירות)

מעקב פעולות ארוכות: **SSE + Polling**.  
חוזה HTTP ללקוח: **OpenAPI** + **Scalar**; `gen-api` כולל Zod לטפסי FSD.  
DAL = `modules/*/public.ts` (+ `React.cache` לקריאות בתוך request); SSR/Actions דקים בלי HTTP פנימי; Cache Components בלי `force-dynamic`/`runtime`.  
אפליקציית **Next.js אחת** (UI + שרת); מסמך זה מתאר את צד השרת בלבד.

</div>
