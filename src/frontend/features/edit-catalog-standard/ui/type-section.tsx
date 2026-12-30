"use client";

import {
  TypeParamsForm,
  useFieldTypes,
  type FieldTypesOptions,
  type TypeParamsValue,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

type DataType = FieldTypesOptions["data_types"][number];

type TypeSectionProps = {
  dataType: DataType;
  typeParams: TypeParamsValue;
  /** A new data type always starts from empty params (the old ones belong to another type). */
  onChange: (next: { dataType: DataType; typeParams: TypeParamsValue }) => void;
  isDisabled?: boolean;
  errors?: Readonly<Record<string, string>>;
  idPrefix: string;
};

/** Data type select + the generic `type_params` form, both driven by the catalog. */
export function TypeSection({
  dataType,
  typeParams,
  onChange,
  isDisabled = false,
  errors,
  idPrefix,
}: TypeSectionProps) {
  const catalog = useFieldTypes();
  const labels = copy.standard.editor.dataTypes;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-data-type`}>
          {copy.standard.editor.form.dataType}
        </Label>
        <NativeSelect
          disabled={isDisabled || catalog.isPending}
          id={`${idPrefix}-data-type`}
          onChange={(event) =>
            onChange({
              dataType: event.target.value as DataType,
              typeParams: {},
            })
          }
          value={dataType}
        >
          {(catalog.data?.data_types ?? [dataType]).map((type) => (
            <option key={type} value={type}>
              {labels[type]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <TypeParamsForm
        isDisabled={isDisabled}
        errors={errors}
        idPrefix={`${idPrefix}-param`}
        onChange={(next) => onChange({ dataType, typeParams: next })}
        schema={catalog.data?.type_params_schema[dataType]}
        value={typeParams}
      />
    </div>
  );
}
