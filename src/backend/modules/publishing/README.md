# publishing

## תפקיד

מעביר שורות שאושרו ליעד החיצוני (Oracle/SDE): רושם Commit לכל אישור, מחזיק את התור, ומריץ את ה־worker שכותב.

## מקום בשרשרת

`datasets` קורא ל־`approveIntoCommit` באישור שורות, ו־`uploads` ל־`closeDatasetCommits` לפני מחיקת Dataset.
ה־worker (`service/worker/`) רץ בתהליך נפרד, `pnpm publish-worker`, ולא מיוצא מ־`public.ts`: תהליך הווב לא טוען את הדרייבר של Oracle.
הזרימה המלאה, טבלת הטיפוסים ותנאי החסימה: [architecture.md §10](../../../../docs/backend/architecture.md).

## החלטות ואילוצים

הכתיבה היא insert בלבד. שורה שכבר ביעד לא מתעדכנת.
ה־Commit נרשם ב־`commit_outbox` באותה טרנזקציה עם סימון השורות, ומועתק ל־manage לפי ה־id שלו, כך שמותר להעתיק שוב.
`publish_started_at` נכתב לפני הכתיבה ליעד. הוא מה שמבדיל, אחרי נפילה, בין שורה שלנו שכבר נכתבה לבין id שמישהו אחר הכניס.
אם ה־commit ב־Oracle נכשל, השורות נשארות מסומנות כמי שהתחילו: אי אפשר לדעת אם נכתבו.
בעיה שדורשת אדם (`PublishError`, סיסמה, מבנה) לא מנוסה שוב. בעיית חיבור כן.
כל בדיקות המבנה רצות לפני השורה הראשונה.

## הפעלה

חובה `ORACLE_DATABASE_URL` (‏`host:port/service_name`, בלי משתמש וסיסמה). החשבון נלקח מטבלת היעד בקטלוג.
מסד ישן מ־12.1 דורש Oracle Client ו־`ORACLE_CLIENT_LIB_DIR`.
`SIGTERM` מסיים את ה־batch הנוכחי ומחזיר את ה־Commit לתור.

## בדיקות

`pnpm test-oracle` מריץ את ה־worker מול Oracle אמיתי, עם `tests/oracle/sde-emulation.sql` במקום סכימת SDE. הפונקציות של Esri עצמן לא נבדקות שם.
