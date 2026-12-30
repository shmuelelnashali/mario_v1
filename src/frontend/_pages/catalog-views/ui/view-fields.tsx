import { useId } from "react";

import type { ViewField } from "../model/view-details";
import { copy } from "@/shared/copy";

const detailsCopy = copy.catalogs.views.details;

type ViewFieldsProps = {
  included: readonly ViewField[];
  excluded: readonly ViewField[];
};

export function ViewFields({ included, excluded }: ViewFieldsProps) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{detailsCopy.fields}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <FieldPanel fields={included} title={detailsCopy.includedFields} />
        <FieldPanel fields={excluded} title={detailsCopy.excludedFields} />
      </div>
    </section>
  );
}

function FieldPanel({
  title,
  fields,
}: {
  title: string;
  fields: readonly ViewField[];
}) {
  const titleId = useId();
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <p className="text-sm font-medium" id={titleId}>
        {title}
      </p>
      {fields.length === 0 ? (
        <p className="text-muted-foreground text-sm">{detailsCopy.noFields}</p>
      ) : (
        <ul
          aria-labelledby={titleId}
          className="focus-visible:ring-ring flex max-h-72 flex-col gap-1 overflow-auto rounded-md outline-hidden focus-visible:ring-2"
          tabIndex={0}
        >
          {fields.map((field) => (
            <li
              className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
              key={field.key}
            >
              <span>
                <bdi>{field.label}</bdi>{" "}
                <span className="text-muted-foreground" dir="ltr">
                  ({field.key})
                </span>
              </span>
              {field.dataType ? (
                <span className="text-muted-foreground text-xs">
                  {copy.standard.editor.dataTypes[field.dataType]}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
