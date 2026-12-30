"use client";

import { useId } from "react";

import type { CatalogViewVersion } from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

const formCopy = copy.catalogs.views.form;

const VERSION_DATE_FORMAT = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "short",
  timeStyle: "short",
});

function viewVersionLabel(version: CatalogViewVersion): string {
  return formCopy.versionLabel
    .replace("{number}", String(version.version_number))
    .replace(
      "{date}",
      VERSION_DATE_FORMAT.format(new Date(version.created_at)),
    );
}

type ViewQueryVersionPickerProps = {
  versions: readonly CatalogViewVersion[];
  /** `null` shows a prompt until the user picks a version. */
  selectedId: string | null;
  isDisabled?: boolean;
  onSelect: (version: CatalogViewVersion) => void;
};

/** Marking the version whose VIEW entity exists in SDE waits for the SDE connection. */
export function ViewQueryVersionPicker({
  versions,
  selectedId,
  isDisabled = false,
  onSelect,
}: ViewQueryVersionPickerProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{formCopy.version}</Label>
      <NativeSelect
        disabled={isDisabled}
        id={id}
        onChange={(event) => {
          const version = versions.find(
            (item) => item.id === event.target.value,
          );
          if (version) {
            onSelect(version);
          }
        }}
        value={selectedId ?? ""}
      >
        {selectedId === null ? (
          <option disabled value="">
            {formCopy.versionPlaceholder}
          </option>
        ) : null}
        {versions.map((version, index) => (
          <option key={version.id} value={version.id}>
            {index === 0 ? formCopy.latestVersion : viewVersionLabel(version)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
