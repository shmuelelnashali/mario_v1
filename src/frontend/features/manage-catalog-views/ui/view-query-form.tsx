"use client";

import {
  useViewQueryForm,
  type ViewQueryFormInput,
} from "../model/use-view-query-form";
import { diffViewQuery } from "../model/view-query-changes";
import { toViewQueryFormValues } from "../model/view-query-schema";
import { ViewQueryChangesDialog } from "./view-query-changes-dialog";
import { ViewQueryFieldPanels } from "./view-query-field-panels";
import { ViewQueryGenerate } from "./view-query-generate";
import { ViewQueryGeometrySqlFields } from "./view-query-geometry-sql-fields";
import { ViewQueryIdentityFields } from "./view-query-identity-fields";
import { ViewQueryTablesField } from "./view-query-tables-field";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { DialogFooter } from "@/shared/ui/dialog";
import { Form } from "@/shared/ui/form";
import { InlineError } from "@/shared/ui/inline-error";

type ViewQueryFormProps = ViewQueryFormInput & {
  onDone: () => void;
};

/** Create/edit form for a catalog VIEW query. Every save stores a new version. */
export function ViewQueryForm({ onDone, ...input }: ViewQueryFormProps) {
  const state = useViewQueryForm(input);
  const { form, fields, save, onEdited } = state;
  const { pending } = save;

  return (
    <Form {...form}>
      <form
        aria-busy={state.isBusy}
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          state.generate.clearError();
          void form.handleSubmit(save.submit)(event);
        }}
      >
        {/* Locking every input keeps a running request in step with the form. */}
        <fieldset
          className="flex min-w-0 flex-col gap-4"
          disabled={state.isBusy}
        >
          <ViewQueryIdentityFields
            form={form}
            isNameLocked={input.view !== undefined}
            onEdited={onEdited}
          />
          <ViewQueryTablesField
            form={form}
            onTableIdsChange={state.onTableIdsChange}
            tables={state.activeTables}
          />
          <ViewQueryFieldPanels
            fields={fields}
            form={form}
            isLocked={state.isBusy}
            onFieldKeysChange={state.onFieldKeysChange}
          />
          <ViewQueryGeometrySqlFields
            fields={fields}
            form={form}
            onEdited={onEdited}
          />
          <ViewQueryGenerate edits={state.edits} generate={state.generate} />
        </fieldset>
        {state.errors.root ? (
          <InlineError
            message={state.errors.root.message}
            traceId={save.errorTraceId}
          />
        ) : null}
        <DialogFooter>
          <Button
            disabled={state.isBusy}
            onClick={onDone}
            type="button"
            variant="outline"
          >
            {copy.common.cancel}
          </Button>
          <Button disabled={state.isBusy} type="submit">
            {state.isSaving ? copy.common.saving : copy.common.save}
          </Button>
        </DialogFooter>
      </form>
      {pending ? (
        <ViewQueryChangesDialog
          // Compared with the latest version, which the new version will succeed.
          changes={diffViewQuery({
            before: toViewQueryFormValues(input.view),
            after: pending,
            tables: input.tables,
            definitions: input.definitions,
          })}
          isSaving={save.isSaving}
          onCancel={save.cancel}
          onConfirm={() => {
            void save.confirm(pending);
          }}
        />
      ) : null}
    </Form>
  );
}
