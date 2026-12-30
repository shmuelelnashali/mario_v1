"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { typeParamErrors } from "../lib/type-param-errors";
import { ChangeTypeDialog } from "./change-type-dialog";
import { TypeSection } from "./type-section";
import {
  invalidateStandardOnStale,
  useFieldTypes,
  usePatchTableField,
  type TableField,
  type TypeParamsValue,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const cardCopy = copy.standard.editor.card;
const changeCopy = copy.standard.editor.typeChange;

type FieldTypeTabProps = {
  catalogId: string;
  field: TableField;
  isEditable: boolean;
  /** Card-level notice (survives the tab remounting on a refreshed row). */
  onNotice: (message: string | null) => void;
};

function sameParams(left: TypeParamsValue, right: TypeParamsValue): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Type and `type_params` of the field in this table; saving goes through a confirmation. */
export function FieldTypeTab({
  catalogId,
  field,
  isEditable,
  onNotice,
}: FieldTypeTabProps) {
  const queryClient = useQueryClient();
  const catalog = useFieldTypes();
  const patch = usePatchTableField({ catalogId });
  const [dataType, setDataType] = useState(field.data_type);
  const [typeParams, setTypeParams] = useState<TypeParamsValue>(
    field.type_params,
  );
  const [paramErrors, setParamErrors] = useState<Record<string, string>>({});
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const isLocked = !isEditable || field.is_id;
  const isChanged =
    dataType !== field.data_type || !sameParams(typeParams, field.type_params);

  async function save() {
    setParamErrors({});
    onNotice(null);
    try {
      await patch.mutateAsync({
        fieldId: field.id,
        rowVersion: field.row_version,
        body: { data_type: dataType, type_params: typeParams },
      });
    } catch (error) {
      setParamErrors(typeParamErrors(error));
      if (invalidateStandardOnStale(queryClient, error, catalogId)) {
        onNotice(copy.standard.editor.errors.stale);
      }
      throw error;
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <TypeSection
        dataType={dataType}
        errors={paramErrors}
        isDisabled={isLocked}
        idPrefix={`type-${field.id}`}
        onChange={(next) => {
          setDataType(next.dataType);
          setTypeParams(next.typeParams);
        }}
        typeParams={typeParams}
      />
      {field.is_id ? (
        <p className="text-muted-foreground text-sm">
          {cardCopy.identityLocked}
        </p>
      ) : null}
      {!isEditable ? (
        <p className="text-muted-foreground text-sm">{cardCopy.readOnly}</p>
      ) : null}
      {!isLocked ? (
        <div>
          <Button
            disabled={!isChanged}
            onClick={() => setIsConfirmOpen(true)}
            type="button"
          >
            {changeCopy.action}
          </Button>
        </div>
      ) : null}
      <ChangeTypeDialog
        catalog={catalog.data}
        from={field.data_type}
        onConfirm={save}
        onOpenChange={setIsConfirmOpen}
        open={isConfirmOpen}
        to={dataType}
      />
    </div>
  );
}
