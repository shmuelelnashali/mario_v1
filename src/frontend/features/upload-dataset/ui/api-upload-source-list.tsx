"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

import { useFileServiceSources } from "../model/use-file-service-sources";

type ApiUploadSourceListProps = {
  onSelectAction: (sourceId: string) => void;
  onBackAction: () => void;
};

function SourcesStatus({
  isLoading,
  error,
  isEmpty,
}: {
  isLoading: boolean;
  error: Error | null;
  isEmpty: boolean;
}) {
  if (isLoading) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {copy.upload.apiSourcesLoading}
      </p>
    );
  }
  if (error) {
    return (
      <p className="text-destructive text-sm" role="alert">
        {error.message || copy.upload.apiSourcesFailed}
      </p>
    );
  }
  if (isEmpty) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {copy.upload.apiSourcesEmpty}
      </p>
    );
  }
  return null;
}

export function ApiUploadSourceList({
  onSelectAction,
  onBackAction,
}: ApiUploadSourceListProps) {
  const sourcesQuery = useFileServiceSources();
  const sources = sourcesQuery.data ?? [];
  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-4">
      <div className="flex flex-col gap-1">
        <p className="font-medium">{copy.upload.apiSourcesTitle}</p>
        <p className="text-muted-foreground text-sm">
          {copy.upload.apiSourcesHint}
        </p>
      </div>
      <SourcesStatus
        isLoading={sourcesQuery.isLoading}
        error={sourcesQuery.error}
        isEmpty={sourcesQuery.isSuccess && sources.length === 0}
      />
      <div className="flex flex-col gap-2">
        {sources.map((source) => (
          <Button
            key={source.id}
            type="button"
            variant="outline"
            className="h-auto justify-start px-4 py-3"
            onClick={() => {
              onSelectAction(source.id);
            }}
          >
            {source.name}
          </Button>
        ))}
      </div>
      <Button
        type="button"
        variant="ghost"
        className="self-start"
        onClick={onBackAction}
      >
        {copy.upload.back}
      </Button>
    </div>
  );
}
