// The publish worker against a real Oracle and both Postgres stores. The SDE
// parts are the stand-in of sde-emulation.sql: this proves the worker and its
// SQL, not Esri's own functions.
import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { getManageDb } from "@/core/db/manage";
import { commits } from "@/core/db/schema/manage";
import { getWorkDb } from "@/core/db/work";
import * as repo from "@/modules/publishing/repository";
import { getCommit, retryCommit } from "@/modules/publishing/service";
import { publishNext } from "@/modules/publishing/service/worker/run-worker";
import { cancelRun, getRun } from "@/modules/runs/public";

import {
  createPublishFixture,
  type PublishFixture,
  type PublishValues,
} from "../helpers/publish-fixture";
import {
  connectAdmin,
  createFeatureClass,
  dropFeatureClass,
  OWNER,
  OWNER_PASSWORD,
  readTarget,
  type Admin,
} from "./target";

const ROW: PublishValues = {
  title: "שלום",
  amount: "-12",
  active: "true",
  seen_at: "2026-01-02T03:04:05.678+02:00",
  geom_wkt: "POINT (35 32)",
};

let admin: Admin;
let fixture: PublishFixture;
let created: string[] = [];

async function setUp(rows: PublishValues[], sdePassword = OWNER_PASSWORD) {
  fixture = await createPublishFixture({ rows, sdeOwner: OWNER, sdePassword });
}

const className = (kind: string) => `${fixture.tableKey}_${kind}`.toUpperCase();

async function addClass(
  kind: string,
  options: Parameters<typeof createFeatureClass>[2] = {},
) {
  await createFeatureClass(admin, className(kind), options);
  created.push(className(kind));
}

async function approve(rowIds?: string[]): Promise<string> {
  const { commit_id: commitId } = await fixture.approve(rowIds);
  if (!commitId) throw new Error("expected a commit");
  return commitId;
}

const retry = (commitId: string, isAccepting = false) =>
  retryCommit(
    { request: fixture.request, commitId, idempotencyKey: randomUUID() },
    { accept_structure_change: isAccepting },
  );

/** One turn of the worker, on this Commit. */
async function publish(
  commitId: string,
  {
    batchSize = 100,
    maxAttempts = 5,
    signal = new AbortController().signal,
  } = {},
) {
  await getManageDb()
    .update(commits)
    .set({ availableAt: new Date(0) })
    .where(eq(commits.id, commitId));
  await publishNext({
    holder: randomUUID(),
    config: { batchSize, maxAttempts },
    signal,
  });
  return getCommit(fixture.request, commitId);
}

const count = async (kind: string) =>
  (await readTarget(admin, className(kind), "objectid")).length;

const entityIds = async () => {
  const result = await getWorkDb().execute<{ pub_id: string }>(
    sql`SELECT pub_id FROM ${sql.identifier(fixture.workTable)} ORDER BY row_id`,
  );
  return result.rows.map((row) => `{${row.pub_id.toUpperCase()}}`);
};

describe("publish worker", () => {
  beforeAll(async () => {
    admin = await connectAdmin();
  });

  afterEach(async () => {
    for (const name of created) await dropFeatureClass(admin, name);
    created = [];
    await fixture.dispose();
  });

  afterAll(() => admin.close());

  it("writes each row to the class of its geometry", async () => {
    await setUp([
      ROW,
      { geom_wkt: "MULTILINESTRING ((1 1, 2 2), (3 3, 4 4))" },
      { geom_wkt: "POLYGON ((0 0, 1 0, 1 1, 0 0))" },
      { ...ROW, geom_wkt: null, active: "no" },
    ]);
    for (const kind of ["POINT", "LINE", "POLYGON"]) await addClass(kind);
    await addClass("EMPTY", { hasShape: false });
    const commitId = await approve();

    const commit = await publish(commitId, { batchSize: 3 });

    expect(commit).toMatchObject({
      status: "completed",
      published_rows: 4,
      failed_rows: 0,
      error_message: null,
    });
    expect(await getRun(fixture.request, commit.run_id ?? "")).toMatchObject({
      status: "completed",
      progress: 100,
    });
    const [point] = await readTarget(
      admin,
      className("POINT"),
      `entity_id, title, amount, active, last_user, t.shape.srid AS srid,
       TO_CHAR(seen_at, 'YYYY-MM-DD HH24:MI:SS.FF3') AS seen_at,
       CASE WHEN last_update > SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '5' MINUTE
         THEN 'now' END AS edited`,
    );
    expect(point).toEqual({
      ENTITY_ID: (await entityIds())[0],
      TITLE: "שלום",
      AMOUNT: -12,
      ACTIVE: 1,
      LAST_USER: OWNER,
      SRID: 300001,
      SEEN_AT: "2026-01-02 01:04:05.678",
      EDITED: "now",
    });
    expect(await count("LINE")).toBe(1);
    expect(await count("POLYGON")).toBe(1);
    expect(
      await readTarget(admin, className("EMPTY"), "active, amount"),
    ).toEqual([{ ACTIVE: 0, AMOUNT: -12 }]);
  });

  it("writes texts and shapes of any length, next to each other", async () => {
    const lengths = [1, 1999, 2001, 4001, 32_768, 50_000];
    const ring = Array.from({ length: 3000 }, (_, i) => {
      const angle = (i / 3000) * 2 * Math.PI;
      return `${Math.cos(angle)} ${Math.sin(angle)}`;
    });
    const big = `POLYGON ((${[...ring, ring[0]].join(", ")}))`;
    await setUp(
      lengths.map((length, index) => ({
        ...ROW,
        title: "ש".repeat(length),
        geom_wkt: index % 2 ? big : "POLYGON ((0 0, 1 0, 1 1, 0 0))",
      })),
    );
    await addClass("POLYGON");

    expect(await publish(await approve())).toMatchObject({
      status: "completed",
      published_rows: lengths.length,
    });
    const rows = await readTarget(
      admin,
      className("POLYGON"),
      "title, DBMS_LOB.GETLENGTH(t.shape.points) AS bytes",
    );
    expect(
      rows.map((row) => String(row.TITLE).length).sort((a, b) => a - b),
    ).toEqual(lengths);
    expect(rows.filter((row) => Number(row.BYTES) > 48_000)).toHaveLength(3);
  });

  it("refuses bad rows with a reason and publishes the others", async () => {
    await setUp([
      ROW,
      { ...ROW, seen_at: "12/31/2026" },
      { ...ROW, title: "x".repeat(21) },
      { ...ROW, geom_wkt: "POINT Z (1 2 3)" },
    ]);
    await addClass("POINT", { title: "NVARCHAR2(20)" });

    const commit = await publish(await approve());

    expect(commit).toMatchObject({
      status: "failed",
      published_rows: 1,
      failed_rows: 3,
      error_message: "3 of 4 rows were refused; the others were published",
    });
    expect(commit.refused_rows.map((row) => row.reason)).toEqual([
      "seen_at is not a date as YYYY-MM-DD, with or without a time",
      "title is 21 characters long, the column holds 20",
      "The geometry has Z or M values, only X and Y are written",
    ]);
  });

  it("does not write a row twice after a crash, and reports a foreign one", async () => {
    await setUp([ROW, ROW, ROW]);
    await addClass("POINT");
    const commitId = await approve();
    const [written, foreign] = await entityIds();
    for (const id of [written, foreign]) {
      await admin.execute(
        `INSERT INTO ${OWNER}.${className("POINT")} (objectid, entity_id) VALUES (sde.next_id.NEXTVAL, :1)`,
        [id],
      );
    }
    await admin.commit();
    await getWorkDb().execute(
      sql`UPDATE ${sql.identifier(fixture.workTable)} SET publish_started_at = now() WHERE row_id = ${fixture.rowIds[0]}`,
    );

    const commit = await publish(commitId);

    expect(commit).toMatchObject({ published_rows: 2, failed_rows: 1 });
    expect(commit.refused_rows).toEqual([
      {
        row_id: fixture.rowIds[1],
        reason: "The target already holds a row with this id",
      },
    ]);
    expect(await count("POINT")).toBe(3);
  });

  it("writes nothing when one of the classes is missing", async () => {
    await setUp([ROW, { geom_wkt: "LINESTRING (1 1, 2 2)" }]);
    await addClass("POINT");
    const commitId = await approve();

    expect(await publish(commitId)).toMatchObject({
      status: "failed",
      error_message: `${OWNER}.${className("LINE")} does not exist`,
    });
    expect(await count("POINT")).toBe(0);
    expect((await fixture.stored()).some((row) => row.is_started)).toBe(false);

    await addClass("LINE");
    await retry(commitId);
    expect((await publish(commitId)).status).toBe("completed");
  });

  it("stops on a class that changed until the change is accepted", async () => {
    await setUp([ROW, ROW]);
    await addClass("POINT");
    await publish(await approve(fixture.rowIds.slice(0, 1)));
    await admin.execute(
      `ALTER TABLE ${OWNER}.${className("POINT")} ADD (extra NUMBER)`,
    );
    const commitId = await approve(fixture.rowIds.slice(1));

    const changed = await publish(commitId);
    expect(changed.status).toBe("failed");
    expect(changed.error_message).toContain("column EXTRA was added");

    await retry(commitId, true);
    expect((await publish(commitId)).status).toBe("completed");
  });

  it("fails at once on a wrong password", async () => {
    await setUp([ROW], "wrong");

    const commit = await publish(await approve());

    expect(commit.status).toBe("failed");
    expect(commit.error_message).toContain("ORA-01017");
  });

  it("waits and tries again when the target is away, up to a limit", async () => {
    await setUp([ROW]);
    await addClass("POINT");
    const commitId = await approve();
    const address = process.env.ORACLE_DATABASE_URL;
    process.env.ORACLE_DATABASE_URL = "127.0.0.1:1/none";
    try {
      expect(await publish(commitId, { maxAttempts: 2 })).toMatchObject({
        status: "ready",
        attempts: 1,
      });
      const last = await publish(commitId, { maxAttempts: 2 });
      expect(last.status).toBe("failed");
      expect(last.error_message).toContain("Gave up after 2 attempts");
    } finally {
      process.env.ORACLE_DATABASE_URL = address;
    }
  });

  it("stops between batches for a cancel, a shutdown and a held table", async () => {
    await setUp([ROW, ROW]);
    await addClass("POINT");
    const commitId = await approve();

    await repo.acquireTableLeases({
      tableIds: [fixture.ids.table],
      holder: "schema-change",
      leaseSeconds: 60,
    });
    expect(await publish(commitId)).toMatchObject({
      status: "ready",
      attempts: 0,
    });
    await repo.releaseTableLeases("schema-change");

    expect(
      await publish(commitId, { signal: AbortSignal.abort() }),
    ).toMatchObject({ status: "ready", attempts: 0 });

    const { run_id: runId } = await getCommit(fixture.request, commitId);
    await cancelRun(fixture.request, runId ?? "");
    expect((await publish(commitId)).status).toBe("cancelled");
    expect((await getRun(fixture.request, runId ?? "")).status).toBe(
      "cancelled",
    );
    expect(await count("POINT")).toBe(0);
  });
});
