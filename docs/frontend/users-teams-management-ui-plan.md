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

# תוכנית UI: ניהול משתמשים, צוותים והרשאות

מסמך ביצוע **Frontend בלבד** למסך «משתמשים והרשאות».  
**חוזה, סקופ authz ושלבים B1–B4:** [`../backend/users-teams-admin-implementation-plan.md`](../backend/users-teams-admin-implementation-plan.md).  
**מודל זהות קבוע:** [`../backend/architecture.md`](../backend/architecture.md) §14.  
כפוף ל־[`architecture.md`](./architecture.md) / [`code-quality.md`](./code-quality.md).

**כלל ברזל:** אין קוד UI של המסך לפני נעילת שרת B4 (חוזה יציב + `api-drift` ירוק).  
**בראנץ:** `feat/users-teams-management`. **תאריך:** 23.11.2026.

---

## 0. למה המבנה הזה (נוחות ניהול + פרקטיקה)

| צורך | פתרון במסך |
|------|------------|
| ניהול גלובלי (SA): למצוא אנשים, לסנן לפי צוות/הרשאה, ליצור SA/globals | **טאב משתמשים** — טבלה + פילטרים בשרת |
| ניהול מבוזר: הרשאות שייכות ל־**חברות בצוות** | עריכת particular ממודאל משתמש (בחירת צוות + מתגים על membership) |
| מנהל צוות בלי אסקלציה | אותו מסך, נתונים כבר מסוננים מהשרת; בלי עמודות/פעולות SA |

זה דפוס People directory + Team cards. ה־API נשאר על membership; ה־UI עורך particular דרך מודאל משתמש (לא כשדה שטוח על User בלי צוות).

**הצגת הרשאות בטאב משתמשים:** צ׳יפים **מקובצים לפי צוות** (`memberships[]`), לא איחוד שטוח שמסתיר הקשר.  
**עריכת particular:** במודאל עריכת משתמש — בחירת צוות + Checkbox per action (PUT/DELETE על membership).

פירוט אימות הפרקטיקה וה־SoT התיעודי — במסמך השרת §0.

---

## 1. יעד מסך

`/admin/users` תחת «ניהול» → «משתמשים והרשאות» (ה־placeholder בסיידבר מקבל `href`).

1. טאב **משתמשים** — טבלה של משתמשים בסקופ; חיפוש; מיון; פילטר מרובה; מודאל הוספה.
2. טאב **צוותים** — כרטיסי צוותים; תפריט (עריכה / סינון חברים / מאגרים מקושרים / מחיקה); (SA) CRUD צוות + שיוך מאגרים.
3. השרת אוכף סקופ; ה־UI רק מסתיר רעש לפי `/me`.

---

## 2. ניווט ו־URL

| פריט | ערך |
|------|-----|
| סיידבר | מוצג אם SA או יש `manage_permissions` כלשהו |
| משתמשים | `/admin/users` |
| צוותים | `/admin/users/teams` |
| Deep link | `?user=` (עריכת משתמש); סינון צוות דרך `team_id` |
| פילטרים | `searchParams` בלבד (לא Zustand) |

---

## 3. טאב משתמשים

```text
[ חיפוש ] [ פילטרים ▾ ]                    [ + הוסף משתמש ]
chips פעילים…
DataTable: שם | אימייל | צוותים+הרשאות (per membership) | סטטוס | SA? | נוצר | ⋯
```

- עמודה SA / פילטרי global — **רק ל־SA**.
- חיפוש/מיון/פילטר → query של `GET /api/users` (חוזה שרת).
- מודאל יצירה: SA מלא; מנהל — `team_id` חובה מצוותים בניהול, בלי SA/global (כמו מטריצת השרת).
- עריכה רגישה (השבתה, סיסמה, SA, globals) — SA בלבד.

---

## 4. טאב צוותים

- כרטיסים מ־`GET /api/teams` (כבר מסונן).
- תפריט כרטיס: עריכת שם (SA); מעבר לטאב משתמשים עם `team_id`; מאגרים מקושרים; מחיקה (SA, עם אימות שם).
- יצירת צוות / שיוך מאגרים — **SA בלבד**.
- הוספה/הסרת חבר ו־particular — ממודאל משתמש (לא פאנל צוות נפרד).

---

## 5. FSD

```text
app/(app)/admin/users/(+ teams/)
_pages/admin-users/
entities/user/  entities/team/
entities/session/          # canAccessUsersAdmin, …
features/manage-users/
features/manage-teams/
features/manage-team-catalogs/
widgets/app-shell/         # nav + breadcrumbs
shared/copy                # copy.adminUsers.*
```

Client → רק OpenAPI `generated` מ־`entities|features/*/api`.  
SSR → DAL/`initialData` לפי כללי הארכיטקטורה.  
טבלאות → `DataTable` בלבד. עברית → `shared/copy`.

---

## 6. שלבי UI (אחרי B4)

| שלב | תוכן |
|-----|------|
| **F1** | Routes, nav, skeleton, gate, tabs, copy |
| **F2** | טבלת משתמשים + memberships/permissions |
| **F3** | חיפוש/מיון/פילטרים ב־URL + cursor |
| **F4** | מודאל הוספה/עריכה |
| **F5** | טאב צוותים (כרטיסים) + particular במודאל משתמש |
| **F6** | בדיקות / e2e / axe / אזכור ב־architecture frontend אם חסר |

---

## 7. בדיקות UI

Unit ל־authz helpers ו־query מ־searchParams; component לטבלה/מודאל (SA vs manager); MSW; e2e לסקופ + axe + `dir=rtl`.

---

## 8. מחוץ להיקף (UI)

MFA, הזמנות, Roles UI, Audit, CSV, פרופיל אישי נרחב, דוחות ו-BI.

---

## 9. צ׳קליסט

- [x] B4 שרת סגור (מסמך backend)
- [x] F1 — routes, nav, shell, gate, tabs, copy
- [x] F2 — טבלת משתמשים + memberships/permissions
- [x] F3 — חיפוש + פילטרים/מיון ב־URL + cursor (load more)
- [x] F4 — מודאל הוספה + עריכה (patch; רגיש ל־SA)
- [x] F5 — טאב צוותים: כרטיסים + תפריט; מאגרים מקושרים; particular במודאל משתמש; (SA) CRUD צוות
- [x] F6 — unit/component בסיסי (gate, create schema/dialog, searchParams); אזכור ב־`docs/frontend/architecture.md`; e2e/axe נשאר לפריסת CI מלאה
- [x] Deep link `?user=`; סינון צוות ב־`team_id`
- [x] אין מדיניות authz שמופיעה *רק* כאן — SoT ב־`architecture.md` §14
