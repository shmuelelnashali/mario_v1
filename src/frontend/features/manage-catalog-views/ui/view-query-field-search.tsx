"use client";

import type { Ref } from "react";

import { copy } from "@/shared/copy";
import { Input } from "@/shared/ui/input";

const formCopy = copy.catalogs.views.form;

type ViewQueryFieldSearchProps = {
  panelTitle: string;
  value: string;
  onChange: (value: string) => void;
  inputRef: Ref<HTMLInputElement>;
};

export function ViewQueryFieldSearch({
  panelTitle,
  value,
  onChange,
  inputRef,
}: ViewQueryFieldSearchProps) {
  return (
    <Input
      aria-label={`${formCopy.searchFields} — ${panelTitle}`}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        // Enter in a search box would otherwise submit the surrounding form.
        if (event.key === "Enter") {
          event.preventDefault();
        }
      }}
      placeholder={formCopy.searchFields}
      ref={inputRef}
      type="search"
      value={value}
    />
  );
}
