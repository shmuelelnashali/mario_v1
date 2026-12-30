import type { FieldDefinition } from "../api/fields-api";
import { FieldStatusBadge } from "./field-status-badge";
import { copy } from "@/shared/copy";
import type { DataTableColumn } from "@/shared/ui/data-table/data-table";

type FieldIdentity = Pick<FieldDefinition, "key" | "label_he" | "status">;

/**
 * The tables show only what identifies a field and where it stands. Everything else lives in the
 * details card that opens when a row is activated.
 */
export const fieldColumns: readonly DataTableColumn<FieldIdentity>[] = [
  {
    id: "label_he",
    header: copy.standard.library.labelHe,
    value: (row) => row.label_he,
    cell: (row) => <span className="font-medium">{row.label_he}</span>,
    size: 130,
  },
  {
    id: "key",
    header: copy.standard.library.key,
    value: (row) => row.key,
    cell: (row) => (
      <code
        className="bg-muted truncate rounded-md px-1.5 py-0.5 font-mono text-xs"
        dir="ltr"
      >
        {row.key}
      </code>
    ),
    size: 170,
  },
  {
    id: "status",
    header: copy.standard.library.status,
    // Approved shows blank, so it must not sort or match search by its label.
    value: (row) =>
      row.status === "approved" ? "" : copy.standard.fieldStatus[row.status],
    cell: (row) => <FieldStatusBadge status={row.status} />,
    size: 116,
  },
];
