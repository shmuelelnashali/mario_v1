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

# תוכנית שרת: השלמת ניהול משתמשים, צוותים והרשאות (גל אדמין)

מסמך ביצוע **בקאנד בלבד** לגל שמכין חוזה יציב למסך «משתמשים והרשאות».  
צד ה־UI: [`../frontend/users-teams-management-ui-plan.md`](../frontend/users-teams-management-ui-plan.md).

**מקור האמת הקבוע למודל:** [`architecture.md`](./architecture.md) §14 — מסמך זה הוא תוכנית מימוש זמנית; בסוף B4 מעדכנים את §14 (ולא משאירים מדיניות authz רק כאן או במסמך הפרונט).  
רקע היסטורי לגל הזהות הראשון: [`identity-authz-plan.md`](./identity-authz-plan.md) (מיועד למחיקה אחרי ייצוב).

**בראנץ:** `feat/users-teams-management` (מ־`feat/group-management`).  
**תאריך:** 23.11.2026.

**סדר:** B1→B4 ירוקים **לפני** כל קוד UI של המסך.

---

## תוכן עניינים

0. אימות מול מודל הפרויקט ופרקטיקה
1. מצב קיים מול פערים
2. מטריצת הרשאות יעד
3. חוזה HTTP יעד
4. קבצים ושלבי ביצוע
5. בדיקות חובה
6. מה נכנס ל־`architecture.md` ב־B4
7. החלטות
8. צ׳קליסט

---

## 0. אימות מול מודל הפרויקט ופרקטיקה

### 0.1 האם המבנה נכון ל־Mario?

| עיקרון ב־`architecture.md` §14 | התוכנית |
|-------------------------------|---------|
| Particular על **Membership**, לא על User | נשמר — אין «הרשאה פרטנית גלובלית על המשתמש» |
| היקף מאגרים דרך Team→Catalog | נשמר — לא מוסיפים grants per-catalog |
| `manage_permissions` = מנהל מלא של particular **בתוך T בלבד** | מורחב רק ל־list/create-member/create-user-מוגבל ב־T — בלי global/SA |
| Global + `is_super_admin` רק ל־SA | נשמר |
| Authz ב־service + snapshot; לא JWT claims | נשמר |
| מחוץ להיקף → 404 למניעת IDOR | נשמר ברמת get/list detail |

זה **לא** מודל Roles חדש — זו הפעלת האופציה שכבר הייתה בתוכנית הזהות («הוספת חבר גם ל־`manage_permissions`») + read models חסרים.

### 0.2 האם זו פרקטיקה מקובלת לניהול הרשאות מבוזר?

כן, לדפוס «org / team scoped administration» (בלי RBAC טבלאי):

| דפוס מקובל | אצלנו |
|------------|--------|
| Superuser / platform admin | `is_super_admin` |
| הרשאות מערכת רוחביות | `user_global_permissions` |
| יחידת ניהול מבוזרת (team/workspace) | `Team` + membership |
| יכולות על היקף היחידה | `ParticularAction` על החברות |
| מנהל יחידה בלי אסקלציה לפלטפורמה | `manage_permissions` ב־T |
| מניעת דליפה בין יחידות | סינון DTO לסקופ + 404 מחוץ להיקף |
| אכיפה בשרת; UI רק מסתיר | חובה בפרויקט |

שתי שכבות UI מקובלות לניהול נוח:

1. **מדד אנשים (Users)** — נוח ל־SA ולחיפוש גלובלי / פילטרים («מי יש לו publish?»).
2. **מדד צוות (Teams)** — המקום הנכון לעריכת particular (כי ההרשאה שייכת לחברות, לא לשורת User שטוחה).

שני הטאבים יחד = נוח לניהול גלובלי **וגם** לניהול מבוזר. עריכת מתגי particular צריכה להיות בעיקר בטאב צוותים (או מודאל per-membership), לא כאיחוד שטוח שמטשטש צוות.

### 0.3 איפה מתעדים מה

| נושא | מקום |
|------|------|
| מודל זהות + מטריצת «מי יכול מה» הקבועה | `docs/backend/architecture.md` §14 (**SoT**) |
| תוכנית ביצוע שרת לגל הזה (B1–B4) | **המסמך הזה** |
| תוכנית UI / FSD / מסכים | `docs/frontend/users-teams-management-ui-plan.md` |
| איכות קוד / OpenAPI / Drizzle | `docs/backend/code-quality.md` + `docs/code-quality.md` |
| גל זהות ראשון (היסטורי) | `identity-authz-plan.md` — לא מרחיבים שם מדיניות חדשה |

**אסור** שמדיניות authz חיה רק במסמך Frontend — זו הייתה הטעות בטיוטה הקודמת; תוקנה בפיצול הזה.

### 0.4 נקודות זהירות (נשארו מכוונות)

1. **יצירת User ע״י מנהל צוות** — הפרקטיקה המקובלת (workspace admin יוצר חבר) תקינה **אם** אסור SA/global וחובה שיוך ל־T. האלטרנטיבה המחמירה (רק SA יוצר User; מנהל רק משייך קיים) נדחתה לפי דרישת המוצר למודאל «הוסף משתמש» בסקופ.
2. **`GET /api/teams` מסונן** — היום «כל מאומת רואה את כל הצוותים». ליישור אדמין: SA=הכול; בעל `manage_permissions`=צוותים בניהול; אחר=`[]`. זה שיפור least-privilege; אין כיום UI תלוי ברשימה המלאה ללא-SA (שיוך team↔catalog / CRUD צוות = SA).
3. **איחוד צ׳יפי הרשאות בשורת User** — לתצוגה בלבד, **מקובצים לפי membership/צוות**; עריכה בטאב צוותים.

---

## 1. מצב קיים מול פערים

### 1.1 גמור

סכמה, auth, מוטציות users/teams/members/permissions/catalogs, `assertCan`/snapshot, טסטים בסיסיים, client מחולל למוטציות.

### 1.2 פערים חוסמים (P)

| # | פער |
|---|-----|
| P1 | `GET /users` דק + SA בלבד — אין סקופ/פילטר/הרשאות בשורה |
| P2 | אין DTO עשיר (memberships + permissions) |
| P3 | אין `GET` members / team catalogs |
| P4 | `usersGet` דק |
| P5 | הוספת חבר = SA בלבד (אופציית ה־MVP לא הופעלה) |
| P6 | יצירת משתמש = SA בלבד (אין create+attach למנהל) |
| P7 | `listTeams` לא מסונן לסקופ ניהול |
| P8 | `architecture.md` §14 עדיין מתאר את מגבלת ה־MVP הישנה לפעולות אדמין האלה |

---

## 2. מטריצת הרשאות יעד

| פעולה | Super Admin | מנהל הרשאות ב־T | אחר |
|-------|-------------|------------------|-----|
| `GET /users` (מסונן) | כל המשתמשים | חברי הצוותים שבהם יש לו `manage_permissions` | 403 |
| `POST /users` | מלא (אופציונלי SA) | User רגיל + `team_id` חובה ∈ סקופ; בלי SA/global | ❌ |
| `PATCH` רגיש (`disabled`/`password`/`is_super_admin`) | ✅ | ❌ | ❌ |
| `PATCH display_name` | ✅ | ✅ בסקופ | self |
| Global permissions | ✅ | ❌ | ❌ |
| Revoke sessions | ✅ / self | self בלבד | self |
| Member put/delete + title ב־T | ✅ | ✅ ב־T | ❌ |
| Particular put/delete ב־T | ✅ | ✅ ב־T (קיים) | ❌ |
| CRUD team / team↔catalog | ✅ | ❌ | ❌ |
| `GET /teams` | הכול | צוותים עם `manage_permissions` | `[]` |

**סקופ DTO למנהל:** רק memberships של `managedTeamIds`; בלי `global_permissions`; משתמשים שהם SA-ללא-membership-בסקופ — לא ברשימה (החלטה §7.11).

---

## 3. חוזה HTTP יעד

### 3.1 `GET /api/users`

Query: `q`, `team_id` (חוזר), `particular_action` (חוזר), `global_action` (SA), `is_super_admin` (SA), `disabled`, `sort`, `order`, `limit`, `cursor` (keyset).

פילטר מחוץ לסקופ: **נחתך עם הסקופ** (התעלמות מ־`team_id` שאין ל־actor עליו manage) — לא 404 על query.

תשובה: `{ items: UserListItem[], next_cursor }` כאשר כל פריט כולל `global_permissions` (ריק למנהל) + `memberships[{ team_id, team_name, title, permissions[] }]` מסונן.

### 3.2 `GET /api/users/{userId}`

אותה צורת ליבה. Authz: SA \| self \| בסקופ; אחרת 404.

### 3.3 `POST /api/users`

שדות נוספים: `team_id?`, `title?`, `particular_actions?`.  
טרנזקציה: user → membership → grants. מנהל: `team_id` חובה ∈ סקופ.

### 3.4 צוותים

| Endpoint | שינוי |
|----------|--------|
| `GET /api/teams` | סינון לפי §2 |
| `GET /api/teams/{teamId}/members` | **חדש** |
| `GET /api/teams/{teamId}/catalogs` | **חדש** |
| `PUT/DELETE .../members/{userId}` | גם `manage_permissions` ב־T |
| particular / CRUD team / team↔catalog | ללא שינוי מדיניות מעבר לתיעוד |

---

## 4. קבצים ושלבי ביצוע

```text
modules/identity/{schemas,router,public,errors,service/*,repository/*} — ראו [`module-shape-plan.md`](./module-shape-plan.md)
openapi/paths/{users,teams}.ts
app/api/teams/[teamId]/{members,catalogs}/route.ts
docs/backend/architecture.md §14   # ב־B4 בלבד
```

| שלב | תוכן | יציאה |
|-----|------|--------|
| **B1** | Domain טהור לסקופ + מדיניות create/list/member | טסטים בלי IO |
| **B2** | Read models + OpenAPI + gen-api | drift ירוק; אין דליפת memberships |
| **B3** | Write: member ל־manager; create+attach; patch מוגבל | 403/404/409 מכוסים |
| **B4** | עדכון `architecture.md` §14 + `make check` / openapi-lint / api-drift | חוזה נעול לפרונט |

---

## 5. בדיקות חובה

כמו בטיוטה הקודמת: SA list מלא; manager סקופ + אי־דליפה; create מוגבל; member cross-team נחסם; last-SA 409; פילטר+cursor יציב; שני managers מבודדים.

---

## 6. מה נכנס ל־`architecture.md` ב־B4

פסקה קצרה תחת §14 (לא מסמך נפרד קבוע):

- `manage_permissions` ב־T כולל: ניהול particular, צפייה ברשימת users שחברים ב־T, הוספת/הסרת חבר ב־T, יצירת User חדש **רק** עם שיוך מיידי ל־T ובלי global/SA.
- רשימות אדמין מסוננות בשרת לפי סקופ; DTO לא מדליף memberships מחוץ לסקופ.
- CRUD Team ו־team↔catalog ו־global/SA — נשארים Super Admin.

אחרי העדכון — המסמך הזה נשאר כהיסטוריית ביצוע / צ׳קליסט, לא SoT.

---

## 7. החלטות

| # | החלטה | סטטוס |
|---|--------|--------|
| 1 | B לפני UI | סגור |
| 2 | סקופ list users לפי `manage_permissions` | סגור |
| 3 | Manager create + `team_id` חובה | סגור |
| 4 | Manager member put/delete ב־T | סגור |
| 5 | פילטרים/מיון/keyset בשרת | סגור |
| 6 | תיעוד SoT ב־`architecture.md` §14 ב־B4 | סגור |
| 7 | מסמך זה = תוכנית שרת; UI במסמך frontend | סגור |
| 8 | `GET /teams` מסונן (SA / managed / `[]`) | סגור |
| 9 | בראנץ `feat/users-teams-management` | **סגור** |
| 10 | Manager לא רואה SA בלי membership בסקופ | **סגור** (דרך סינון membership ב־list) |

---

## 8. צ׳קליסט

- [x] אישור החלטות 9–10
- [x] B1–B4
- [x] `architecture.md` §14 עודכן
- [x] מסמך ה־UI מתחיל רק אחרי B4 (B4 נעול — מוכן ל־UI)
