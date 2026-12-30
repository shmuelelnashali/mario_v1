"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";

import { typeParamErrors } from "../lib/type-param-errors";
import {
  tableFieldFormSchemaFor,
  toParentFieldId,
  type TableFieldFormValues,
} from "../model/table-field-schema";
import { FieldPicker } from "./field-picker";
import {
  FieldSettingsFields,
  type ParentOption,
} from "./field-settings-fields";
import { TypeSection } from "./type-section";
import {
  StandardApiError,
  applyStandardError,
  invalidateStandardOnStale,
  useCreateTableField,
  type FieldDefinition,
  type TableField,
  type TypeParamsValue,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Form } from "@/shared/ui/form";

const addCopy = copy.standard.editor.add;

type DataType = TableFieldFormValues["data_type"];

type AddTableFieldDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogId: string;
  /** The draft the new field is written to. */
  catalogTableId: string;
  definitions: readonly FieldDefinition[];
  tableFields: readonly TableField[];
  /** Slot for «request a new field»; receives a callback that selects the created field. */
  renderPropose?: (onCreated: (definitionId: string) => void) => ReactNode;
};

const DEFAULT_VALUES: TableFieldFormValues = {
  data_type: "text",
  fill_mode: "manual",
  parent_field_id: "",
  physical_name: "",
};

function nextSortOrder(fields: readonly TableField[]): number {
  return fields.reduce((top, field) => Math.max(top, field.sort_order), 0) + 1;
}

export function AddTableFieldDialog({
  open,
  onOpenChange,
  catalogId,
  catalogTableId,
  definitions,
  tableFields,
  renderPropose,
}: AddTableFieldDialogProps) {
  const queryClient = useQueryClient();
  const createField = useCreateTableField({ catalogId });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [step, setStep] = useState<"pick" | "define">("pick");
  const [dataType, setDataType] = useState<DataType>("text");
  const [typeParams, setTypeParams] = useState<TypeParamsValue>({});
  const [paramErrors, setParamErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TableFieldFormValues>({
    resolver: zodResolver(tableFieldFormSchemaFor()),
    defaultValues: DEFAULT_VALUES,
  });

  const selected = definitions.find((item) => item.id === selectedId);
  const tableOptions = tableFields.filter(
    (field) =>
      field.catalog_table_id === catalogTableId &&
      field.fill_mode === "options",
  );
  const parentOptions: ParentOption[] = tableOptions.map((field) => ({
    id: field.id,
    label:
      definitions.find((item) => item.id === field.field_definition_id)
        ?.label_he ?? field.physical_name,
  }));

  function close(nextOpen: boolean) {
    if (!nextOpen) {
      setSelectedId(null);
      setStep("pick");
      setDataType("text");
      setTypeParams({});
      setParamErrors({});
      setFormError(null);
      form.reset(DEFAULT_VALUES);
    }
    onOpenChange(nextOpen);
  }

  async function submit(values: TableFieldFormValues) {
    if (!selected) {
      return;
    }
    setFormError(null);
    setParamErrors({});
    try {
      await createField.mutateAsync({
        field_definition_id: selected.id,
        catalog_table_id: catalogTableId,
        data_type: dataType,
        type_params: typeParams,
        fill_mode: values.fill_mode,
        sort_order: nextSortOrder(tableFields),
        ...(values.physical_name === ""
          ? {}
          : { physical_name: values.physical_name }),
        ...(toParentFieldId(values.parent_field_id) === null
          ? {}
          : { parent_field_id: values.parent_field_id }),
      });
      close(false);
    } catch (error) {
      setParamErrors(typeParamErrors(error));
      const isDuplicate =
        error instanceof StandardApiError &&
        error.fieldErrors.some((item) => item.path === "field_definition_id");
      setFormError(
        isDuplicate
          ? addCopy.alreadyInTable
          : applyStandardError({
              error,
              setError: form.setError,
              fieldMap: {
                data_type: "data_type",
                fill_mode: "fill_mode",
                parent_field_id: "parent_field_id",
                physical_name: "physical_name",
              },
              conflictField: "physical_name",
            }),
      );
      invalidateStandardOnStale(queryClient, error, catalogId);
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Dialog onOpenChange={close} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {step === "pick" ? addCopy.title : addCopy.defineTitle}
          </DialogTitle>
          <DialogDescription>
            {step === "pick" ? addCopy.description : selected?.label_he}
          </DialogDescription>
        </DialogHeader>
        {step === "pick" ? (
          <div className="flex flex-col gap-4">
            <FieldPicker
              definitions={definitions}
              catalogId={catalogId}
              onSelect={setSelectedId}
              selectedId={selectedId}
              tableFields={tableFields.filter(
                (field) => field.catalog_table_id === catalogTableId,
              )}
            />
            {renderPropose ? (
              <div>{renderPropose((id) => setSelectedId(id))}</div>
            ) : null}
            <DialogFooter>
              <Button
                disabled={selected === undefined}
                onClick={() => setStep("define")}
                type="button"
              >
                {addCopy.next}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <Form {...form}>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => void form.handleSubmit(submit)(event)}
            >
              <TypeSection
                dataType={dataType}
                errors={paramErrors}
                idPrefix="add-field"
                onChange={(next) => {
                  setDataType(next.dataType);
                  setTypeParams(next.typeParams);
                  form.setValue("data_type", next.dataType);
                }}
                typeParams={typeParams}
              />
              <FieldSettingsFields
                defaultPhysicalName={selected?.key}
                form={form}
                parentOptions={parentOptions}
              />
              {formError ? (
                <p className="text-destructive text-sm" role="alert">
                  {formError}
                </p>
              ) : null}
              <DialogFooter>
                <Button
                  onClick={() => setStep("pick")}
                  type="button"
                  variant="outline"
                >
                  {addCopy.back}
                </Button>
                <Button disabled={isSubmitting} type="submit">
                  {isSubmitting ? addCopy.pending : addCopy.submit}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
