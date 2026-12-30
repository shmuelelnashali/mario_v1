import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray, sql } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import { users } from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import {
  listUsersAdmin,
  readSortValueFromUser,
  type SortOrder,
  type UserListSort,
} from "@/modules/identity/repository";

/** Cursor paging walks every user exactly once for each sort and order. */
describe("users list cursor paging", () => {
  const prefix = `it-paging-${createSystemId("USR").toLowerCase()}`;
  const ids = [0, 1, 2, 3].map(() => createSystemId("USR"));
  let db: ReturnType<typeof getManageDb>;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values(
      ids.map((id, index) => ({
        id,
        email: `${prefix}-${index}@example.com`,
        passwordHash: "x",
        displayName: `${prefix} ${index}`,
      })),
    );
    // Same millisecond, distinct microseconds: the case a ms-precision cursor loses.
    for (const [index, id] of ids.entries()) {
      await db.execute(
        sql`update users set created_at = '2030-01-01T00:00:00.123000Z'::timestamptz + ${index} * interval '1 microsecond' where id = ${id}`,
      );
    }
  });

  afterAll(async () => {
    await db.delete(users).where(inArray(users.id, ids));
  });

  const combos: Array<[UserListSort, SortOrder]> = [
    ["created_at", "asc"],
    ["created_at", "desc"],
    ["email", "asc"],
    ["email", "desc"],
    ["display_name", "asc"],
    ["display_name", "desc"],
  ];

  it.each(combos)(
    "returns each user exactly once when paging by %s %s",
    async (sort, order) => {
      const seen: string[] = [];
      let cursor: { sortValue: string; id: string } | undefined;
      for (let page = 0; page < ids.length + 1; page += 1) {
        const rows = await listUsersAdmin({
          q: prefix,
          sort,
          order,
          limit: 1,
          cursor,
        });
        const row = rows[0];
        if (!row) {
          break;
        }
        seen.push(row.id);
        cursor = { sortValue: readSortValueFromUser(sort, row), id: row.id };
      }
      expect([...seen].sort()).toEqual([...ids].sort());
    },
  );
});
