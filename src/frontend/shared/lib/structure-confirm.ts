import { ApiProblemError } from "@/shared/api";

type Resolver = (isConfirmed: boolean) => void;
type Listener = (isOpen: boolean) => void;

let resolver: Resolver | null = null;
let listener: Listener | null = null;

/** The server asks for explicit confirmation before a structure change (the catalog has datasets). */
function isStructureConfirmRequired(error: unknown): boolean {
  return (
    error instanceof ApiProblemError &&
    error.status === 409 &&
    error.fieldErrors.some((item) => item.path === "confirm_structure_change")
  );
}

/** Host side: called by the mounted dialog to learn when to open. */
export function subscribeStructureConfirm(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

/** Host side: the user's answer. */
export function answerStructureConfirm(isConfirmed: boolean): void {
  resolver?.(isConfirmed);
  resolver = null;
  listener?.(false);
}

/** Opens the confirmation dialog; resolves with the user's choice (false when no host is mounted). */
function requestStructureConfirm(): Promise<boolean> {
  if (!listener) return Promise.resolve(false);
  resolver?.(false);
  return new Promise<boolean>((resolve) => {
    resolver = resolve;
    listener?.(true);
  });
}

/**
 * Runs a write; when the server warns about existing datasets, asks the user and
 * retries with the confirmation. Declining rethrows the original warning.
 */
export async function withStructureConfirm<T>(
  run: (isConfirmed: boolean) => Promise<T>,
): Promise<T> {
  try {
    return await run(false);
  } catch (error) {
    if (
      isStructureConfirmRequired(error) &&
      (await requestStructureConfirm())
    ) {
      return run(true);
    }
    throw error;
  }
}
