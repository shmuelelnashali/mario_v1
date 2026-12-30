# התקנת Mario ברשת סגורה

החבילה מתקינה את Mario על שרת Linux אחד, בלי גישה לאינטרנט. כל התוכנות נמצאות בתוך `images.tar`, ואין צורך להתקין בשרת Node או pnpm.

## מה צריך בשרת

- Linux בארכיטקטורת x86_64.
- Docker Engine ותוסף Docker Compose, מותקנים ופועלים.
- כ־15GB פנויים בדיסק, ועוד מקום לנתונים.
- פורט 443 פתוח מהמשתמשים אל השרת.
- שם לשרת ב־DNS הפנימי, למשל `mario.example.local`.

## התקנה ראשונה

מעתיקים את כל התיקייה לשרת, למשל אל `/opt/mario`, ומריצים:

```bash
cd /opt/mario
sudo sh install.sh mario.example.local admin@example.local
```

הסקריפט בודק שהקבצים לא נפגמו, טוען את ה־images, מייצר סיסמאות חדשות, יוצר את מסדי הנתונים ואת המנהל הראשון, ומפעיל הכול. בסוף מודפסת הכתובת. הסיסמה של המנהל נמצאת ב־`.env`, בשורה `ADMIN_PASSWORD`.

אם פורט 443 תפוס:

```bash
sudo HTTPS_PORT=8443 sh install.sh mario.example.local admin@example.local
```

## תעודת HTTPS

חובה HTTPS: בלי זה הדפדפן לא שומר את ההתחברות. בהתקנה נוצרת תעודה זמנית, והדפדפן יציג עליה אזהרה. לשימוש אמיתי מבקשים תעודה מהארגון, מחליפים את `certs/server.crt` ואת `certs/server.key`, ומריצים:

```bash
sudo docker compose restart nginx
```

## קובץ ההגדרות `.env`

נוצר בהתקנה וכולל סיסמאות. צריך לשמור לו עותק במקום מאובטח: בלי הסיסמאות שבו האפליקציה לא תתחבר למסדי הנתונים. שינוי של `ADMIN_PASSWORD` אחרי ההתקנה לא משנה את הסיסמה של משתמש קיים.

מפת הרקע כבויה. `BASEMAP_WMTS_URL` מתאים רק לשרת WMTS עם אותה שכבה ואותה חלוקה לאריחים כמו NASA GIBS.

## פעולות שוטפות

```bash
sudo docker compose ps               # מצב
sudo docker compose logs -f app      # לוגים
sudo docker compose stop             # עצירה
sudo docker compose up -d            # הפעלה
```

לא להריץ `docker compose down -v`: האפשרות `-v` מוחקת את כל הנתונים.

## גיבוי

```bash
sudo docker compose exec -T pg-manage pg_dump -U mario -Fc mario_manage > manage.dump
sudo docker compose exec -T pg-work pg_dump -U mario -Fc mario_work > work.dump
```

שני הקבצים שייכים זה לזה, ולכן מגבים אותם יחד ושומרים מחוץ לשרת. כדאי לתזמן את הגיבוי ב־cron ולנסות גם שחזור.

שחזור, **שמוחק את הנתונים הקיימים** ומחליף אותם בגיבוי:

```bash
sudo docker compose stop nginx app martin
sudo docker compose exec -T pg-manage dropdb -U mario --force mario_manage
sudo docker compose exec -T pg-manage createdb -U mario mario_manage
sudo docker compose exec -T pg-manage pg_restore -U mario -d mario_manage < manage.dump
sudo docker compose exec -T pg-work dropdb -U mario --force mario_work
sudo docker compose exec -T pg-work createdb -U mario mario_work
sudo docker compose exec -T pg-work pg_restore -U mario -d mario_work < work.dump
sudo docker compose up -d
```

## עדכון גרסה

מגבים, מעתיקים את קובצי החבילה החדשה על הקיימים, ומריצים `sudo sh install.sh` בלי פרמטרים. הקובץ `.env`, התעודה והנתונים נשמרים.

## מה לא כלול

- פרסום ל־Oracle/SDE: דורש הגדרות נוספות ותהליך נפרד (`publish-worker`).
- שירותי קבצים חיצוניים (`FILE_UPLOAD_SOURCES`).
- האפליקציה נמצאת ברשת Docker פנימית שאין ממנה יציאה, ולכן חיבור למערכות כאלה דורש גם שינוי ב־`compose.yaml`.

## בניית החבילה

במחשב עם אינטרנט ו־Docker, מתיקיית הפרויקט:

```bash
sh deploy/build-package.sh ../mario-offline-package
```
