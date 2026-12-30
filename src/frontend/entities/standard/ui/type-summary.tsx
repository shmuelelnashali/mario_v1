import { summarizeTypeParams } from "../lib/type-params-schema";
import { copy } from "@/shared/copy";

type TypeSummaryProps = {
  dataType: keyof typeof copy.standard.editor.dataTypes;
  typeParams: Record<string, unknown>;
};

/** One-line type description such as `text (50)` — LTR so numbers read correctly in RTL. */
export function TypeSummary({ dataType, typeParams }: TypeSummaryProps) {
  return (
    <span dir="ltr" title={copy.standard.editor.dataTypes[dataType]}>
      {summarizeTypeParams(dataType, typeParams)}
    </span>
  );
}
