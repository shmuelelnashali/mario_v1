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
<div dir="rtl">

# אפיון איחוד: Dataset, ‏Runs ו־Catalog (מסמך זמני)

> **הערה (27.12.2026):** המודולים `suggestions` ו-`validation` יוחלפו במודול `rules` (פישוט מנגנון הכללים). מסמך זה הוא תיעוד היסטורי של המיזוג; נתיבי הקבצים והשמות בו מתארים את המצב לפני כן.

2026-12-05. משלים את [תוכנית המרג'](./merge-processing-plan.md). **סטטוס: האפיון סגור, מוכן למימוש. לא מומש דבר.** הבאגים שנמצאו: [merge-found-bugs.md](./merge-found-bugs.md). מבוסס על קריאת הקוד של `origin/feature/processing` ‏(`a4ea7fe`) ושל הקוד שלנו. שום דבר לא הורץ.

## עיקרון מנחה: איחוד עם מינימום שינויים

- **לא מתקנים באיחוד קוד שגוי שלהם.** בעיות מתועדות בסעיף 12 ומועברות לצד השני.
- **משנים בקוד שלהם רק מה שנדרש** כדי שיעבוד עם שלנו: מונחים, חיבור לפונקציות ולמאגרים האמיתיים, תמיכה בעותקים, ומעבר של שערי ה־CI. לא מחלישים שערים.
- **הקוד שלנו הוא שמתיישר** מול המנגנונים שלהם (Dataset, ‏Runs, טבלאות פיזיות).

## 0. מה השתנה אחרי קריאת הקוד שלהם

| נושא | מה חשבתי | מה בקוד | השפעה |
|---|---|---|---|
| בחירה (ה18) | יש בחירה גם בגריד הגלם | בוחרים רק בגריד העבודה; הגלם נצבע לפיה, ושני הגרידים מסונכרנים שורה מול שורה | «בחירה בגלם» לא קיימת (ש28) |
| עותקים | שינוי מפתח וגרידים | כל השאילתה, ה־cursor, הבחירה והאיתור בנויים על `mario_id` כשורה | סעיף 3 |
| Dataset לכל שכבה (ה8) | שינוי בייבוא | `dataset_id` יחיד בהעלאה, בהרצה, באשף ובמחיקה | שינוי רחב בקוד שלהם; ה8 בוטל (סעיף 8) |
| סדר שורות | לפי הקובץ | לפי `mario_id` אקראי; אין מספר שורת מקור | אין ממה לבנות `ref_id` (סעיף 2) |
| שמות עמודות | לא נבדק | סינון מזהה עמודה לפי שם בלבד; בשם משותף הגלם מנצח | עם שדות תקן אמיתיים זה יקרה הרבה (סעיף 3) |
| הקוד שלנו | להעביר לטבלאות החדשות | פעולות השורה וההצעות טוענות את **כל** הטבלה לזיכרון | לא יעמוד בהיקפים שלהם (מנות של 100,000, מדידות על מיליון). צריך שכתוב (סעיפים 5–6) |

## 1. טבלאות ניהול (manage)

| טבלה | שינוי מול שלהם |
|---|---|
| `datasets` | `catalog_id` עם FK; ‏`name` ייחודי במאגר (משם הקובץ; שם תפוס מקבל « (2)»); `raw_columns` (שם מקור, שם פיזי, טיפוס); `work_columns` (שם פיזי של שדה); יורדים `repository_tables`, ‏`sub_table_id`, ‏`sub_table_columns` |
| `ingestion_uploads` | `repository_id` ← `catalog_id`; יורד `sub_table_id`; ‏`dataset_id` נשאר |
| `ingestion_layers` | ללא שינוי |
| `physical_registry` | ללא שינוי (`raw`, ‏`enrichment`) |
| `runs` | סוגי הצעה, `request_body`, ‏`result` (סעיף 7) |
| `dataset_selections` | המבנה נשאר; המזהים ב־`rounds` הם `row_id` |
| שלנו: `physical_tables`, ‏`async_runs`, ‏`datasets` | נמחקות |

## 2. טבלאות העבודה (work PG)

השמות `stg_raw_*` ו־`stg_enr_*` נשארים, כדי לא לגעת בפונקציית האריחים.

**גלם `stg_raw_*`:** כמו שלהם, ועוד `mario_row_no bigint`: מספר השורה בקובץ. נוצר כעמודת identity בטבלת הטעינה הזמנית, ומוסתר מהגרידים.

**עבודה `stg_enr_*`:**

| עמודה | הגדרה |
|---|---|
| `row_id` | `text` PK, ‏`gen_system_id('WRK')` |
| `mario_id` | `uuid not null`, ‏FK לגלם |
| `instance_no` | `smallint not null default 0`; ‏`>= 0` |
| `ref_id` | `text not null`: ‏`<dataset_id>-<mario_row_no>` |
| `target_table_id` | `text null` |
| `row_version` | `integer not null default 1` |
| `row_notes` | `jsonb not null default '{}'` |
| `sent_by`, `sent_at`, `approved_by`, `approved_at`, `approval_note` | ריקות באיחוד; check: שורה שנשלחה משויכת |
| עמודה לכל שדה תקן | `text` |

- מפתחות: unique ‏(`mario_id`, `instance_no`); אינדקס על `target_table_id`.
- זריעה בייבוא: שורה לכל שורת גלם (`instance_no = 0`), במנות כמו שלהם.
- **שמות שמורים לשדות תקן** (הקוד שלנו): עמודות המערכת שלמעלה, `mario_id`, ‏`mario_row_no`, ‏`mario_selected`, ‏`geom`, ‏`validation_status`.
- הפונקציה `gen_system_id` שלנו נשארת. פונקציות `try_cast_*` הוסרו עם מודל ה-Views הישן.

## 3. תצוגת העבודה, בחירה ומפה

- **שורה בתצוגה = שורת עבודה.** ‏`enr JOIN raw ON mario_id`, בסדר (`mario_id`, `instance_no`). עותק מופיע ליד המקור, ושורת הגלם שלו חוזרת בגריד הגלם, כך שהגרידים נשארים מיושרים.
- **Cursor:** מחרוזת אטומה המייצגת (`mario_id`, `instance_no`), במקום `uuid` ב־`after` וב־`page_cursor`.
- **מזהה שורה בגרידים:** `row_id`. כל שורה נושאת גם `mario_id`.
- **סינון:** רק עמודת עבודה ששמה זהה לעמודת גלם מקבלת מזהה `work:<col>`; כל השאר ללא שינוי. זה נדרש כי שדות התקן שלנו יתנגשו בשמות המקור.
- **בחירה:** checkbox לפי `row_id`; ‏«בחר הכל» נשאר חוק סינון.
- **איתור מהמפה:** הקלט `mario_id`; מוחזרים המיקום, ה־cursor וה־`row_id` של השורה הראשונה שעוברת את הסינון. ההדגשה לפי `mario_id`, כלומר כל העותקים.
- **מפה ואריחים:** ללא שינוי (ה19).
- **גריד העבודה:** נוספות עמודות טבלת יעד ומספר מופע. כותרות: `label_he` לשדות, שם המקור לעמודות הגלם.
- **ביצועים:** האופטימיזציה שלהם נשענת על סריקת המפתח של הגלם לבדו. אחרי השינוי צריך למדוד מחדש עמוד עמוק, איתור וספירת בחירה על מיליון שורות.

## 4. עמודות העבודה והתקן

- ביצירת Dataset: העמודות הן איחוד `physical_name` של השדות בכל הטבלאות הפעילות של המאגר, והרשימה נשמרת ב־`work_columns`.
- בקריאה ובפעולות: משתמשים בחיתוך של `work_columns` והתקן החי. זה גם מתקן באג קיים אצלנו, שבו שדה חדש בתקן מפנה לעמודה שלא קיימת.
- שדה שנוסף אחרי היצירה: לא קיים ב־Dataset הזה. שדה שהוסר: העמודה נשארת ומוסתרת.
- שיוך לטבלה שעמודת המזהה שלה לא קיימת ב־Dataset: ‏`409` (ש30).

## 5. פעולות שורה

| פעולה | שינוי |
|---|---|
| טעינה | רק השורות שב־`row_ids` (עד 500) ושורות הגלם שלהן |
| `set-target-table` | הלוגיקה נשארת. היום מריצים אחריה הצעות על **כל** ה־Dataset; להריץ רק על השורות ששונו |
| `duplicate`, ‏`duplicate-line-end` | `instance_no` הבא לפי `mario_id`, בטרנזקציה; בדיקת «אותה נקודה» בשאילתה |
| `remove` | עותקים בלבד, כמו היום |
| עריכת תא | כמו היום, עם `If-Match` |
| אפשרויות לשדה | בלי לטעון שורות |
| תצוגה מקדימה של View | הוסרה; שאילתות VIEW ירוצו מול SDE |

## 6. הרצות הצעה

- מעבר על השורות **במנות** לפי cursor (עבודה + גלם), ועדכון כל מנה בטרנזקציה. שדות התקן נטענים פעם אחת (היום שאילתה לכל שורה וקישור).
- עדכון מותנה ב־`row_version`; שורה ששונתה בינתיים נספרת כ«דולגה».
- **הפניה לגלם:** לפי שם עמודת המקור (`raw_columns` ממפה לשם הפיזי): `raw:<שם>` בתנאים, ו־`raw_field` בכללים. זה מחליף את `f_1…f_n`.
- **גאומטריה:** מקור גלם `geom` שמוחזר כ־WKT, כדי שאפשר יהיה למלא שדה `wkt`.
- ערכי גלם מטיפוסים אחרים נקראים כטקסט.
- שיוך טבלה ממשיך להפעיל הצעות עמודה וערך, כמו היום.
- **חוב:** האפיון (§9.3) מדבר על ביצוע set-based ב־SQL. באיחוד נשארת הלוגיקה ב־TypeScript במנות (ש29).

## 7. Runs

| נושא | החלטה מוצעת |
|---|---|
| `operation_type` | `ingestion_import`, ‏`table_assignment`, ‏`column_suggestion`, ‏`value_suggestion` |
| שדות חדשים | `request_body`, ‏`result` (גם ב־`RunDto`) |
| Idempotency | שלהם (משתמש + מפתח); אם המפתח שייך לסוג או Dataset אחר: ‏`409` |
| ביצוע | `after()` כמו שלהם; התקדמות לפי מנות; ביטול נבדק בין מנות, והסטטוס `cancelled` |
| הרצה תקועה | הצעות: אחרי 15 דקות בלי עדכון ← `failed` (כמו אצלנו). ייבוא: ההתנהגות שלהם, ללא שינוי |
| מקביליות | הרצת הצעה פעילה אחת ל־Dataset (ש34) |
| גישה | צפייה ו־SSE: היוצר, או `view_datasets` על המאגר; ביטול: היוצר או `update_table` (ש35) |

מגבלה קיימת אצלם: מדידות ההתקדמות והמשימות הפעילות נשמרות בזיכרון התהליך, כלומר מניחים מופע שרת אחד.

## 8. העלאה, שיוך, ייבוא ומחיקה

- **שיוך** (`catalog_id`): הרשאת `upload`, מאגר פעיל עם לפחות טבלה אחת שיש בה שדה מעבר למזהה, ויצירת Dataset כמו אצלהם. עמודות העבודה מגיעות מהתקן במקום מה־mock.
- **ייבוא:** הזרימה שלהם ללא שינוי, חוץ מיצירת טבלת העבודה (סעיף 2).
- **קובץ רב־שכבות:** ההתנהגות שלהם, ללא שינוי (ה8 בוטל): Dataset אחד להעלאה, ומוצג זוג הטבלאות האחרון. פעולות השורה וההצעות עובדות על אותו זוג (P6).
- **רשימת Datasets:** רק ממאגרים נגישים (super admin רואה הכל); מציגה שם ושם מאגר.
- **מחיקה:** הלוגיקה שלהם, בתוספת בדיקת הרשאה (ה16).
- **mock:** `catalog` שלהם, ‏`/api/repositories`, ‏`sub-tables` ו־`entities/repository` נמחקים; האשף בוחר מהמאגרים האמיתיים.
- **דמו:** טסט האינטגרציה `processing-query` יעבור ליצור זוג טבלאות בעצמו; טבלאות הדמו ו־`seed-processing-demo` נמחקים, באישור הצד השני.

## 9. API והרשאות

| Endpoint | הרשאה |
|---|---|
| רשימת Datasets (בצד השרת, `listDatasets`; אין endpoint) | `view_datasets`, מסונן |
| `POST /api/datasets/{id}/raw-rows/query`, ‏`enrichment-rows/query`, ‏`rows/locate`, ‏`features/*`, ‏`selection/*` | `view_datasets` |
| `DELETE /api/datasets/{id}` | `upload` |
| `/api/ingestion/uploads/*` | בעל ההעלאה; שיוך וייבוא גם `upload` |
| `POST /api/datasets/{id}/rows/{set-target-table,duplicate,duplicate-line-end,remove}` | `update_table` |
| `PATCH /api/datasets/{id}/rows/{rowId}/cells/{fieldKey}` | `update_table` |
| `GET /api/datasets/{id}/options` | `view_datasets` |
| `POST /api/datasets/{id}/suggestions/{table-assignment,column-suggestion,value-suggestion}` | `update_table` |

`POST /api/repos/{repoId}/datasets` (יצירה עם `seed_raw_rows`) יורד: Dataset נוצר רק מהעלאה. לטסטים יהיה helper זריעה.

## 10. מיפוי שמות ל־`Catalog`

| היום | אחרי |
|---|---|
| טבלאות `repos`, ‏`repo_tables`, ‏`repo_views`, ‏`repo_view_columns`, ‏`repo_view_column_sources`, ‏`team_repos` | `catalogs`, ‏`catalog_tables`, ‏`catalog_views`, ‏`catalog_view_versions` (במקום טבלאות העמודות), ‏`team_catalogs` |
| `repo_id`, ‏`repo_table_id` | `catalog_id`, ‏`catalog_table_id` |
| `edit_repo_schema` | `edit_catalog_schema` |
| קידומות `REP`, ‏`RTB` | `CAT`, ‏`CTB` |
| מודול `repos` | `catalog` |
| `/api/repos`, ‏`/api/teams/{id}/repos`, ‏`/repos` | `/api/catalogs`, ‏`/api/teams/{id}/catalogs`, ‏`/catalogs` |
| FE: ‏`entities/repo`, ‏`widgets/repo-shell`, ‏`_pages/repo*`, ‏`features/*repo*` | אותם שמות עם `catalog` |
| `FieldTypesCatalog`, ‏`TransformsCatalog` | `FieldTypesOptions`, ‏`TransformList` |
| טקסט בעברית | «מאגר», בלי שינוי |

## 10א. יישור פונקציות ומונחים בין הצדדים

| אצלהם | אחרי האיחוד | איפה משנים |
|---|---|---|
| `getUserFromRequest`, ‏`assertCanForRequest` | `getUserFromRequest` הוחלף ב־`requireUserFromRequest` (היה כינוי כפול); `assertCanForRequest` נוסף ל־`identity` | שני הצדדים |
| `@/modules/auth` | `@/modules/identity` | ייבוא אצלהם |
| `repositoryId` ב־`Capability`; ‏`getAccessibleRepositoryIds` | `catalogId`; ‏`getAccessibleCatalogIds` | שני הצדדים |
| `AUTH_ACCESS_TTL_MINUTES`, ‏`accessMaxAgeSeconds` | עוברים ל־`identity` | שלנו |
| `listRepositorySubTablesOrThrow` (mock) | טבלאות ושדות מ־`catalog` ומ־`standards` | שלהם |
| `@/modules/tools` (`runsRouter`, ‏`createIngestionRun` וכו') | `@/modules/runs`, אותם שמות פונקציות | מעבר תיקייה |
| `createOrReuseRun` שלנו | מוחלף בפונקציות ה־Runs שלהם, בתוספת סוגי ההצעה | שלנו |
| `createDataset({ repositoryId, repositoryTables, workColumns })` | `createDataset({ catalogId, name, rawColumns, workColumns })` | שלהם |
| `resolveStagingTable` מול `getWorkTableName` | `resolveStagingTable`; ‏`gen`/`wrk` ← `raw`/`enrichment` | שלנו |
| `listGenRows`, ‏`listWorkRows`, ‏`updateWorkRow` ושאר `core/physical` שלנו | נשארים, מעל הטבלאות שלהם, לפי מזהים ובמנות | שלנו |
| `quoteIdent` בשני הצדדים (אותו pattern) | אחד, עם `ValidationError` שלהם | `core/physical` |
| `repository_id`, ‏`sub_table`, ‏`repositories` ב־DB, ‏API, קוד ו־copy | `catalog_id`, ‏`catalog_table`, ‏`catalogs`; בעברית «מאגר» | שלהם |
| רשומת ניווט `repositories` בלי קישור | מתאחדת עם «מאגרים» שלנו | שלהם |

**שינויים שנדרשים בקוד שלהם רק כדי לעבור את ה־CI:** רישום הנתיבים שלהם ב־Zod (אצלהם ה־YAML נכתב ידנית, וחלק מה־DTO הם טיפוסי TypeScript בלבד, כך שצריך לכתוב להם סכמות), העברת הטסטים ל־`tests/`, ותיקוני lint שיעלו. כמה יעלו נדע רק בהרצה.

## 11. משימות

**הכנות, על הקוד שלנו בלבד (כל אחת ירוקה בפני עצמה):**

| # | משימה | סיום | סטטוס |
|---|---|---|---|
| ה־1 | `Repo` ← `Catalog` (סעיף 10), כולל מיגרציות ותיעוד | `make ci`, ‏`pnpm migrate` על DB ריק | ✅ קומיט `11ec962` |
| ה־2 | פעולות שורה והצעות: גישה לשורות לפי מזהים ובמנות, מאחורי repository אחד; עדיין על הגשר | הטסטים הקיימים עוברים | ✅ קומיט `909dfc9` |

**המרג' (קומיט אחד, ירוק רק בסופו):**

| # | משימה | סיום | סטטוס |
|---|---|---|---|
| מ־1 | `git merge --no-commit`; ‏`identity`, ‏`validation`, ‏`runs`; קונפליקטים טקסטואליים; יישור לפי 10א | אין סימונים | ✅ |
| מ־2 | סכמה ומיגרציות מאפס (סעיפים 1–2) | `pnpm migrate`, ‏`db:check` | ✅ |
| מ־3 | Runs מאוחד (סעיף 7) | טסטים של Runs | ✅ |
| מ־4 | העלאה מול `catalog` אמיתי (סעיף 8) | ייבוא CSV ו־GeoJSON מקצה לקצה | ✅ |
| מ־5 | תצוגת עבודה, בחירה, גרידים (סעיף 3); הסבת הטסטים `processing-query` ו־`map-features` | עותק מופיע ונבחר נכון; מדידה על מיליון שורות | ✅ |
| מ־6 | פעולות שורה והצעות (סעיפים 5–6) | טסט האינטגרציה מוסב ועובר | ✅ |
| מ־7 | API, ‏Zod, ‏OpenAPI, קליינט, הרשאות (סעיף 9) | `api-drift`, ‏`openapi-lint` | ✅ |
| מ־8 | טסטים ל־`tests/`, תיעוד, rules, ‏`.env.example` | `make lint` | ✅ |
| מ־9 | אימות מלא | `make ci`, אינטגרציה, e2e, בדיקה ידנית | ✅ |

מ־5 ו־מ־6 הן הגדולות והמסוכנות. `make typecheck` צפוי לעבור רק אחרי מ־7.

## 12. באגים וסיכונים

מרוכזים ב־[merge-found-bugs.md](./merge-found-bugs.md). באיחוד לא מתקנים קוד שגוי; נסגרים רק אלה שהשינוי המתוכנן מעלים ממילא.

## 13. החלטות על שאלות האפיון

| # | החלטה |
|---|---|
| ש28 | בוחרים רק בגריד העבודה, שורה־שורה; ליד עותק שורת הגלם מופיעה שוב |
| ש29 | הצעות ופעולות: TypeScript במנות עכשיו; SQL set-based אחרי האיחוד |
| ש30 | שדות וטבלאות שנוספו אחרי יצירת Dataset לא זמינים בו; שיוך לטבלה חדשה נדחה |
| ש31 | מאגר מוכן להעלאה: לפחות טבלה פעילה אחת עם שדה מעבר למזהה |
| ש32 | לא רלוונטית (ה8 בוטל) |
| ש33 | GDB ו־Shapefile לא מטופלים באיחוד (לפי העיקרון המנחה); מועברים לצד השני |
| ש34 | הרצת הצעה פעילה אחת ל־Dataset |
| ש35 | צפייה בהרצה: היוצר או `view_datasets`; ביטול: היוצר או `update_table` |
| ש36 | מוסיפים `mario_row_no` בשביל `ref_id` |
| ש37 | טבלאות הדמו מוחלפות בנתוני טסט, באישור הצד השני |

**אין שאלות פתוחות.**

## 14. סטטוס מימוש (2026-12-05)

הכנות ה־1, ה־2 ומשימות המרג' מ־1–מ־9 בוצעו. עברו: lint, טיפוסים, 854 טסטי יחידה ו־UI, ‏66 טסטי אינטגרציה, ‏e2e ‏(6), ‏api-drift, ‏openapi-lint, ‏sql-lint, ‏db-check, ‏semgrep, ותרחיש מקצה לקצה מול שרת חי.

**המרג' נכנס לקומיט** בבראנץ' העבודה.

**סקירת שאריות (אחרי המרג'):** הוסרו mocks של `/api/repositories`, טקסט UI עם `raw_row_id`, נתיב לקובץ לא קיים ב־`vitest.config`, ושמות `wrk` מהגשר; אוחדו פונקציות כפולות (פתרון הטבלאות וההרשאה ב־`datasets`, ‏`requireIdempotencyKey`, ‏`getUserFromRequest`), ושונה שם ה־router הכפול ל־`datasetViewRouter`.

**תקציב גודל:** מקטע OpenLayers הנטען רק במסך העבודה קיבל תקציב נפרד של 150KB (אושר); תקציב האפליקציה נשאר אז 600KB (הוגדל בהמשך ל־620KB).

**מדידה על מיליון שורות:** עמוד ראשון 3ms; עמוד עמוק לפי cursor ‏3ms; עמוד עמוק לפי offset ‏260ms; איתור ~150ms; ספירת בחירה ~290ms; זריעת טבלת העבודה 25 שניות.

**סטיות מהאפיון:**

- כותרות הגרידים הן שמות העמודות, ולא `label_he` / שם המקור (סעיף 3).
- הרצות ההצעה רצות ברקע התהליך, ולא ב־`after()` (סעיף 7).
- כלל `column` שנוצר דרך ה־API מחייב תנאי אחד לפחות (כלל קיים אצלנו, לא שונה).

</div>
