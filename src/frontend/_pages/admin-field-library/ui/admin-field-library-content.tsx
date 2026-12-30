"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  FieldDefinitionsTable,
  FieldsApiError,
  fieldsErrorMessage,
  useFieldDefinitions,
  type FieldDefinition,
} from "@/entities/standard";
import {
  canApproveFieldStandards,
  useMe,
  type MeResponse,
} from "@/entities/session";
import {
  FieldLibraryActions,
  ProposeFieldButton,
} from "@/features/manage-field-library";
import { copy } from "@/shared/copy";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { NativeSelect } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

type StatusFilter = "all" | FieldDefinition["status"];

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: copy.standard.library.filterAll },
  {
    value: "proposed",
    label: copy.standard.fieldStatus.pendingQueue,
  },
  {
    value: "approved",
    label: copy.standard.fieldStatus.approved,
  },
  {
    value: "rejected",
    label: copy.standard.fieldStatus.rejected,
  },
  {
    value: "retired",
    label: copy.standard.fieldStatus.retired,
  },
];

export function AdminFieldLibraryContent() {
  const { data: me, isPending: isMePending } = useMe();

  if (isMePending) {
    return <Skeleton className="h-96 w-full" />;
  }

  return <AdminFieldLibraryLoaded me={me} />;
}

function AdminFieldLibraryLoaded({ me }: { me: MeResponse | undefined }) {
  const { data: fields, error, isPending, refetch } = useFieldDefinitions();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const selectedId = searchParams.get("field");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    canApproveFieldStandards(me) ? "proposed" : "all",
  );

  const filteredFields =
    !fields || statusFilter === "all"
      ? (fields ?? [])
      : fields.filter((field) => field.status === statusFilter);

  const selectedField =
    fields?.find((field) => field.id === selectedId) ?? null;

  function setSelectedFieldId(fieldId: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (fieldId) {
      params.set("field", fieldId);
    } else {
      params.delete("field");
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function onSelectField(field: FieldDefinition | null) {
    setSelectedFieldId(field?.id ?? null);
  }

  if (isPending) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (error) {
    return (
      <ErrorState
        description={fieldsErrorMessage(error)}
        onRetry={() => void refetch()}
        title={copy.standard.library.loadError}
        traceId={error instanceof FieldsApiError ? error.traceId : undefined}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span>{copy.standard.library.filterStatus}</span>
          <NativeSelect
            className="w-auto"
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            value={statusFilter}
          >
            {STATUS_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        <ProposeFieldButton
          onCreated={(fieldId) => {
            setStatusFilter("proposed");
            setSelectedFieldId(fieldId);
          }}
        />
      </div>
      {fields.length === 0 ? (
        <EmptyState
          description={copy.standard.library.emptyDescription}
          title={copy.standard.library.empty}
        />
      ) : (
        <FieldDefinitionsTable
          detailsActions={(field) => <FieldLibraryActions field={field} />}
          fields={filteredFields}
          onSelect={onSelectField}
          selectedField={selectedField}
        />
      )}
    </div>
  );
}
