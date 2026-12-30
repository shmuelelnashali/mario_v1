"use client";

import type { useViewQueryGenerate } from "../model/use-view-query-generate";
import type { ViewQueryEditContext } from "../model/view-query-form-edits";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { InlineError } from "@/shared/ui/inline-error";

const formCopy = copy.catalogs.views.form;

type ViewQueryGenerateProps = {
  generate: ReturnType<typeof useViewQueryGenerate>;
  edits: ViewQueryEditContext;
};

export function ViewQueryGenerate({ generate, edits }: ViewQueryGenerateProps) {
  const { errorMessage, errorTraceId, isGenerating, isWarningOpen } = generate;
  return (
    <div className="flex flex-col gap-2">
      <Button
        onClick={() => generate.start(edits)}
        type="button"
        variant="secondary"
      >
        {isGenerating ? formCopy.generating : formCopy.generate}
      </Button>
      {errorMessage && !isWarningOpen ? (
        <InlineError message={errorMessage} traceId={errorTraceId} />
      ) : null}
      <ConfirmDialog
        confirmLabel={formCopy.generateConfirm}
        description={formCopy.generateWarning}
        errorMessage={errorMessage}
        errorTraceId={errorTraceId}
        isPending={isGenerating}
        onConfirm={() => {
          void generate.run(edits);
        }}
        onOpenChange={generate.closeWarning}
        open={isWarningOpen}
        pendingLabel={formCopy.generating}
        title={formCopy.generateWarningTitle}
      />
    </div>
  );
}
