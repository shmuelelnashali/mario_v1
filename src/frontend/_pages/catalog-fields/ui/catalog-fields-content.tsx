"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  CatalogsApiError,
  catalogsErrorMessage,
  useCatalog,
  useCatalogTables,
  type CatalogTable,
} from "@/entities/catalog";
import { canEditCatalogSchema, useMe } from "@/entities/session";
import {
  FieldsApiError,
  StandardApiError,
  TableFieldsTable,
  fieldsErrorMessage,
  standardErrorMessage,
  toTableFieldRows,
  useFieldDefinitions,
  useTableFields,
  type FieldDefinition,
  type TableField,
} from "@/entities/standard";
import {
  AddTableFieldDialog,
  TableAssignmentRules,
  TableFieldCard,
} from "@/features/edit-catalog-standard";
import { ProposeFieldButton } from "@/features/manage-field-library";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

const fieldsCopy = copy.standard.fields;

type CatalogFieldsContentProps = {
  catalogId: string;
};

type EditorProps = {
  catalogId: string;
  tables: CatalogTable[];
  fields: TableField[];
  definitions: FieldDefinition[];
  canEdit: boolean;
};

function TablePicker(props: {
  tables: CatalogTable[];
  value: string;
  onChange: (tableId: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="fields-table-select">{fieldsCopy.selectTable}</Label>
      <NativeSelect
        className="w-auto min-w-48"
        id="fields-table-select"
        onChange={(event) => props.onChange(event.target.value)}
        value={props.value}
      >
        {props.tables.map((table) => (
          <option key={table.id} value={table.id}>
            {table.display_name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** `?table=` / `?field=` / `?tab=` — selection lives in the URL. */
function useFieldsUrlState(tables: CatalogTable[]) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedTable = searchParams.get("table");
  const table = tables.find((item) => item.id === requestedTable) ?? tables[0];

  function setParams(next: { table?: string; field?: string | null }) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.table !== undefined) {
      params.set("table", next.table);
      params.delete("field");
      params.delete("tab");
    }
    if (next.field !== undefined) {
      if (next.field) params.set("field", next.field);
      else {
        params.delete("field");
        params.delete("tab");
      }
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return {
    table,
    selectedFieldId: searchParams.get("field"),
    fieldTab: searchParams.get("tab"),
    setParams,
  };
}

function FieldsEditor(props: EditorProps) {
  const { catalogId, tables, fields, definitions, canEdit } = props;
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { table, selectedFieldId, fieldTab, setParams } =
    useFieldsUrlState(tables);
  const isEditable = canEdit;

  if (!table) {
    return null;
  }
  const rows = toTableFieldRows({
    fields,
    definitions,
    catalogTableId: table.id,
  });
  const selected = rows.find((row) => row.field.id === selectedFieldId);
  const hasOnlyIdentity = rows.every((row) => row.field.is_id);

  return (
    // 8.5rem is the app header, the catalog tabs and the tab padding.
    <div className="flex flex-col gap-4 xl:h-[calc(100svh-8.5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TablePicker
          onChange={(tableId) => setParams({ table: tableId })}
          tables={tables}
          value={table.id}
        />
        {isEditable ? (
          <Button onClick={() => setIsAddOpen(true)} type="button">
            {copy.standard.editor.add.action}
          </Button>
        ) : null}
      </div>
      <TableAssignmentRules
        catalogId={catalogId}
        catalogTableId={table.id}
        isEditable={isEditable}
      />
      {hasOnlyIdentity ? (
        <EmptyState
          description={fieldsCopy.emptyDescription}
          title={fieldsCopy.empty}
        />
      ) : null}
      <TableFieldsTable
        details={
          selected ? (
            <TableFieldCard
              definitions={definitions}
              fields={fields}
              catalogId={catalogId}
              initialTab={fieldTab}
              isEditable={isEditable}
              key={selected.field.id}
              onClose={() => setParams({ field: null })}
              onSelectField={(fieldId) => setParams({ field: fieldId })}
              row={selected}
            />
          ) : null
        }
        onSelect={(row) => setParams({ field: row?.field.id ?? null })}
        rows={rows}
        selectedId={selected?.field.id ?? null}
      />
      {isEditable ? (
        <AddTableFieldDialog
          definitions={definitions}
          catalogId={catalogId}
          catalogTableId={table.id}
          onOpenChange={setIsAddOpen}
          open={isAddOpen}
          renderPropose={(onCreated) => (
            <ProposeFieldButton
              onCreated={onCreated}
              onlyCatalogId={catalogId}
              variant="outline"
            />
          )}
          tableFields={fields}
        />
      ) : null}
    </div>
  );
}

function errorTitleAndTrace(error: unknown): {
  message: string;
  traceId?: string;
} {
  if (error instanceof StandardApiError) {
    return { message: standardErrorMessage(error), traceId: error.traceId };
  }
  if (error instanceof FieldsApiError) {
    return { message: fieldsErrorMessage(error), traceId: error.traceId };
  }
  return {
    message: catalogsErrorMessage(error),
    traceId: error instanceof CatalogsApiError ? error.traceId : undefined,
  };
}

function useCanEditStandard(catalogId: string): boolean {
  const { data: catalog } = useCatalog(catalogId);
  const { data: me } = useMe();
  return (
    Boolean(catalog?.is_active) && canEditCatalogSchema(me, catalog?.teams)
  );
}

function useStandardQueries(catalogId: string) {
  const tables = useCatalogTables(catalogId);
  const fields = useTableFields(catalogId);
  const definitions = useFieldDefinitions();
  const queries = [tables, fields, definitions];

  return {
    failure: queries.map((query) => query.error).find(Boolean) ?? null,
    isPending: tables.isPending || definitions.isPending,
    areFieldsPending: fields.isPending,
    refetchAll: () => queries.forEach((query) => void query.refetch()),
    tables: tables.data ?? [],
    fields: fields.data ?? [],
    definitions: definitions.data ?? [],
  };
}

function useFieldsData(catalogId: string) {
  const canEdit = useCanEditStandard(catalogId);
  return { ...useStandardQueries(catalogId), canEdit };
}

/** Field management: the target table's standard — fields, types, values and hierarchy. */
export function CatalogFieldsContent({ catalogId }: CatalogFieldsContentProps) {
  const data = useFieldsData(catalogId);

  if (data.failure) {
    const { message, traceId } = errorTitleAndTrace(data.failure);
    return (
      <ErrorState
        description={message}
        onRetry={data.refetchAll}
        title={copy.standard.fields.loadError}
        traceId={traceId}
      />
    );
  }
  if (data.isPending) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (data.tables.length === 0) {
    return (
      <EmptyState
        action={
          <Button asChild variant="outline">
            <Link href={`/catalogs/${catalogId}/tables`}>
              {fieldsCopy.goToTables}
            </Link>
          </Button>
        }
        description={fieldsCopy.noTablesDescription}
        title={fieldsCopy.noTables}
      />
    );
  }
  if (data.areFieldsPending) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <FieldsEditor
      canEdit={data.canEdit}
      definitions={data.definitions}
      fields={data.fields}
      catalogId={catalogId}
      tables={data.tables}
    />
  );
}
