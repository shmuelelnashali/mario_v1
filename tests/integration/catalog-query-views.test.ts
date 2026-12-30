import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

import { loadConfig } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import {
  catalogViewVersions,
  catalogViews,
  catalogs,
  users,
} from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { requireActor } from "@/modules/identity/public";
import {
  getCatalogViewVersion,
  listCatalogViewVersions,
  listCatalogViews,
  listFieldDefinitions,
  listTableFields,
} from "@/modules/standards/service";
import { loadCatalogViewsPage } from "@/modules/standards/service/views-page";

describe("catalog VIEW query list and versions", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const viewId = createSystemId("VWS");
  const otherViewId = createSystemId("VWS");
  const required = {
    sqlText: "CREATE VIEW ROADS_VIEW AS SELECT 1 FROM DUAL",
    geometryFieldKey: "geom",
  };
  const olderVersionId = createSystemId("VWV");
  const latestVersionId = createSystemId("VWV");
  let db: ReturnType<typeof getManageDb>;
  let authRequest: (url: string, init?: RequestInit) => Request;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-views-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Views",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-views-${catalogId}`,
      displayName: `it-views-${catalogId}`,
      alias: `it-views-${catalogId}`,
    });
    await db.insert(catalogViews).values([
      { id: viewId, catalogId, name: "ROADS_VIEW" },
      { id: otherViewId, catalogId, name: "PARKS_VIEW" },
    ]);
    await db.insert(catalogViewVersions).values([
      {
        ...required,
        id: createSystemId("VWV"),
        viewId: otherViewId,
        catalogId,
        versionNumber: 1,
        alias: "Parks",
      },
      {
        ...required,
        id: olderVersionId,
        viewId,
        catalogId,
        versionNumber: 1,
        alias: "Roads old",
        description: null,
      },
      {
        ...required,
        id: latestVersionId,
        viewId,
        catalogId,
        versionNumber: 2,
        alias: "Roads",
        description: "Current",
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
    await db
      .delete(catalogViewVersions)
      .where(eq(catalogViewVersions.catalogId, catalogId));
    await db.delete(catalogViews).where(eq(catalogViews.catalogId, catalogId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("lists each query by its latest version", async () => {
    const items = await listCatalogViews(authRequest("http://localhost/x"), {
      catalogId,
    });
    expect(items.map((item) => item.name)).toEqual([
      "PARKS_VIEW",
      "ROADS_VIEW",
    ]);
    expect(items[1]?.latest_version.id).toBe(latestVersionId);
    expect(items[1]?.latest_version.alias).toBe("Roads");
    expect(items[1]?.latest_version.version_number).toBe(2);
  });

  it("loads the same initial page data as the API", async () => {
    const request = authRequest("http://localhost/x");
    const { snap } = await requireActor(request);

    // Field definitions are global: a test file running in parallel may add
    // or remove one between the two reads, so read both again until they agree.
    await vi.waitFor(
      async () => {
        expect(await loadCatalogViewsPage(snap, catalogId)).toEqual({
          views: await listCatalogViews(request, { catalogId }),
          tableFields: await listTableFields(request, { catalogId }),
          definitions: await listFieldDefinitions(request),
        });
      },
      { timeout: 10_000, interval: 200 },
    );
  });

  it("returns no initial page data for a missing catalog", async () => {
    const { snap } = await requireActor(authRequest("http://localhost/x"));

    expect(await loadCatalogViewsPage(snap, createSystemId("CAT"))).toBeNull();
  });

  it("rejects a version stored under a different catalog than its query", async () => {
    await expect(
      db.insert(catalogViewVersions).values({
        ...required,
        id: createSystemId("VWV"),
        viewId,
        catalogId: createSystemId("CAT"),
        versionNumber: 3,
        alias: "Mismatch",
      }),
    ).rejects.toThrow();
  });

  it("returns a specific version and the version list newest first", async () => {
    const request = authRequest("http://localhost/x");

    const versions = await listCatalogViewVersions(request, {
      catalogId,
      viewId,
    });
    expect(versions.map((item) => item.id)).toEqual([
      latestVersionId,
      olderVersionId,
    ]);

    const older = await getCatalogViewVersion(request, {
      catalogId,
      viewId,
      versionId: olderVersionId,
    });
    expect(older.version_number).toBe(1);
    expect(older.alias).toBe("Roads old");
  });
});
