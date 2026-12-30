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

# Mario — תוכנית מימוש: זהות, ניהול משתמשים והרשאות

מסמך תכנון זמני למימוש מודול `identity`.  
נמחק אחרי המימוש — לא חלק מתיעוד הקבע.

**סטטוס:** מודל מעודכן אחרי סקירה — particular על Team Membership; `manage_permissions` = מנהל הרשאות מלא בצוות (בלי הגבלה על סוגי particular). מקור אמת למימוש; `architecture.md` / code-quality מיושרים אליו.

**מונח:** הישות העסקית היא **מאגר** (`Catalog` / `catalog_id` / `edit_catalog_schema`). `repository` הוא שם שכבת הגישה ל־DB בלבד.

---

## 1. מטרה

1. אימות (login / refresh / logout / me)
2. ניהול משתמשים
3. צוותים, חברות, ושיוך צוות↔מאגרים
4. הרשאות גלובליות (על User) + פרטניות (על Team Membership) + `assertCan`
5. Super Admin שעוקף הכול

---

## 2. מודל

### 2.1 ישויות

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
- צוות משויך למאגר אחד או יותר.
- **הרשאות פרטניות שייכות לחברות בצוות** — לא למשתמש כולו.
- אותו משתמש יכול לקבל `publish` בצוות A ורק `view_datasets` בצוות B.
- «ראש צוות» = `title` אופציונלי על החברות — **לא** ACL.

### 2.2 שני סוגי הרשאות

| סוג | איפה נשמר | איפה חל |
|-----|-----------|---------|
| **גלובלי** | על ה־User | כלל המערכת |
| **פרטני** | על Team Membership `(team_id, user_id)` | רק מאגרים של **אותו** צוות |

### 2.3 Super Admin

- דגל על המשתמש (`is_super_admin`).
- עוקף כל הגבלה (אחרי בדיקת `disabled`).
- מושבת → אין גישה גם אם SA.
- הענקת/הסרת SA: רק Super Admin אחר (לא דרך API של particular permissions).

### 2.4 הרשאות גלובליות (על User)

| קוד | משמעות |
|-----|--------|
| `approve_field_standards` | אישור שדות בספרייה הגלובלית של התקן |

Enum סגור בקוד; הרחבה = שינוי מכוון.

### 2.5 הרשאות פרטניות (על Team Membership)

| קוד | משמעות |
|-----|--------|
| `upload` | העלאת קובץ |
| `view_datasets` | צפייה בקבצים / דאטהסט |
| `update_table` | עדכון ועבודה על טבלה |
| `edit_catalog_schema` | עריכת מבנה / תקן מאגר (השינוי חל מיד, בלי גרסאות) |
| `manage_cubes` | ניהול קוביות במאגר |
| `publish` | הזרמה / פרסום **נתונים** (Commit) |
| `manage_permissions` | ניהול **כל** ההרשאות הפרטניות **בתוך הצוות הזה בלבד** (מנהל מלא בצוות) |

**כלל היקף:**

```text
assert particular(action, catalogId) ⇔
  ∃ team T such that:
    user ∈ members(T)
    AND catalogId ∈ catalogs(T)
    AND membership(T, user) has action
```

אין «flag אחד לכל המאגרים של כל הצוותים».

### 2.6 `manage_permissions` — סקופ צוות (חובה אבטחה)

הרשאה זו חיה על החברות בצוות T.

מי שיש לו `manage_permissions` ב־T הוא **מנהל הרשאות מלא בצוות**:

- יכול להעניק/להסיר **כל** `ParticularAction` לחברים ב־T — כולל `manage_permissions`, כולל לעצמו — בלי הגבלת «רק מה שכבר יש לו»
- עורך **רק** את `team_member_permissions` של חברים **ב־T**
- רק בתוך צוות T (לא צוותים אחרים של היעד)
- לא לגעת ב־global permissions
- לא להעניק/להסיר `is_super_admin`
- לא לשנות חברות/שיוך מאגרים אלא אם מוגדר use case נפרד עם בדיקה מתאימה

Super Admin: מנהל הכול בכל הצוותים + גלובלי.

### 2.7 מה *לא* במודל

- ❌ particular permissions על User (דבוקות לכל הצוותים)
- ❌ role/RBAC מלא (Roles כטבלה) ב־MVP
- ❌ overrides per-catalog בתוך צוות (אפשר בעתיד)
- ❌ טייטל כהרשאה
- ❌ self-register ציבורי

---

## 3. אלגוריתם בדיקה

```text
load AuthzSnapshot (once per entry flow)

assertCan(capability):
  if user.disabled → Unauthorized
  if user.is_super_admin → OK

  if global(action):
      OK iff action ∈ snapshot.global

  if particular(action, catalogId):
      OK iff ∃ teamId ∈ snapshot.teamsForCatalog[catalogId]
             such that action ∈ snapshot.membershipPermissions[teamId]
```

### 3.1 ניהול הרשאות של חבר בצוות T

```text
assertCanManageTeamMemberPermissions(actor, teamId, targetUserId):

  if actor.disabled → Unauthorized
  if actor.is_super_admin → OK (עדיין לא דרך זה מעניקים SA)

  if actor not member of teamId → Forbidden
  if actor membership lacks manage_permissions → Forbidden
  if target not member of teamId → Forbidden

  -- mutations only touch team_member_permissions for (teamId, targetUserId)
  -- actions must be ⊆ grantableParticularActions (3.2)
  -- full team grant authority: any ParticularAction including to self
```

### 3.2 אילו particular מותר להעניק (grantable)

ב־MVP: **כל** `ParticularAction` (כולל `manage_permissions`).  
מי שעבר `assertCanManageTeamMemberPermissions` (או SA) רשאי להעניק/להסיר כל אחת מהן לכל חבר ב־T, **כולל לעצמו**. אין כלל non-escalating.

גלובלי + SA: **רק Super Admin**, APIs נפרדים.

---

## 4. סכימת manage PG

מיגרציה: Drizzle schema ב־`core/db/schema/manage` → `migrations/manage/0000_init.sql` (drizzle-kit).

### 4.1 `users`

| עמודה | הערות |
|-------|--------|
| `id` | `createSystemId("USR")` |
| `email` | unique מנורמל (citext או `lower` unique) |
| `password_hash` | Argon2id |
| `display_name` | |
| `is_super_admin` | boolean, default false |
| `token_version` | int |
| `disabled_at` | null = פעיל |
| `created_at` / `updated_at` | |

### 4.2 `user_global_permissions`

| עמודה | הערות |
|-------|--------|
| `user_id`, `action` | PK מורכב; `action` = GlobalAction |
| `granted_by` | user id |
| `created_at` | |

CHECK / enum ב־DB כ־text+CHECK (גמיש למיגרציות).

### 4.3 `teams`

`id`, `name` UNIQUE, timestamps.

### 4.4 `team_members`

| עמודה | הערות |
|-------|--------|
| `team_id`, `user_id` | PK |
| `title` | text NULL — טייטל בלבד |
| `created_at` | |

אינדקס תומך: `(user_id, team_id)` אם לא מכוסה ע״י PK הפוך.

### 4.5 `team_member_permissions`

| עמודה | הערות |
|-------|--------|
| `team_id`, `user_id`, `action` | PK; FK ל־`team_members` |
| `granted_by` | |
| `created_at` | |

זו טבלת ההרשאות הפרטניות.  
מחיקת חברות → CASCADE מוחק permissions של החברות.

### 4.6 `team_catalogs`

| עמודה | הערות |
|-------|--------|
| `team_id`, `catalog_id` | PK |
| `created_at` | |

`catalog_id` text; FK ל־`catalogs` כשמודול `catalog/` קיים.  
אינדקס `(catalog_id, team_id)` לחיפוש הפוך.

### 4.7 `refresh_sessions`

| עמודה | הערות |
|-------|--------|
| `id` | PK |
| `user_id` | FK CASCADE |
| `token_hash` | UNIQUE |
| `family_id` | |
| `expires_at` | |
| `revoked_at` | null = פעיל |
| `replaced_by_session_id` | nullable |
| `created_at` / `last_used_at` | |

Rotation + reuse detection ב**טרנזקציה אחת** (ראה §7).

---

## 5. ניהול משתמשים וצוותים — מי יכול מה

| פעולה | מי |
|-------|-----|
| יצירה / השבתה / איפוס סיסמה / רשימת כל המשתמשים | Super Admin |
| הענקת/הסרת `is_super_admin` | Super Admin בלבד |
| הענקת/הסרת global permissions | Super Admin בלבד |
| עריכת particular של חבר בצוות T | מי עם `manage_permissions` **ב־T**, או SA |
| הוספת/הסרת חבר לצוות T | SA ב־MVP (אופציונלי בהמשך: גם `manage_permissions` ב־T) |
| שיוך צוות↔מאגר | Super Admin ב־MVP |
| `me` / display_name עצמי | המשתמש |
| revoke-sessions עצמי / ע״י SA | |

**Seed:** `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` — יוצר SA רק אם האימייל **לא קיים**.  
Idempotent: לא מאפס סיסמה, לא מחזיר disabled ל־enabled, לא כופה מחדש SA על משתמש קיים.

אין הרשמה ציבורית.

---

## 6. API פנימי

```ts
type GlobalAction = "approve_field_standards";

type ParticularAction =
  | "upload"
  | "view_datasets"
  | "update_table"
  | "edit_catalog_schema"
  | "manage_cubes"
  | "publish"
  | "manage_permissions";

type Capability =
  | { type: "global"; action: GlobalAction }
  | { type: "particular"; action: ParticularAction; catalogId: string };

requireUser(): Promise<AuthenticatedUser>
getAuthzSnapshot(): Promise<AuthzSnapshot>  // פנימי/public לפי צורך
assertCan(capability: Capability): Promise<void>
can(capability: Capability): Promise<boolean>
assertCanManageTeamMemberPermissions(teamId: string, targetUserId: string): Promise<void>
getAccessibleCatalogIds(): Promise<ReadonlySet<string>>
```

ייצוא לחוץ המודול **רק** מ־`public.ts`.  
`import "server-only"` על authz / service / repository.

---

## 6.1 דפוס קוד

### Service אוכף; HTTP דק

```ts
// modules/datasets/service.ts
export async function getDataset(datasetId: string) {
  const snap = await getAuthzSnapshot();

  // סינון בהיקף — לא "טען ואז גלה שאין גישה" כשניתן
  const dataset = await findAccessibleDataset({
    datasetId,
    accessibleCatalogIds: snap.catalogIds,
    isSuperAdmin: snap.user.isSuperAdmin,
  });
  if (!dataset) throw new NotFoundError(); // מונע IDOR / דליפת קיום

  await assertCanWithSnapshot(snap, {
    type: "particular",
    action: "view_datasets",
    catalogId: dataset.catalogId,
  });

  return toDto(dataset);
}
```

404 במקום 403 על משאב מחוץ להיקף — עדיין אחרי בדיקת היקף אמיתית.

### AuthzSnapshot

```ts
type AuthzSnapshot = {
  user: AuthenticatedUser;
  global: ReadonlySet<GlobalAction>;
  /** teamId → particular actions על החברות בצוות */
  membershipPermissions: ReadonlyMap<string, ReadonlySet<ParticularAction>>;
  /** catalogId → teamIds שמקשרים את המשתמש למאגר */
  teamsForCatalog: ReadonlyMap<string, readonly string[]>;
  /** איחוד מאגרים נגישים (לסינון רשימות) */
  catalogIds: ReadonlySet<string>;
};
```

טעינה: JWT → user (`token_version`, `disabled_at`) → global rows → memberships + permissions → team_catalogs.

`assertCan` particular:

```ts
const teams = snap.teamsForCatalog.get(catalogId) ?? [];
const ok = teams.some((teamId) =>
  snap.membershipPermissions.get(teamId)?.has(action),
);
```

### React.cache — גבולות

- `React.cache` = memo **בתוך** RSC render pass — לא Cache אוניברסלי לכל Route Handler / Server Action.
- ב־RSC: מותר לעטוף `getAuthzSnapshot` ב־`cache`.
- ב־Route Handler / Action: לטעון snapshot פעם בזרימה ולהעביר לפונקציות (`assertCanWithSnapshot(snap, …)`), או memo מקומי ברור לאותה קריאה.
- **אסור** `unstable_cache` / `'use cache'` על snapshot תלוי משתמש (דליפה בין משתמשים).

### רשימות + empty set

```ts
if (!snap.user.isSuperAdmin) {
  if (snap.catalogIds.size === 0) {
    return []; // חובה — אסור whereIn([]) שמוחק את הפילטר
  }
  query = query.whereCatalogIdIn([...snap.catalogIds]);
}
```

### מוטציית particular

```ts
export async function setTeamMemberPermission(input: {
  teamId: string;
  targetUserId: string;
  action: ParticularAction;
  enabled: boolean;
}) {
  await assertCanManageTeamMemberPermissions(input.teamId, input.targetUserId);
  // validate action ∈ grantable; UoW insert/delete team_member_permissions only
}
```

---

## 7. אימות (Authentication)

| Use case | התנהגות |
|----------|---------|
| login | email/password → JWT (`sub`+`token_version`) + refresh opaque → cookies |
| refresh | **טרנזקציה אחת**: מצא hash → תקף? → revoke ישן → insert חדש באותו `family_id`; שתי בקשות מקבילות — רק אחת מצליחה; reuse של ישן → revoke כל ה־family |
| logout | revoke סשן נוכחי + clear cookies |
| revoke-all | bump `token_version` + revoke כל refresh של המשתמש |
| me | user + global actions + (אופציונלי) סיכום memberships/permissions ל־UI — לא את כל ה־snapshot הפנימי |

Cookies: `HttpOnly` + `Secure` + `SameSite=Strict`.  
JWT לא מכיל הרשאות — ביטול מיידי דרך DB ב־snapshot.

CSRF מלא / Origin — מחוץ ל־MVP (Strict כבסיס); אפשר Origin check כ־SHOULD קצר בהמשך.

---

## 8. חוזה HTTP — MVP

### Auth
- `POST /api/auth/login|refresh|logout`
- `GET  /api/auth/me`

### Users
- `GET/POST /api/users`
- `GET/PATCH /api/users/{userId}`
- `POST /api/users/{userId}/revoke-sessions`
- `PUT/DELETE /api/users/{userId}/global-permissions` — **SA בלבד**

### Teams
- `GET/POST /api/teams`
- `GET/PATCH/DELETE /api/teams/{teamId}`
- `PUT/DELETE /api/teams/{teamId}/members/{userId}` — כולל `title`
- `PUT/DELETE /api/teams/{teamId}/catalogs/{catalogId}`
- `PUT/DELETE /api/teams/{teamId}/members/{userId}/permissions` — particular; דורש `manage_permissions` ב־T או SA

Problem Details + OpenAPI + gen-api.

---

## 9. מבנה קוד

```text
src/backend/modules/identity/
  public.ts
  router.ts
  schemas.ts         # Zod + enums ל־OpenAPI (בלי server-only)
  errors.ts          # DomainError אמיתיים בלבד
  service/           # use-cases + לוגיקה טהורה (policy / authz / require-user)
    auth.ts
    policy.ts
    authz.ts
    require-user.ts
    users.ts
    teams.ts
    shared.ts
    index.ts
  repository/        # Drizzle queries דרך @/core/db (לא pg ישיר)
    users.ts
    sessions.ts
    teams.ts
    shared.ts
    index.ts

src/backend/migrations/manage/0000_init.sql   # drizzle-kit out
scripts/seed-admin.ts                             # Drizzle seed
app/api/auth|users|teams/...
```

יעד צורה: [`module-shape-plan.md`](./module-shape-plan.md) §13. אין `domain.ts` / `contract.ts` / `auth/` / `authz/` בשורש.

---

## 10. שלבי מימוש

| שלב | תוכן |
|-----|------|
| **A** | מיגרציה: users, user_global_permissions, teams, team_members, team_member_permissions, team_catalogs, refresh_sessions |
| **B** | login / refresh (atomic) / logout / me + tests |
| **C** | OpenAPI auth + routes + seed-admin (idempotent) |
| **D** | AuthzSnapshot + assertCan + tests (כולל שני צוותים / הרשאות שונות) |
| **E** | Users + global permissions (SA) |
| **F** | Teams + members + catalogs + team_member_permissions APIs |
| **G** | check + smoke |

---

## 11. בדיקות חובה (authz + auth)

| תרחיש | תוצאה |
|-------|--------|
| SA | עובר הכול (אם לא disabled) |
| global בלי flag | 403 |
| `upload` בצוות A, ניסיון על מאגר של צוות B | 403 |
| אותו user: `publish` רק ב־A, `view` ב־B | בהתאם למאגר |
| `manage_permissions` ב־A, שינוי permissions ב־B | 403 |
| הענקת global / SA ע״י לא־SA | 403 |
| title בלי permissions | לא נותן כלום |
| disabled + JWT תקף | 401 |
| שתי refresh מקבילות לאותו token | רק אחת מצליחה |
| רשימה עם `catalogIds` ריק | `[]` לא unfiltered |
| גישה ל־dataset מחוץ להיקף | 404/403 אחרי סינון |
| Server Action בלי הרשאה | 403 |

---

## 12. מחוץ להיקף הגל

- UI ניהול משתמשים / צוותים (מסכי admin)
- MFA ל־SA
- מודול Audit מלא (מומלץ לוג מבני לשינויי הרשאות בהמשך קרוב)
- CSRF מלא
- Roles/RBAC טבלאי
- per-catalog overrides בתוך צוות
- FK ל־catalogs עד המודול
- tile authz / OAuth / שכחת סיסמה

**בוצע מחוץ לגל המקורי (UI auth gate):** דף `/login`, `proxy.ts` (אופטימי + silent refresh), guard ב־`(app)/layout`, `session-fetch` (401→refresh), logout ב־shell.

---

## 13. החלטות סגורות (למימוש)

1. Particular = `team_member_permissions`, לא על User.  
2. Global + SA על User.  
3. `manage_permissions` רק בתוך אותו `teamId` — ובתוכו **מנהל מלא** של כל particular (כולל לעצמו).  
4. טייטל ≠ הרשאה.  
5. שיוך team↔catalog ו־user↔team ב־MVP: **Super Admin**.  
6. Snapshot: memo בטוח לפי סוג entrypoint; אין cache בין בקשות.  
7. Seed idempotent — לא מאפס משתמש קיים.  
8. `architecture.md` / code-quality מיושרים למודל זה (particular על membership).

---

## 14. סיכום

גלובלי על המשתמש.  
פרטני על **חברות בצוות**.  
מאגרים דרך צוות.  
`assertCan` ב־service עם snapshot.  
ניהול הרשאות בלי אסקלציה בין צוותים; בתוך צוות — `manage_permissions` מלא.  
Super Admin עוקף; טייטל לא.
