import type { ViewTypeMismatch } from "../model/view-details";
import { copy } from "@/shared/copy";

const detailsCopy = copy.catalogs.views.details;

type ViewTypeMismatchesProps = {
  mismatches: readonly ViewTypeMismatch[];
};

/** Only type differences between the selected layers are visible before SDE runs the query. */
export function ViewTypeMismatches({ mismatches }: ViewTypeMismatchesProps) {
  if (mismatches.length === 0) {
    return null;
  }
  return (
    <section className="border-destructive/50 flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <h3 className="text-destructive font-medium">
        {detailsCopy.typeMismatchTitle}
      </h3>
      <ul className="flex flex-col gap-1">
        {mismatches.map((mismatch) => (
          <li key={mismatch.key}>
            <bdi className="font-medium">{mismatch.label}</bdi>
            {": "}
            {mismatch.sources
              .map(
                (source) =>
                  `${source.tableName} (${copy.standard.editor.dataTypes[source.dataType]})`,
              )
              .join(", ")}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{detailsCopy.typeMismatchHint}</p>
    </section>
  );
}
