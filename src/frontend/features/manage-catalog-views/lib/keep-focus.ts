/**
 * Moves focus off a control that is about to disappear, onto the same control
 * of a neighboring row or else onto `fallback`.
 */
export function focusNeighborRow(
  control: HTMLElement,
  fallback: HTMLElement | null,
) {
  const row = control.closest("li");
  const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
  const controls = row ? [...row.querySelectorAll("button")] : [];
  const position = controls.findIndex((button) => button === control);
  const target = neighbor?.querySelectorAll("button")[position];
  (target ?? fallback)?.focus();
}
