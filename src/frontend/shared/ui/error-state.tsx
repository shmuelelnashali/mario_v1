import type { ReactNode } from "react";

import { copy } from "@/shared/copy";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { TraceId } from "@/shared/ui/trace-id";

type ErrorStateProps = {
  title: string;
  description?: string;
  onRetry?: () => void;
  traceId?: string;
  action?: ReactNode;
  className?: string;
};

export function ErrorState({
  title,
  description,
  onRetry,
  traceId,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border p-10 text-center",
        className,
      )}
    >
      <h2 className="text-destructive text-base font-medium">{title}</h2>
      {description ? (
        <p className="text-muted-foreground text-sm">{description}</p>
      ) : null}
      {traceId ? <TraceId traceId={traceId} /> : null}
      {onRetry || action ? (
        <div className="mt-2 flex items-center gap-2">
          {onRetry ? (
            <Button type="button" variant="outline" onClick={onRetry}>
              {copy.common.retry}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
