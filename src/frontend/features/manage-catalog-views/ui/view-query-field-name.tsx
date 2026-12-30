import type { ViewQueryField } from "../model/view-query-fields";

type ViewQueryFieldNameProps = {
  field: ViewQueryField;
};

export function ViewQueryFieldName({ field }: ViewQueryFieldNameProps) {
  return (
    <>
      <bdi>{field.label}</bdi> (<bdi dir="ltr">{field.key}</bdi>)
    </>
  );
}
