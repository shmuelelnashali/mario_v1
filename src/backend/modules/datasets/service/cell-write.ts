import "server-only";

import { updateWorkRow, type WorkRowUpdate } from "@/core/physical";
import { PreconditionFailedError } from "@/core/errors";

/** Write a cell edit; a row changed since the client read it is a 412. */
export async function writeCellUpdate(
  input: WorkRowUpdate & { workTable: string },
): Promise<number> {
  try {
    return (await updateWorkRow(input)).row_version;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "WORK_ROW_VERSION_CONFLICT"
    ) {
      throw new PreconditionFailedError(
        "Resource was updated by someone else; reload and retry",
      );
    }
    throw error;
  }
}
