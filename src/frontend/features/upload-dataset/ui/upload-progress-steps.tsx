"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";

import { copy } from "@/shared/copy";

import { useMonotonicFill } from "../model/use-monotonic-fill";
import type { UnifiedUploadProgressView } from "../model/upload-progress";

function statusRole(
  view: UnifiedUploadProgressView,
): "alert" | "status" | undefined {
  if (view.errorMessage) {
    return "alert";
  }
  if (view.statusMessage) {
    return "status";
  }
  return undefined;
}

const metaCell = "shrink-0 overflow-hidden";

function ProgressMeta({ view }: { view: UnifiedUploadProgressView }) {
  const statusText = view.errorMessage ?? view.statusMessage ?? "";
  return (
    <div
      className="grid shrink-0 grid-rows-[1.25rem_1.25rem_1.25rem_1.25rem] gap-1 overflow-hidden border-t pt-3"
      aria-live="polite"
    >
      <p
        className={cn(metaCell, "text-sm leading-5")}
        data-testid="progress-layers"
      >
        {view.layersLabel ?? ""}
      </p>
      <p
        className={cn(metaCell, "text-sm leading-5")}
        data-testid="progress-elapsed"
      >
        {view.elapsedLabel ?? ""}
      </p>
      <p
        className={cn(metaCell, "text-sm leading-5")}
        data-testid="progress-remaining"
      >
        {view.remainingLabel ?? ""}
      </p>
      <p
        className={cn(
          metaCell,
          "text-sm leading-5",
          view.errorMessage && "text-destructive",
        )}
        data-testid="progress-status"
        role={statusRole(view)}
      >
        {statusText}
      </p>
    </div>
  );
}

export function UploadProgressSteps({
  view,
  fileName,
}: {
  view: UnifiedUploadProgressView;
  fileName?: string | null;
}) {
  const fill = useMonotonicFill(view.fill);
  const percent = Math.round(fill * 100);
  const fileType = fileTypeFromName(fileName);

  return (
    <section
      className="flex w-full flex-col gap-5"
      aria-label={copy.upload.overallProgress}
    >
      <div className="flex min-w-0 items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex h-12 items-center gap-2">
            {!view.isFailed ? (
              <Loader2Icon
                className="size-4 shrink-0 animate-spin text-sky-400"
                aria-hidden
              />
            ) : null}
            <p
              className={cn(
                "line-clamp-2 min-w-0 text-lg leading-6 font-semibold",
                view.isFailed && "text-destructive",
              )}
            >
              {view.title}
            </p>
          </div>
          <p className="text-muted-foreground mt-1 line-clamp-2 h-10 overflow-hidden text-sm leading-5">
            {view.detail}
          </p>
        </div>
        {fileType ? (
          <span className="shrink-0 rounded-lg border border-sky-400/40 bg-sky-400/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-sky-300">
            {fileType}
          </span>
        ) : null}
      </div>

      <div className="flex w-full flex-col gap-2">
        <div
          className={cn(
            "bg-muted h-2.5 w-full overflow-hidden rounded-full",
            view.isFailed && "bg-destructive/30",
          )}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={view.title}
          dir="ltr"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-300 ease-out",
              view.isFailed ? "bg-destructive" : "bg-sky-400",
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="min-h-5 text-end text-sm tabular-nums" dir="ltr">
          {view.counterLabel ?? ""}
        </p>
      </div>
      <ProgressMeta view={view} />
    </section>
  );
}

function fileTypeFromName(fileName: string | null | undefined): string | null {
  if (!fileName) {
    return null;
  }
  if (fileName.toLowerCase().endsWith(".gdb.zip")) {
    return "GDB";
  }
  const extension = fileName.split(".").at(-1);
  return extension && extension !== fileName ? extension.toUpperCase() : null;
}
