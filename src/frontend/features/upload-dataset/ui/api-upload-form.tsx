"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";

import type { ApiUploadSource, FileServiceUploadRequest } from "../model/types";
import { useApiUploadForm } from "../model/use-api-upload-form";
import { ApiFileLayerList } from "./api-file-layer-list";

type CatalogOption = {
  id: string;
  display_name: string;
};

type ApiUploadFormProps = {
  source: ApiUploadSource;
  catalogs: CatalogOption[] | undefined;
  isBusy?: boolean;
  onBackAction: () => void;
  onSubmitAction?: (request: FileServiceUploadRequest) => void;
};

type Form = ReturnType<typeof useApiUploadForm>;

const SELECT_CLASS = "border-input bg-background rounded-md border px-3 py-2";

function ItemFields({
  form,
  catalogs,
  disabled,
}: {
  form: Form;
  catalogs: CatalogOption[] | undefined;
  disabled: boolean;
}) {
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.showFiles();
      }}
    >
      {form.queryFields.length > 1 ? (
        <label className="flex w-full flex-col gap-1">
          <span>{copy.upload.apiQueryField}</span>
          <select
            className={SELECT_CLASS}
            value={form.queryField}
            disabled={disabled}
            onChange={(event) => {
              const next = form.queryFields.find(
                (field) => field === event.target.value,
              );
              if (next) {
                form.setQueryField(next);
              }
            }}
          >
            {form.queryFields.map((field) => (
              <option key={field} value={field}>
                {copy.upload.apiQueryFields[field]}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="flex w-full flex-col gap-1">
        <span>{copy.upload.apiQueryFields[form.queryField]}</span>
        <Input
          value={form.queryValue}
          placeholder={
            form.queryField === "item_id"
              ? copy.upload.apiItemIdPlaceholder
              : copy.upload.apiQueryValuePlaceholder
          }
          disabled={disabled}
          dir="ltr"
          onChange={(event) => form.setQueryValue(event.target.value)}
        />
      </label>
      <label className="flex w-full flex-col gap-1">
        <span>{copy.upload.catalog}</span>
        <select
          className={SELECT_CLASS}
          value={form.catalogId}
          disabled={disabled}
          onChange={(event) => form.setCatalogId(event.target.value)}
        >
          <option value="">—</option>
          {catalogs?.map((catalog) => (
            <option key={catalog.id} value={catalog.id}>
              {catalog.display_name}
            </option>
          ))}
        </select>
      </label>
      <Button
        type="submit"
        className="self-start"
        disabled={disabled || !form.canShowFiles}
      >
        {copy.upload.apiShowFiles}
      </Button>
    </form>
  );
}

function UniteLayersToggle({
  form,
  disabled,
}: {
  form: Form;
  disabled: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        aria-label={copy.upload.apiUniteLayers}
        checked={form.shouldUnite}
        disabled={disabled}
        onCheckedChange={(checked) => {
          form.setShouldUnite(checked === true);
        }}
      />
      <span>{copy.upload.apiUniteLayers}</span>
    </label>
  );
}

export function ApiUploadForm({
  source,
  catalogs,
  isBusy = false,
  onBackAction,
  onSubmitAction,
}: ApiUploadFormProps) {
  const form = useApiUploadForm(source);
  const canImport = !isBusy && form.request !== null;

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-4">
      <p className="font-medium">{source.name}</p>
      <ItemFields form={form} catalogs={catalogs} disabled={isBusy} />
      {form.hasShownFiles ? (
        <>
          <ApiFileLayerList
            items={form.items}
            isLoading={form.metadataQuery.isFetching}
            error={form.metadataQuery.error}
            disabled={isBusy}
            isLayerSelectedAction={form.isLayerSelected}
            onToggleLayerAction={form.toggleLayer}
          />
          <UniteLayersToggle form={form} disabled={isBusy} />
          <Button
            type="button"
            className="self-start"
            disabled={!canImport}
            onClick={() => {
              if (form.request) {
                onSubmitAction?.(form.request);
              }
            }}
          >
            {`${copy.upload.apiImportLayers} (${form.unitCount})`}
          </Button>
        </>
      ) : null}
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
