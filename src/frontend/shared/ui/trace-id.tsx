import { copy } from "@/shared/copy";

type TraceIdProps = {
  traceId: string;
};

export function TraceId({ traceId }: TraceIdProps) {
  return (
    <p className="text-muted-foreground text-xs">
      {copy.common.traceId}:{" "}
      <code className="select-all" dir="ltr">
        {traceId}
      </code>
    </p>
  );
}
