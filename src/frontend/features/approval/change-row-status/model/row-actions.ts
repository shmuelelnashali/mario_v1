import type { RowPermissions } from "@/entities/dataset";

/** A step a row can take on its way to approval. */
export type RowAction = "send" | "withdraw" | "approve" | "return" | "reopen";

/** A button of a row; a disabled one shows the step the row is not ready for. */
export type RowStep = { action: RowAction; isEnabled: boolean };

const step = (action: RowAction, isEnabled = true): RowStep => ({
  action,
  isEnabled,
});

/**
 * The buttons of a row, by its status and what the user may do. Every row not
 * sent yet shows "send" to whoever may edit it, enabled only once it is ready.
 * Whoever may both edit and approve gets the team lead's buttons on a sent
 * row: returning it covers taking it back.
 */
export function rowActions(
  status: unknown,
  { canEdit, canApprove }: RowPermissions,
): RowStep[] {
  switch (status) {
    case "ready":
    case "returned":
      return canEdit ? [step("send")] : [];
    case "sent":
      if (canApprove) return [step("approve"), step("return")];
      return canEdit ? [step("withdraw")] : [];
    case "approved":
      return canApprove ? [step("reopen")] : [];
    default:
      // Untagged, tagged, or not checked yet: not ready to send.
      return canEdit ? [step("send", false)] : [];
  }
}
