import { TraceId } from "@/shared/ui/trace-id";

type InlineErrorProps = {
  message: string | undefined;
  traceId?: string;
};

export function InlineError({ message, traceId }: InlineErrorProps) {
  return (
    <div className="flex flex-col gap-1" role="alert">
      <p className="text-destructive text-sm">{message}</p>
      {traceId ? <TraceId traceId={traceId} /> : null}
    </div>
  );
}
