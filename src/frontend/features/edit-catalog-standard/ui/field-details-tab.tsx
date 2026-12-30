"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import {
  tableFieldFormSchemaFor,
  toParentFieldId,
  type TableFieldFormValues,
} from "../model/table-field-schema";
import {
  FieldSettingsFields,
  type ParentOption,
} from "./field-settings-fields";
import { FieldOrderButtons } from "./field-order-buttons";
import { RemoveFieldButton } from "./remove-field-button";
import { RequiredToggle } from "./required-toggle";
import {
  applyStandardError,
  fieldChain,
  invalidateStandardOnStale,
  parentFieldCandidates,
  usePatchTableField,
  type FieldDefinition,
  type TableField,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Form } from "@/shared/ui/form";

const cardCopy = copy.standard.editor.card;

type FieldDetailsTabProps = {
  catalogId: string;
  field: TableField;
  definition: FieldDefinition | undefined;
  /** Every field of the version (the chain and the parent choices come from it). */
  fields: readonly TableField[];
  definitions: readonly FieldDefinition[];
  isEditable: boolean;
  onSelectField: (fieldId: string) => void;
  onRemoved: () => void;
  /** Card-level notice (survives the tab remounting on a refreshed row). */
  onNotice: (message: string | null) => void;
};

function labelOf(
  field: TableField,
  definitions: readonly FieldDefinition[],
): string {
  return (
    definitions.find((item) => item.id === field.field_definition_id)
      ?.label_he ?? field.physical_name
  );
}

function changedBody(
  field: TableField,
  values: TableFieldFormValues,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (values.fill_mode !== field.fill_mode) body.fill_mode = values.fill_mode;
  if (toParentFieldId(values.parent_field_id) !== field.parent_field_id) {
    body.parent_field_id = toParentFieldId(values.parent_field_id);
  }
  if (
    values.physical_name !== "" &&
    values.physical_name !== field.physical_name
  ) {
    body.physical_name = values.physical_name;
  }
  return body;
}

function ChainNav(props: {
  chain: readonly TableField[];
  definitions: readonly FieldDefinition[];
  fieldId: string;
  onSelectField: (fieldId: string) => void;
}) {
  const { chain, definitions, fieldId, onSelectField } = props;
  if (chain.length <= 1) {
    return null;
  }
  return (
    <nav
      aria-label={cardCopy.chain}
      className="flex flex-wrap items-center gap-1 text-sm"
    >
      {chain.map((item, index) => (
        <span className="flex items-center gap-1" key={item.id}>
          {index > 0 ? <span aria-hidden>›</span> : null}
          {item.id === fieldId ? (
            <strong>{labelOf(item, definitions)}</strong>
          ) : (
            <Button
              className="h-auto p-0"
              onClick={() => onSelectField(item.id)}
              type="button"
              variant="link"
            >
              {labelOf(item, definitions)}
            </Button>
          )}
        </span>
      ))}
    </nav>
  );
}

function LibraryMeta({
  definition,
}: {
  definition: FieldDefinition | undefined;
}) {
  if (!definition) {
    return null;
  }
  return (
    <>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">
          {copy.standard.library.description}
        </dt>
        <dd className="col-span-2">{definition.description ?? "—"}</dd>
        <dt className="text-muted-foreground">{copy.standard.library.notes}</dt>
        <dd className="col-span-2">{definition.notes ?? "—"}</dd>
      </dl>
      {definition.status === "rejected" ? (
        <div className="text-sm">
          <p className="text-destructive">
            {copy.standard.library.rejectionReason}:{" "}
            {definition.rejection_reason}
          </p>
          <p>
            {cardCopy.rejectedHint}{" "}
            <Link
              className="text-primary underline-offset-4 hover:underline"
              href={`/admin/field-library?field=${definition.id}`}
            >
              {cardCopy.openLibrary}
            </Link>
          </p>
        </div>
      ) : null}
    </>
  );
}

function FieldFormFooter(props: {
  catalogId: string;
  field: TableField;
  childLabels: readonly string[];
  formError: string | null;
  isEditable: boolean;
  isLocked: boolean;
  isSubmitting: boolean;
  onRemoved: () => void;
}) {
  return (
    <>
      {props.formError ? (
        <p className="text-destructive text-sm" role="alert">
          {props.formError}
        </p>
      ) : null}
      {!props.isEditable ? (
        <p className="text-muted-foreground text-sm">{cardCopy.readOnly}</p>
      ) : null}
      {!props.isLocked ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={props.isSubmitting} type="submit">
            {props.isSubmitting ? cardCopy.saving : cardCopy.save}
          </Button>
          <RemoveFieldButton
            childLabels={props.childLabels}
            field={props.field}
            catalogId={props.catalogId}
            onRemoved={props.onRemoved}
          />
        </div>
      ) : null}
    </>
  );
}

export function FieldDetailsTab({
  catalogId,
  field,
  definition,
  fields,
  definitions,
  isEditable,
  onSelectField,
  onRemoved,
  onNotice,
}: FieldDetailsTabProps) {
  const queryClient = useQueryClient();
  const patch = usePatchTableField({ catalogId });
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TableFieldFormValues>({
    resolver: zodResolver(tableFieldFormSchemaFor(field.physical_name)),
    defaultValues: {
      data_type: field.data_type,
      fill_mode: field.fill_mode,
      parent_field_id: field.parent_field_id ?? "",
      physical_name: field.physical_name,
    },
  });

  const children = fields.filter((item) => item.parent_field_id === field.id);
  const isInChain = field.parent_field_id !== null || children.length > 0;
  const isLocked = !isEditable || field.is_id;
  const parentOptions: ParentOption[] = parentFieldCandidates(
    fields,
    field,
  ).map((candidate) => ({
    id: candidate.id,
    label: labelOf(candidate, definitions),
  }));
  const chain = fieldChain(fields, field.id);

  async function submit(values: TableFieldFormValues) {
    setFormError(null);
    onNotice(null);
    const body = changedBody(field, values);
    if (Object.keys(body).length === 0) return;
    try {
      await patch.mutateAsync({
        fieldId: field.id,
        rowVersion: field.row_version,
        body,
      });
    } catch (error) {
      setFormError(
        applyStandardError({
          error,
          setError: form.setError,
          fieldMap: {
            fill_mode: "fill_mode",
            parent_field_id: "parent_field_id",
            physical_name: "physical_name",
          },
          conflictField: "physical_name",
        }),
      );
      if (invalidateStandardOnStale(queryClient, error, catalogId)) {
        onNotice(copy.standard.editor.errors.stale);
      }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ChainNav
        chain={chain}
        definitions={definitions}
        fieldId={field.id}
        onSelectField={onSelectField}
      />

      <LibraryMeta definition={definition} />

      {!field.is_id ? (
        <RequiredToggle
          field={field}
          catalogId={catalogId}
          isEditable={isEditable}
        />
      ) : null}

      {field.is_id ? (
        <p className="text-muted-foreground text-sm">
          {cardCopy.identityLocked}
        </p>
      ) : null}
      {!isLocked ? (
        <FieldOrderButtons
          field={field}
          fields={fields}
          catalogId={catalogId}
        />
      ) : null}
      <Form {...form}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => void form.handleSubmit(submit)(event)}
        >
          <FieldSettingsFields
            defaultPhysicalName={definition?.key}
            fillModeLockedReason={
              isInChain ? cardCopy.fillModeLocked : undefined
            }
            form={form}
            isDisabled={isLocked}
            parentOptions={parentOptions}
          />
          <FieldFormFooter
            childLabels={children.map((child) => labelOf(child, definitions))}
            field={field}
            formError={formError}
            catalogId={catalogId}
            isEditable={isEditable}
            isLocked={isLocked}
            isSubmitting={form.formState.isSubmitting}
            onRemoved={onRemoved}
          />
        </form>
      </Form>
    </div>
  );
}
