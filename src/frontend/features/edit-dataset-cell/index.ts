/**
 * Feature: hand-edit enrichment cells (typed text, or a list picker with hierarchy),
 * one row at a time or every selected row at once after a confirmation.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
export { selectionEditOf } from "./lib/selection-edit";
export type { SelectionEdit } from "./lib/selection-edit";
export { submitCellEdit } from "./model/submit-cell-edit";
export { submitSelectionEdit } from "./model/submit-selection-edit";
export { withCellEditing } from "./ui/cell-editing";
export { ConfirmSelectionEdit } from "./ui/confirm-selection-edit";
