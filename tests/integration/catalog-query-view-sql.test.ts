import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { loadConfig } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import {
  catalogTables,
  catalogViewVersions,
  catalogViews,
  catalogs,
  fieldDefinitions,
  tableFields,
  teamCatalogs,
  teamMemberPermissions,
  teamMembers,
  teams,
  users,
} from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { catalogStandardRouter } from "@/modules/standards/router";
import type { SaveCatalogViewBody } from "@/modules/standards/schemas";
import {
  generateCatalogViewSql,
  listCatalogViewVersions,
  saveCatalogView,
} from "@/modules/standards/service";

describe("catalog VIEW SQL generation, saving, and deletion", () => {
  const userId = createSystemId("USR");
  const memberId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const teamId = createSystemId("TEM");
  const tableId = createSystemId("CTB");
  const shapeDefId = createSystemId("FLD");
  const shapeKey = `shp_${userId.slice(-8).toLowerCase()}`;
  const fieldKeys = ["entity_id", "last_update_mizpe", shapeKey];
  let db: ReturnType<typeof getManageDb>;
  let authRequest: (url: string, init?: RequestInit) => Request;

  // Field keys are unique across the library, so an existing definition is reused.
  async function sharedDefinitionId(key: string): Promise<string> {
    await db
      .insert(fieldDefinitions)
      .values({
        id: createSystemId("FLD"),
        key,
        labelHe: key,
        status: "approved",
        proposedBy: userId,
        decidedBy: userId,
        decidedAt: new Date(),
      })
      .onConflictDoNothing({ target: fieldDefinitions.key });
    const [row] = await db
      .select({ id: fieldDefinitions.id })
      .from(fieldDefinitions)
      .where(eq(fieldDefinitions.key, key));
    if (!row) {
      throw new Error(`Missing field definition ${key}`);
    }
    return row.id;
  }

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-view-sql-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT View SQL",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-view-sql-${catalogId}`,
      displayName: `it-view-sql-${catalogId}`,
      alias: `it-view-sql-${catalogId}`,
    });
    await db.insert(catalogTables).values({
      id: tableId,
      catalogId,
      key: "roads",
      displayName: "Roads",
      alias: "roads",
      sdeOwner: "sde",
    });
    const entityDefId = await sharedDefinitionId("entity_id");
    const updateDefId = await sharedDefinitionId("last_update_mizpe");
    await db.insert(fieldDefinitions).values([
      {
        id: shapeDefId,
        key: shapeKey,
        labelHe: "Shape",
        status: "approved",
        proposedBy: userId,
        decidedBy: userId,
        decidedAt: new Date(),
      },
    ]);
    await db.insert(tableFields).values([
      {
        id: createSystemId("TFD"),
        catalogId,
        catalogTableId: tableId,
        fieldDefinitionId: entityDefId,
        dataType: "guid",
        physicalName: "entity_id",
        isId: true,
      },
      {
        id: createSystemId("TFD"),
        catalogId,
        catalogTableId: tableId,
        fieldDefinitionId: updateDefId,
        dataType: "date",
        physicalName: "last_update_mizpe",
      },
      {
        id: createSystemId("TFD"),
        catalogId,
        catalogTableId: tableId,
        fieldDefinitionId: shapeDefId,
        dataType: "wkt",
        physicalName: "shape",
      },
    ]);
    const { authJwtSecret } = loadConfig();
    const accessToken = await issueAccessToken(
      { sub: userId, tokenVersion: 0 },
      authJwtSecret,
    );
    authRequest = (url, init = {}) =>
      new Request(url, {
        ...init,
        headers: {
          cookie: `${ACCESS_COOKIE}=${accessToken}`,
          ...(init.headers ?? {}),
        },
      });
  });

  afterAll(async () => {
    await db.delete(teams).where(eq(teams.id, teamId));
    await db.delete(catalogViews).where(eq(catalogViews.catalogId, catalogId));
    await db.delete(tableFields).where(eq(tableFields.catalogId, catalogId));
    await db
      .delete(catalogTables)
      .where(eq(catalogTables.catalogId, catalogId));
    await db
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.proposedBy, userId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db.delete(users).where(eq(users.id, userId));
    await db.delete(users).where(eq(users.id, memberId));
  });

  async function saveBody(name: string): Promise<SaveCatalogViewBody> {
    const generated = await generateCatalogViewSql(
      authRequest("http://localhost/x"),
      {
        catalogId,
        body: { name, table_ids: [tableId], field_keys: fieldKeys },
      },
    );
    return {
      name,
      alias: " Roads ",
      description: "",
      table_ids: [tableId],
      field_keys: fieldKeys,
      geometry_field_key: shapeKey,
      sql_text: generated.sql_text,
    };
  }

  function post(body: SaveCatalogViewBody) {
    return catalogStandardRouter.saveView(
      authRequest("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      catalogId,
    );
  }

  it("saves each submission as a new version and keeps earlier ones", async () => {
    const body = await saveBody("SAVE_VIEW");
    const response = await post(body);
    expect(response.status).toBe(201);

    const second = await saveCatalogView(authRequest("http://localhost/x"), {
      catalogId,
      body: { ...body, alias: "Roads 2", description: "Updated" },
    });
    expect(second.latest_version.version_number).toBe(2);
    expect(second.latest_version.description).toBe("Updated");
    expect(second.latest_version.created_by).toBe(userId);
    expect(second.latest_version.entity_status).toBeNull();

    const versions = await listCatalogViewVersions(
      authRequest("http://localhost/x"),
      { catalogId, viewId: second.id },
    );
    expect(versions.map((version) => version.alias)).toEqual([
      "Roads 2",
      "Roads",
    ]);
    expect(versions[1]?.description).toBeNull();
    expect(versions[1]?.fields.map((field) => field.field_key)).toEqual(
      body.field_keys,
    );

    const [stored] = await db
      .select({ sourceColumns: catalogViewVersions.sourceColumns })
      .from(catalogViewVersions)
      .where(eq(catalogViewVersions.id, second.latest_version.id));
    expect(stored?.sourceColumns).toContainEqual({
      table_id: tableId,
      field_key: shapeKey,
      physical_name: "shape",
    });
    expect(stored?.sourceColumns).toHaveLength(fieldKeys.length);
  });

  it("numbers concurrent saves of the same query consecutively", async () => {
    const body = await saveBody("RACE_VIEW");
    const saved = await Promise.all(
      [1, 2, 3].map(() =>
        saveCatalogView(authRequest("http://localhost/x"), {
          catalogId,
          body,
        }),
      ),
    );
    expect(new Set(saved.map((view) => view.id)).size).toBe(1);
    expect(
      saved.map((view) => view.latest_version.version_number).sort(),
    ).toEqual([1, 2, 3]);
  });

  it("rejects a name without the _VIEW suffix", async () => {
    const body = await saveBody("ROADS_VIEW");
    const response = await post({ ...body, name: "ROADS" });
    expect(response.status).toBe(422);
    const problem = (await response.json()) as {
      errors: { path: string; message: string }[];
    };
    expect(problem.errors).toContainEqual({
      path: "name",
      message: "name_suffix",
    });
  });

  function remove(viewId: string, versionId: string) {
    return catalogStandardRouter.deleteVersion(
      authRequest("http://localhost/x", { method: "DELETE" }),
      { catalogId, viewId, versionId },
    );
  }

  function storedViews(viewId: string) {
    return db.select().from(catalogViews).where(eq(catalogViews.id, viewId));
  }

  it("deletes only the chosen version and drops the query with its last one", async () => {
    const body = await saveBody("DROP_VIEW");
    const save = () =>
      saveCatalogView(authRequest("http://localhost/x"), { catalogId, body });
    const first = await save();
    const second = await save();
    const third = await save();

    const other = await saveCatalogView(authRequest("http://localhost/x"), {
      catalogId,
      body: await saveBody("OTHER_VIEW"),
    });
    expect((await remove(other.id, second.latest_version.id)).status).toBe(404);

    expect((await remove(first.id, second.latest_version.id)).status).toBe(200);
    const versions = await listCatalogViewVersions(
      authRequest("http://localhost/x"),
      { catalogId, viewId: first.id },
    );
    expect(versions.map((version) => version.version_number)).toEqual([3, 1]);

    expect((await remove(first.id, second.latest_version.id)).status).toBe(404);
    expect((await remove(first.id, first.latest_version.id)).status).toBe(200);
    expect((await remove(first.id, third.latest_version.id)).status).toBe(200);
    expect(await storedViews(first.id)).toHaveLength(0);
    expect((await remove(first.id, third.latest_version.id)).status).toBe(404);
  });

  it("lets a catalog editor read but not write VIEW queries", async () => {
    await db.insert(users).values({
      id: memberId,
      email: `it-view-member-${memberId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT View Member",
    });
    await db.insert(teams).values({ id: teamId, name: teamId });
    await db.insert(teamMembers).values({ teamId, userId: memberId });
    await db
      .insert(teamMemberPermissions)
      .values({ teamId, userId: memberId, action: "edit_catalog_schema" });
    await db.insert(teamCatalogs).values({ teamId, catalogId });
    const token = await issueAccessToken(
      { sub: memberId, tokenVersion: 0 },
      loadConfig().authJwtSecret,
    );
    const asMember = (method: string, body?: unknown) =>
      new Request("http://localhost/x", {
        method,
        headers: {
          cookie: `${ACCESS_COOKIE}=${token}`,
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const body = await saveBody("GUARD_VIEW");
    const saved = await saveCatalogView(authRequest("http://localhost/x"), {
      catalogId,
      body,
    });
    const scope = {
      catalogId,
      viewId: saved.id,
      versionId: saved.latest_version.id,
    };

    const listed = await catalogStandardRouter.listViews(
      asMember("GET"),
      catalogId,
    );
    expect(listed.status).toBe(200);
    const writes = await Promise.all([
      catalogStandardRouter.saveView(asMember("POST", body), catalogId),
      catalogStandardRouter.generateSql(
        asMember("POST", {
          name: body.name,
          table_ids: body.table_ids,
          field_keys: body.field_keys,
        }),
        catalogId,
      ),
      catalogStandardRouter.deleteVersion(asMember("DELETE"), scope),
    ]);
    expect(writes.map((response) => response.status)).toEqual([403, 403, 403]);
    expect(await storedViews(saved.id)).toHaveLength(1);
  });

  it("builds CREATE VIEW text from the catalog tables and fields", async () => {
    const result = await generateCatalogViewSql(
      authRequest("http://localhost/x"),
      {
        catalogId,
        body: {
          name: "ROADS_VIEW",
          table_ids: [tableId],
          field_keys: fieldKeys,
        },
      },
    );
    expect(result.sql_text).toContain("CREATE VIEW ROADS_VIEW AS");
    expect(result.sql_text).toContain("FROM SDE.ROADS ROADS");
    expect(result.sql_text).toContain("ROADS.ENTITY_ID AS ENTITY_ID");
    expect(result.sql_text).toContain(
      "ROADS.LAST_UPDATE_MIZPE AS LAST_UPDATE_MIZPE",
    );
    expect(result.sql_text).toContain("ROADS.SHAPE AS");
  });

  it("rejects oversized or unknown input when generating SQL", async () => {
    const generate = (body: unknown) =>
      catalogStandardRouter.generateSql(
        authRequest("http://localhost/x", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        catalogId,
      );
    const valid = {
      name: "ROADS_VIEW",
      table_ids: [tableId],
      field_keys: fieldKeys,
    };
    expect((await generate(valid)).status).toBe(200);
    expect(
      (await generate({ ...valid, table_ids: Array(501).fill(tableId) }))
        .status,
    ).toBe(422);
    expect(
      (await generate({ ...valid, field_keys: ["a".repeat(64)] })).status,
    ).toBe(422);
    expect((await generate({ ...valid, table_ids: ["CTB-NONE"] })).status).toBe(
      404,
    );
  });
});
