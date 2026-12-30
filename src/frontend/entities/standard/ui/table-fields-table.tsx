import type { ReactNode } from "react";

import { FieldsSplitView } from "./fields-split-view";
import { FieldStatusBadge } from "./field-status-badge";
import { TypeSummary } from "./type-summary";
import type { TableFieldRow } from "../lib/table-field-rows";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import {
  DataTable,
  type DataTableColumn,
} from "@/shared/ui/data-table/data-table";

const fieldsCopy = copy.standard.fields;

function rowKey(row: TableFieldRow): string {
  return row.definition?.key ?? row.field.physical_name;
}

function rowLabel(row: TableFieldRow): string {
  return row.definition?.label_he ?? fieldsCopy.unknownField;
}

const columns: readonly DataTableColumn<TableFieldRow>[] = [
  {
    id: "order",
    header: fieldsCopy.columns.order,
    value: (row) => row.field.sort_order,
    size: 72,
  },
  {
    id: "key",
    header: fieldsCopy.columns.key,
    value: rowKey,
    cell: (row) => (
      // min-w-0 lets a long key truncate instead of pushing the badge into the next column.
      <span className="flex min-w-0 items-center gap-2">
        <code
          className="bg-muted min-w-0 truncate rounded-md px-1.5 py-0.5 font-mono text-xs"
          dir="ltr"
          title={rowKey(row)}
        >
          {rowKey(row)}
        </code>
        {row.field.is_id ? (
          <Badge className="shrink-0" variant="outline">
            {fieldsCopy.identityBadge}
          </Badge>
        ) : null}
      </span>
    ),
    size: 190,
  },
  {
    id: "label",
    header: fieldsCopy.columns.label,
    value: rowLabel,
    cell: (row) => <span className="font-medium">{rowLabel(row)}</span>,
    size: 140,
  },
  {
    id: "libraryStatus",
    header: fieldsCopy.columns.libraryStatus,
    value: (row) => row.definition?.status ?? "",
    cell: (row) =>
      row.definition ? (
        <FieldStatusBadge status={row.definition.status} />
      ) : null,
    size: 130,
  },
  {
    id: "type",
    header: fieldsCopy.columns.type,
    value: (row) => row.field.data_type,
    cell: (row) => (
      <TypeSummary
        dataType={row.field.data_type}
        typeParams={row.field.type_params}
      />
    ),
    size: 150,
  },
  {
    id: "fillMode",
    header: fieldsCopy.columns.fillMode,
    value: (row) => fieldsCopy.fillModes[row.field.fill_mode],
    size: 120,
  },
  {
    id: "parent",
    header: fieldsCopy.columns.parent,
    value: (row) => row.parentLabel ?? "",
    size: 130,
  },
  {
    id: "physicalName",
    header: fieldsCopy.columns.physicalName,
    value: (row) => row.field.physical_name,
    cell: (row) => <span dir="ltr">{row.field.physical_name}</span>,
    size: 150,
  },
];

function getRowId(row: TableFieldRow): string {
  return row.field.id;
}

type TableFieldsTableProps = {
  rows: TableFieldRow[];
  selectedId: string | null;
  onSelect: (row: TableFieldRow | null) => void;
  /** The opened field's card; rendered beside the table. */
  details: ReactNode | null;
};

/** The fields of one target table; a row opens its card beside the table. */
export function TableFieldsTable({
  rows,
  selectedId,
  onSelect,
  details,
}: TableFieldsTableProps) {
  return (
    <FieldsSplitView
      details={details}
      onClose={() => onSelect(null)}
      table={
        <DataTable<TableFieldRow>
          columns={columns}
          data={rows}
          emptyMessage={fieldsCopy.noResults}
          fill
          getRowId={getRowId}
          label={fieldsCopy.tableLabel}
          onRowActivate={onSelect}
          searchLabel={fieldsCopy.search}
          selectedRowId={selectedId}
        />
      }
    />
  );
}
