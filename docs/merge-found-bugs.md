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

# באגים וסיכונים שנמצאו לקראת האיחוד

> **הערה (27.12.2026):** המודולים `suggestions` ו-`validation` יוחלפו במודול `rules` (פישוט מנגנון הכללים). מסמך זה הוא תיעוד היסטורי של המיזוג; נתיבי הקבצים והשמות בו מתארים את המצב לפני כן.

2026-12-05. נבדק מול `feature/merge-processing` ‏(`9b61a8e`) ומול `origin/feature/processing` ‏(`a4ea7fe`).

**רמת הוודאות:** כל הממצאים מבוססים על **קריאת קוד**; אף אחד לא שוחזר בהרצה. «לבדיקה» = תלוי גם בהתנהגות שלא ווידאתי (ספרייה או סביבה).

**סטטוס (2026-12-05):** כל מה שמסומן «נסגר» מומש במרג' בבראנץ' העבודה. הנתיבים בטבלאות א ו־ב מעודכנים לשמות שאחרי האיחוד, חוץ מקבצים שנמחקו.

**באיחוד:** «נסגר» = השינוי שכבר מתוכנן מעלים את הבעיה. «נשאר» = לא מטופל (לפי העיקרון: לא מתקנים באיחוד).

## א. בקוד של `feature/processing`

| # | חומרה | הבעיה | היכן | באיחוד |
|---|---|---|---|---|
| P1 | גבוהה | כל משתמש מחובר יכול למחוק כל Dataset, כולל הטבלאות וההעלאות שלו | `uploads/service/delete-dataset.ts` | נסגר (הרשאות ה16) |
| P2 | גבוהה | כל משתמש מחובר רואה את רשימת כל ה־Datasets | `datasets/service/dataset.ts` ‏(`listDatasets`) | נסגר (ה16) |
| P3 | גבוהה | שרת האריחים מגיש כל טבלת `stg_raw_*` למי שיודע את שמה, בלי הרשאה (ידוע אצלם: ההרשאה «תגיע בהמשך») | `migrations/work/0002_dataset_tiles.sql`, ‏`datasets/public.ts` | נשאר. לטפל לפני `dev` |
| P4 | גבוהה | ייבוא GDB לא קורא נתונים: נוצרת שורת placeholder אחת, והייבוא נראה כמוצלח | `uploads/service/parsers/gdb.ts` | נשאר |
| P5 | גבוהה | Shapefile: קובץ ה־`.prj` לא נקרא והקואורדינטות מסומנות 4326. קובץ ברשת אחרת (למשל ITM) ימוקם שגוי | `parsers/shp.ts`, ‏`core/physical/staging-load-sql.ts` | נשאר |
| P6 | גבוהה | קובץ רב־שכבות: לכל שכבה זוג טבלאות תחת אותו Dataset, ומוצג רק האחרון. שאר השכבות מיובאות ולא נגישות | `core/physical/resolver.ts`, ‏`uploads/service/import-job.ts` | נשאר (ה8 בוטל) |
| P7 | בינונית | ביטול ייבוא משאיר את ההעלאה בסטטוס `importing`: אי אפשר לנסות שוב או למחוק אותה. ההרצה מסומנת `failed` ולא `cancelled`, והביטול נבדק רק בין שכבות | `uploads/service/import-job.ts` | נשאר. להרצות ההצעה הביטול ימומש אצלנו |
| P8 | בינונית | `TSV` מתקבל אבל מפוענח עם מפריד פסיק, כך שכל השורה נכנסת לעמודה אחת | `parsers/detect.ts`, ‏`parsers/csv.ts`, ‏`staging-sql.ts` | נשאר |
| P9 | בינונית | שתי עמודות מקור שמנורמלות לאותו שם (`Name`, `name`), או עמודה בשם `geom` / `mario_id`, יפילו את יצירת הטבלה | `uploads/service/inspect.ts` ‏(`suggestColumns`) | נשאר |
| P10 | בינונית | כישלון בקובץ רב־שכבות: הטבלאות נמחקות, אבל רשומות `physical_registry` של שכבות שהושלמו נשארות ומצביעות לטבלאות שאינן | `uploads/service/import-job.ts` | נשאר |
| P11 | בינונית | אחרי אתחול שרת, קריאה להרצה מתחילה את הייבוא מההתחלה; טבלאות מהניסיון הקודם נשארות | `runs/service/index.ts`, ‏`import-job.ts` | נשאר |
| P12 | בינונית | `associate` לא בודק סטטוס: שיוך חוזר יוצר Dataset נוסף. Dataset נוצר ומופיע ברשימה גם לפני ייבוא או אחרי שנכשל | `uploads/service/associate.ts` | נשאר |
| P13 | בינונית | פתיחת ZIP בלי מגבלת גודל או מספר קבצים (zip bomb) | `parsers/zip-extract.ts` | נשאר |
| P14 | נמוכה | מפתח idempotency ששימש להעלאה אחרת מחזיר את ההרצה שלה (ה־UI שולח מפתח אקראי) | `runs/service/index.ts` ‏(`createIngestionRun`) | נסגר חלקית: בדיקת התאמה נוספת (אפיון §7) |
| P15 | לבדיקה | `.xls` מותר בהעלאה, אבל הקריאה היא עם קורא XLSX | `parsers/detect.ts`, ‏`parsers/xlsx.ts` | נשאר |
| P16 | מגבלה | התקדמות ומשימות פעילות נשמרות בזיכרון התהליך: מניחים מופע שרת אחד | `runs/service/run-measurement.ts`, ‏`import-job.ts` | נשאר |
| P17 | סמוי | סינון מזהה עמודה לפי שם בלבד; בשם משותף לגלם ולעבודה, הגלם מנצח | `modules/filters/service.ts` | נסגר (אפיון §3), כי עם שדות תקן זה יקרה |

## ב. בקוד שלנו

| # | חומרה | הבעיה | היכן | באיחוד |
|---|---|---|---|---|
| M1 | גבוהה | `sde_password` מוחזר לכל מי שיש לו צפייה במאגר | `catalog/service/shared.ts` ‏(`toCatalogTableDto`), ‏`catalog/service/tables.ts` | **נשאר** |
| M2 | גבוהה | פעולות שורה והרצות הצעה טוענות את כל טבלת העבודה (ובהרצות גם את הגלם) לזיכרון | `datasets/service/rows-context.ts`, ‏`suggestions/service/runs/context.ts` | נסגר (אפיון §5–6) |
| M3 | גבוהה | אחרי הוספת שדה לתקן, קריאת Dataset קיים מבקשת עמודה שלא קיימת | `datasets/service/rows-context.ts` | נסגר (אפיון §4) |
| M4 | בינונית | הרצות הצעה מעדכנות שורות בלי בדיקת `row_version`, ועלולות לדרוס עריכה מקבילה | `suggestions/service/runs/column-run.ts`, ‏`value-run.ts` | נסגר (אפיון §6) |
| M5 | בינונית | שורה לא משויכת: שדה האב נלקח מהטבלה הראשונה בלבד; אם השדה לא קיים בה, הצמצום לפי אב לא חל | `suggestions/service/runs/value-apply.ts` ‏(`isUnassignedValueAllowed`) | **נשאר** |
| M6 | בינונית | «שכפול נקודת סוף קו» על שני עותקים של אותה שורת גלם בקריאה אחת יוצר את אותה נקודה פעמיים | `datasets/service/rows-actions.ts` | נסגר (אפיון §5) |
| M7 | בינונית | שכפולים מקבילים מחשבים אותו `instance_no`; אחד נכשל בשגיאת ייחודיות | `datasets/service/rows-actions.ts` | נסגר (אפיון §5) |
| M8 | בינונית | יצירת טבלאות `gen`/`wrk` לא אטומית: כישלון בשנייה משאיר את הראשונה | `core/physical/create-tables.ts` | נסגר (הגשר נמחק) |
| M9 | ביצועים | שיוך טבלה מריץ הצעות על כל ה־Dataset; ובהרצה נשלפת הגדרת שדה לכל שורה וקישור | `datasets/service/rows-actions.ts`, ‏`runs/column-run.ts` | נסגר (אפיון §5–6) |
| M10 | נמוכה | טבלאות ה־lookup של התקן ב־work נבנות, ולא מצאתי קוד שקורא אותן | `standards/repository/work-lookup.ts` | **נשאר** |
| M11 | נמוכה | העלאת הקונפיגורציה דורשת הגדרות S3 ו־Martin גם כשלא משתמשים בהן | `core/config.ts` | נסגר (הגרסה שלהם) |

## ג. לטיפול לפני מרג' ל־`dev`

- P3 (אריחים בלי הרשאה), P4–P6 (נתונים שגויים או לא נגישים), M1 (סיסמת SDE).
- AG Grid Enterprise: לא מצאתי הגדרת מפתח רישיון. לא באג, אבל דורש בירור.

## ד. כפילויות, שאריות ובעיות נוספות

מסקירה שאחרי המרג'. **לא תוקנו**: אינן נובעות מהמרג'. מומלץ לטפל ב־MR נפרד. הסקירה נעשתה בעזרת כלים (שימושים, גופי פונקציות זהים), ולא תופסת פונקציות שעושות אותו דבר בקוד שונה.

### כפילויות קוד

| # | מה מועתק | היכן | הצעה |
|---|---|---|---|
| D1 | `assertCanEditCatalogSchema`, ‏`throwStaleWrite` | `service/shared.ts` ב־`catalog`, ‏`standards`, ‏`suggestions`, ‏`validation` | מקום אחד (`identity` / `core`) |
| D2 | `requireIfMatch`, ‏`canApproveStandards` | `standards`, ‏`suggestions`, ‏`validation` | כנ"ל |
| D3 | `requireReadableCatalog`, ‏`requireEditableCatalog` | `standards/service/shared.ts`, ‏`suggestions/service/links.ts`, ‏`validation/service/links.ts` | helper משותף |
| D4 | `requireFieldInCatalog` | `standards/service/nodes.ts`, ‏`values.ts` | `standards/service/shared.ts` |
| D5 | `parentOf`, ‏`childrenOf`, ‏`edgesFor` | `standards/service/hierarchy.ts`, ‏`hierarchy-sanitize-path.ts` | ייבוא מקובץ אחד |
| D6 | `dataTypeSchema`; ‏`conditionsV1Schema` | `processing`, ‏`standards`, ‏`validation`; ‏`suggestions`, ‏`validation` | מקור אחד |
| D7 | הרשאה זהה בשני שמות: `canCreateGlobalRule`, ‏`canPossiblyEditCatalogSchema` | `entities/session`, ‏`features/manage-field-library` | פונקציה אחת |
| D8 | `useInvalidateStandard`; ‏`labelOf` | `entities/standard/api`; ‏`features/edit-catalog-standard/ui` | חילוץ |
| D9 | טעינת קובצי env | `scripts/migrate.mjs`, ‏`seed-admin.ts`, ‏`seed-e2e.ts`, ‏`test-integration.mjs` | קובץ עזר אחד |
| D10 | שתי דרכים לקרוא Problem Details ב־UI: `isProblem` (שלהם), ‏`ApiProblemError` (שלנו) | `shared/api/client.ts`, ‏`shared/api/problem.ts` | להתכנס ל־`ApiProblemError` |

### קוד ללא שימוש

| # | מה | היכן |
|---|---|---|
| U1 | `getAccessibleCatalogIds` | `identity/public.ts` |
| U2 | `getFieldDefinitionById`, ‏`listApprovedFields` | `standards/public.ts` |
| U3 | מפתחות copy: ‏`upload.rowEstimate`, ‏`upload.importedRowCount`, ‏`upload.stepCreateTablesDetail` (שלהם) | `shared/copy` |

### בעיות נוספות

| # | הבעיה | הערה |
|---|---|---|
| O1 | AG Grid Enterprise מציג «License Key Not Found» (מצב ניסיון) | נצפה בהרצה בדפדפן. **חובה לפני `dev`** |
| O2 | כותרות הגרידים הן שמות העמודות, ולא `label_he` / שם המקור | סטייה מהאפיון §3 |
| O3 | הרצות ההצעה רצות ברקע התהליך ולא ב־`after()` | סטייה מהאפיון §7 |
| O4 | `requireUploadCapability` יושב במודול `runs` אף שהוא בדיקת הרשאת העלאה | מקורו ב־`tools` שלהם |
| O5 | `openapi-lint`: אזהרות `oas3-unused-component` על סכמות שמוטמעות במקום להיות מופנות | אין שגיאות |
| O6 | מקטע OpenLayers (~133KB) קיבל תקציב גודל נפרד של 150KB; תקציב האפליקציה נשאר 600KB | אושר על ידי yosef |

</div>
