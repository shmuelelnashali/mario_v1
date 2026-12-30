import type { FieldDefinition } from "../api/fields-api";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";

type FieldStatus = FieldDefinition["status"];

const STATUS_VARIANTS = {
  proposed: "secondary",
  approved: "default",
  rejected: "destructive",
  retired: "outline",
} as const satisfies Record<
  FieldStatus,
  "outline" | "secondary" | "default" | "destructive"
>;

/** The review status as text (never color alone). Approved is the norm and shows nothing. */
export function FieldStatusBadge({ status }: { status: FieldStatus }) {
  if (status === "approved") {
    return null;
  }

  return (
    <Badge variant={STATUS_VARIANTS[status]}>
      {copy.standard.fieldStatus[status]}
    </Badge>
  );
}
