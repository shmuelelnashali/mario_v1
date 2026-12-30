"use client";

import type { ReactNode, Ref } from "react";

import { cn } from "@/shared/lib/utils";
import { FormControl, FormMessage, useFormField } from "@/shared/ui/form";

type ViewQueryGroupProps = {
  label: string;
  focusRef: Ref<HTMLFieldSetElement>;
  children: ReactNode;
};

/** A labelled set of controls that carries one form error. */
export function ViewQueryGroup({
  label,
  focusRef,
  children,
}: ViewQueryGroupProps) {
  const { error } = useFormField();
  return (
    <FormControl>
      <fieldset
        className="focus-visible:ring-ring flex min-w-0 flex-col gap-2 rounded-lg outline-hidden focus-visible:ring-2"
        ref={focusRef}
        tabIndex={-1}
      >
        <legend
          className={cn(
            "mb-2 text-sm leading-none font-medium",
            error && "text-destructive",
          )}
        >
          {label}
        </legend>
        {children}
        <FormMessage />
      </fieldset>
    </FormControl>
  );
}
