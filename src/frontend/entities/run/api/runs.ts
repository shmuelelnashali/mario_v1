import { getRun } from "@/shared/api/generated";

export async function fetchRun(runId: string) {
  const { data, error } = await getRun({ path: { runId } });
  if (error || !data) {
    throw new Error("Failed to load run");
  }
  return data;
}

export function runQueryKey(runId: string) {
  return ["runs", runId] as const;
}
