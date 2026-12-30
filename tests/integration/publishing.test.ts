// Real manage and work PG, no target database: from the approval to a Commit a
// worker can claim, and what may still be undone at each point.
import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { getManageDb } from "@/core/db/manage";
import { commits, runs } from "@/core/db/schema/manage";
import { commitOutbox } from "@/core/db/schema/work";
import { withManageUow } from "@/core/db/uow";
import { getWorkDb } from "@/core/db/work";
import { ConflictError } from "@/core/errors";
import {
  claimPublishRows,
  releasePublishRows,
  settlePublishRows,
} from "@/core/physical";
import { reopenRows } from "@/modules/datasets/service";
import { closeDatasetCommits } from "@/modules/publishing/public";
import * as repo from "@/modules/publishing/repository";
import {
  getCommit,
  listCommits,
  retryCommit,
} from "@/modules/publishing/service";
import { relayCommits } from "@/modules/publishing/service/relay";

import {
  createPublishFixture,
  type PublishFixture,
  type PublishValues,
} from "../helpers/publish-fixture";

const ROW: PublishValues = {
  title: "one",
  amount: "7",
  active: "true",
  seen_at: "2026-01-02T03:04:05Z",
  geom_wkt: "POINT (35 32)",
};

let fixture: PublishFixture;

async function setUp(rows: PublishValues[] = [ROW, ROW]) {
  fixture = await createPublishFixture({ rows });
  return fixture;
}

async function approveAll(): Promise<string> {
  const { commit_id: commitId } = await fixture.approve();
  if (!commitId) throw new Error("expected a commit");
  return commitId;
}

async function requireCommit(id: string) {
  const row = await repo.findCommit(id);
  if (!row) throw new Error("expected the commit in manage");
  return row;
}

/** Put the Commit first in line, before whatever other tests left waiting. */
async function claim(id: string, holder: string) {
  await getManageDb()
    .update(commits)
    .set({ availableAt: new Date(0) })
    .where(eq(commits.id, id));
  return repo.claimNextCommit({ holder, leaseSeconds: 60 });
}

const rowsScope = (commitId: string) => ({
  workTable: fixture.workTable,
  commitId,
  targetTableId: fixture.ids.table,
});

const claimRows = (commitId: string) =>
  claimPublishRows(rowsScope(commitId), {
    fieldKeys: ["title"],
    geometryField: "geom_wkt",
    limit: 10,
  });

const reopen = (rowIds: string[]) =>
  reopenRows(
    { request: fixture.request, datasetId: fixture.ids.dataset },
    { row_ids: rowIds },
  );

describe("publishing: from approval to a claimable commit", () => {
  afterEach(() => fixture.dispose());

  it("records the approved rows as a commit with a queued run", async () => {
    await setUp();
    const commitId = await approveAll();

    expect(await fixture.stored()).toEqual(
      fixture.rowIds.map((row_id) => ({
        row_id,
        commit_id: commitId,
        entity_status: "approved",
        is_started: false,
        is_published: false,
        publish_error: null,
      })),
    );
    const commit = await requireCommit(commitId);
    expect(commit).toMatchObject({
      status: "ready",
      totalRows: 2,
      targets: [{ catalog_table_id: fixture.ids.table, rows: 2 }],
    });
    const [run] = await getManageDb()
      .select()
      .from(runs)
      .where(eq(runs.id, commit.runId ?? ""));
    expect(run).toMatchObject({
      operationType: "publish",
      status: "queued",
      subjectId: commitId,
    });
    const list = await listCommits(fixture.request, fixture.ids.dataset);
    expect(list.items.map((item) => item.id)).toEqual([commitId]);
  });

  it("answers a repeated key from the first approval, for that dataset only", async () => {
    const { rowIds } = await setUp();
    const key = randomUUID();
    const first = await fixture.approve(rowIds.slice(0, 1), key);

    expect(await fixture.approve(rowIds, key)).toEqual(first);
    expect((await fixture.stored())[1]?.commit_id).toBeNull();

    const other = fixture;
    const second = await createPublishFixture({ rows: [ROW] });
    try {
      await getWorkDb()
        .update(commitOutbox)
        .set({ approvedBy: second.ids.user })
        .where(eq(commitOutbox.idempotencyKey, key));
      await expect(second.approve(undefined, key)).rejects.toThrow(
        ConflictError,
      );
    } finally {
      await second.dispose();
      fixture = other;
    }
  });

  it("makes no commit when no row was approved", async () => {
    await setUp();
    await approveAll();

    expect(await fixture.approve()).toEqual({
      changed: 0,
      skipped: 2,
      details: { incomplete: 0 },
    });
  });

  it("relays a commit that did not reach manage, once", async () => {
    await setUp();
    const commitId = await approveAll();
    await getManageDb().delete(commits).where(eq(commits.id, commitId));
    await getManageDb().delete(runs).where(eq(runs.subjectId, commitId));
    const unrelay = () =>
      getWorkDb()
        .update(commitOutbox)
        .set({ relayedAt: null })
        .where(eq(commitOutbox.commitId, commitId));

    await unrelay();
    await relayCommits();
    const { runId } = await requireCommit(commitId);
    await unrelay();
    await relayCommits();

    expect((await requireCommit(commitId)).runId).toBe(runId);
  });

  it("reopens approved rows until their write begins", async () => {
    const { rowIds } = await setUp();
    const commitId = await approveAll();
    const [first = "", second = ""] = rowIds;

    expect((await reopen([first])).changed).toBe(1);
    expect((await fixture.stored())[0]).toMatchObject({
      commit_id: null,
      entity_status: "sent",
    });

    // Only the row that stayed is written; from here it cannot be reopened.
    const claimed = await claimRows(commitId);
    expect(claimed.map((row) => row.row_id)).toEqual([second]);
    expect((await reopen([second])).changed).toBe(0);

    await releasePublishRows({
      workTable: fixture.workTable,
      rowIds: [second],
    });
    expect((await reopen([second])).changed).toBe(1);
  });
});

describe("publishing: rows of a commit", () => {
  afterEach(() => fixture.dispose());

  it("claims rows with their geometry and remembers an earlier claim", async () => {
    await setUp([
      ROW,
      { ...ROW, geom_wkt: null },
      { ...ROW, geom_wkt: "POINT Z (1 2 3)" },
      { ...ROW, geom_wkt: "POINT EMPTY" },
    ]);
    const commitId = await approveAll();
    // Validation would not have let this one through.
    await getWorkDb().execute(
      sql`UPDATE ${sql.identifier(fixture.workTable)} SET geom_wkt = 'nonsense' WHERE geom_wkt = 'POINT EMPTY'`,
    );

    const rows = (await claimRows(commitId)).sort((a, b) =>
      a.row_id.localeCompare(b.row_id),
    );
    expect(rows.every((row) => !row.was_started)).toBe(true);
    expect(rows.map((row) => row.geometry)).toEqual([
      expect.objectContaining({ type: "POINT", dimensions: 2 }),
      null,
      expect.objectContaining({ type: "POINT", dimensions: 3 }),
      expect.objectContaining({ type: null, wkb: null }),
    ]);
    expect(rows[0]?.geometry?.wkb).toHaveLength(21);

    const [first, ...rest] = rows.map((row) => row.row_id);
    await settlePublishRows({
      workTable: fixture.workTable,
      publishedIds: first ? [first] : [],
      refused: [{ row_id: rest[0] ?? "", reason: "no" }],
    });
    const again = await claimRows(commitId);
    expect(again.map((row) => row.row_id).sort()).toEqual(rest.slice(1).sort());
    expect(again.every((row) => row.was_started)).toBe(true);
  });
});

describe("publishing: the commit queue", () => {
  afterEach(() => fixture.dispose());

  it("gives a commit to one worker until its lease runs out", async () => {
    await setUp();
    const commitId = await approveAll();

    expect(await claim(commitId, "w1")).toMatchObject({
      id: commitId,
      attempts: 1,
    });
    expect((await claim(commitId, "w2"))?.id).not.toBe(commitId);

    await getManageDb()
      .update(commits)
      .set({ leaseExpiresAt: new Date(0) })
      .where(eq(commits.id, commitId));
    expect(await claim(commitId, "w2")).toMatchObject({
      id: commitId,
      attempts: 2,
    });
    // The first worker writes nothing any more.
    const lost = { id: commitId, holder: "w1" };
    expect(await repo.renewCommitLease(lost, 60)).toBe(false);
    expect(await repo.updateHeldCommit(lost, { status: "failed" })).toBe(false);
    expect((await requireCommit(commitId)).status).toBe("running");
  });

  it("holds a target table for one commit at a time", async () => {
    await setUp();
    const take = (holder: string) =>
      repo.acquireTableLeases({
        tableIds: [fixture.ids.table],
        holder,
        leaseSeconds: 60,
      });

    expect(await take("a")).toBe(true);
    expect(await take("a")).toBe(true);
    expect(await take("b")).toBe(false);
    await repo.releaseTableLeases("a");
    expect(await take("b")).toBe(true);
  });

  it("retries a failed commit once per key, with its refused rows", async () => {
    const { rowIds, request } = await setUp();
    const commitId = await approveAll();
    const retry = (idempotencyKey: string) =>
      retryCommit({ request, commitId, idempotencyKey }, {});
    await expect(retry("k0")).rejects.toThrow(ConflictError);

    await claim(commitId, "w1");
    await settlePublishRows({
      workTable: fixture.workTable,
      publishedIds: rowIds.slice(0, 1),
      refused: [{ row_id: rowIds[1] ?? "", reason: "too long" }],
    });
    await repo.updateHeldCommit(
      { id: commitId, holder: "w1" },
      { status: "failed", failedRows: 1, errorMessage: "1 of 2" },
    );
    const failed = await getCommit(request, commitId);
    expect(failed.refused_rows).toEqual([
      { row_id: rowIds[1], reason: "too long" },
    ]);

    const retried = await retry("k1");
    expect(retried).toMatchObject({
      status: "ready",
      error_message: null,
      refused_rows: [],
    });
    expect(retried.run_id).not.toBe(failed.run_id);
    expect(await retry("k1")).toEqual(retried);
    expect((await claimRows(commitId)).map((row) => row.row_id)).toEqual([
      rowIds[1],
    ]);
  });

  it("lets a dataset go only when none of its commits is running", async () => {
    await setUp();
    const commitId = await approveAll();
    const close = () =>
      withManageUow((tx) => closeDatasetCommits(fixture.ids.dataset, tx));

    await claim(commitId, "w1");
    await expect(close()).rejects.toThrow(ConflictError);
    await repo.releaseCommit(
      { id: commitId, holder: "w1" },
      { waitSeconds: 0, isAttempt: false, errorMessage: null },
    );
    expect((await requireCommit(commitId)).attempts).toBe(0);
    await close();
    expect((await requireCommit(commitId)).status).toBe("cancelled");
  });
});
