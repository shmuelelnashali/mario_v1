"use client";

import { copy } from "@/shared/copy";
import { ErrorState } from "@/shared/ui/error-state";

type RouteErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** Body of a route segment's `error.tsx`: unexpected failure with retry and trace id. */
export function RouteError({ error, reset }: RouteErrorProps) {
  return (
    <div className="w-full px-6 py-8">
      <ErrorState
        onRetry={reset}
        title={copy.common.unexpectedError}
        traceId={error.digest}
      />
    </div>
  );
}
