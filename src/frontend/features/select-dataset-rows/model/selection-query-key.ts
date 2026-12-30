/**
 * Every query about the viewer's selection on a Dataset sits under this key,
 * so one invalidation after a write refreshes them all: the header's counts
 * and the map's tiles alike.
 */
export function selectionQueryKey(datasetId: string) {
  return ["dataset-selection", datasetId] as const;
}
