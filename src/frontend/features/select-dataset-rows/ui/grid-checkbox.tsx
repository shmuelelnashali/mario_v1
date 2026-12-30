"use client";

import { cn } from "@/shared/lib/utils";

type GridCheckboxProps = {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  /** Extra classes on the visible square, e.g. the header's own color. */
  className?: string;
  onChange: () => void;
};

/**
 * A checkbox that looks like the grid's own: AG Grid's checkbox markup, so it
 * takes the theme's colors, light and dark. The wrapper is the visible
 * square (its state classes draw the tick); the input sits over it, see-through,
 * and takes the click.
 */
export function GridCheckbox({
  label,
  checked,
  indeterminate = false,
  disabled = false,
  className,
  onChange,
}: GridCheckboxProps) {
  return (
    <div
      role="presentation"
      className={cn(
        "ag-checkbox-input-wrapper",
        // AG Grid sizes the box by the icon size, 12px in this compact theme;
        // the boxes alone go back to its default 16px, which its tick fits,
        // with the POC's rounder 6px corners.
        "[--ag-checkbox-border-radius:6px] [--ag-icon-size:16px]",
        checked && "ag-checked",
        !checked && indeterminate && "ag-indeterminate",
        disabled && "ag-disabled",
        className,
      )}
    >
      <input
        type="checkbox"
        className="ag-checkbox-input"
        aria-label={label}
        checked={checked}
        // A DOM property, not an attribute: React cannot set it from JSX.
        ref={(element) => {
          if (element) {
            element.indeterminate = indeterminate;
          }
        }}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}
