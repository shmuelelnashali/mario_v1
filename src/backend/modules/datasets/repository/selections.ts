import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";
import { datasetSelections } from "@/core/db/schema/work";
import { withWorkUow } from "@/core/db/uow";
import type { StoredCondition } from "@/core/physical";
import type { SelectionRound } from "@/core/query";

export type SelectionKey = { userId: string; datasetId: string };

/** The key the map's tiles name the selection by; null when nothing is selected. */
type StoredSelection = {
  rounds: SelectionRound[];
  rev: number;
  mapKey: string | null;
};

const EMPTY: StoredSelection = { rounds: [], rev: 0, mapKey: null };

/** The rounds compiled for the map's tiles, against one raw table. */
export type MapSelection = { rawTable: string; condition: StoredCondition };

/** Compiles a log of rounds for the map; null when it selects nothing. */
export type CompileMapSelection = (
  rounds: SelectionRound[],
) => Promise<MapSelection | null>;

const returned = {
  rounds: datasetSelections.rounds,
  rev: datasetSelections.rev,
  mapKey: sql<
    string | null
  >`CASE WHEN ${datasetSelections.predicate} IS NULL THEN NULL ELSE ${datasetSelections.mapKey} END`,
};

function mapColumns(map: MapSelection | null) {
  return {
    rawTable: map?.rawTable ?? null,
    predicate: map?.condition.sql ?? null,
    params: map?.condition.params ?? null,
  };
}

function keyOf({ userId, datasetId }: SelectionKey) {
  return and(
    eq(datasetSelections.userId, userId),
    eq(datasetSelections.datasetId, datasetId),
  );
}

/** The user's selection on the Dataset; an empty log when there is none yet. */
export async function findSelection(
  key: SelectionKey,
): Promise<StoredSelection> {
  const [row] = await getWorkDb()
    .select(returned)
    .from(datasetSelections)
    .where(keyOf(key));
  return row ?? EMPTY;
}

/**
 * Ticks clicked one after another land in ONE round rather than one round
 * each, so a session of clicking does not grow the log (and every query's
 * predicate) by a round per click. Only into the LAST round and only with the
 * same op: merging past a round of the other op would reorder them, and the
 * order is what makes untick-then-retick resolve.
 */
function append(
  rounds: SelectionRound[],
  round: SelectionRound,
): SelectionRound[] {
  const last = rounds.at(-1);
  if (last && "ids" in last && "ids" in round && last.op === round.op) {
    const ids = [...new Set([...last.ids, ...round.ids])];
    return [...rounds.slice(0, -1), { op: last.op, ids }];
  }
  return [...rounds, round];
}

/**
 * Add one round to the log, under a row lock so concurrent clicks keep their
 * order. The map's condition is compiled inside the lock too, from the log
 * as saved: two writes racing could otherwise leave the map one round behind.
 */
export function appendSelectionRound(
  key: SelectionKey,
  round: SelectionRound,
  compileMap: CompileMapSelection,
): Promise<StoredSelection> {
  return withWorkUow(async (tx) => {
    const [current] = await tx
      .select({ rounds: datasetSelections.rounds })
      .from(datasetSelections)
      .where(keyOf(key))
      .for("update");
    const rounds = append(current?.rounds ?? [], round);
    const map = mapColumns(await compileMap(rounds));
    const [saved] = await tx
      .insert(datasetSelections)
      .values({ ...key, rounds, rev: 1, ...map })
      .onConflictDoUpdate({
        target: [datasetSelections.userId, datasetSelections.datasetId],
        set: {
          rounds,
          ...map,
          rev: sql`${datasetSelections.rev} + 1`,
          updatedAt: sql`now()`,
        },
      })
      .returning(returned);
    if (!saved) {
      throw new Error("appendSelectionRound: the upsert returned no row");
    }
    return saved;
  });
}

/** Empty the log. The row stays, so `rev` keeps counting up. */
export async function clearSelection(
  key: SelectionKey,
): Promise<StoredSelection> {
  const [saved] = await getWorkDb()
    .update(datasetSelections)
    .set({
      rounds: [],
      ...mapColumns(null),
      rev: sql`${datasetSelections.rev} + 1`,
      updatedAt: sql`now()`,
    })
    .where(keyOf(key))
    .returning(returned);
  return saved ?? EMPTY;
}

/** Every user's selection on a Dataset, when the Dataset itself is deleted. */
export async function deleteDatasetSelections(
  datasetId: string,
): Promise<void> {
  await getWorkDb()
    .delete(datasetSelections)
    .where(eq(datasetSelections.datasetId, datasetId));
}
