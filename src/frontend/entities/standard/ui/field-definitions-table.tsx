import { fieldColumns } from "./field-columns";
import { FieldDetailsPanel } from "./field-details-panel";
import { FieldsSplitView } from "./fields-split-view";
import type { FieldDefinition } from "../api/fields-api";
import { copy } from "@/shared/copy";
import { DataTable } from "@/shared/ui/data-table/data-table";

function getFieldId(field: FieldDefinition): string {
  return field.id;
}

type FieldDefinitionsTableProps = {
  /** Rows shown in the table (may be status-filtered). */
  fields: FieldDefinition[];
  /**
   * Open card — resolved from the full library so a deep link / post-transition
   * selection can stay visible even when the row is outside the current filter.
   */
  selectedField: FieldDefinition | null;
  onSelect: (field: FieldDefinition | null) => void;
  /** Optional actions rendered inside the details card. */
  detailsActions?: (field: FieldDefinition) => React.ReactNode;
};

/** The global field library: label and key per row; the rest in the field's card. */
export function FieldDefinitionsTable({
  fields,
  selectedField,
  onSelect,
  detailsActions,
}: FieldDefinitionsTableProps) {
  return (
    <FieldsSplitView
      details={
        selectedField ? (
          <FieldDetailsPanel
            field={selectedField}
            key={selectedField.id}
            onClose={() => onSelect(null)}
          >
            {detailsActions?.(selectedField)}
          </FieldDetailsPanel>
        ) : null
      }
      onClose={() => onSelect(null)}
      table={
        <DataTable<FieldDefinition>
          columns={fieldColumns}
          data={fields}
          emptyMessage={copy.standard.library.noResults}
          fill
          getRowId={getFieldId}
          label={copy.standard.library.tableLabel}
          onRowActivate={onSelect}
          searchLabel={copy.standard.library.search}
          selectedRowId={selectedField?.id ?? null}
        />
      }
    />
  );
}
