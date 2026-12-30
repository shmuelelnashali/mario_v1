/** Zero-based page (or block) that holds a zero-based row index. */
export function pageOfRow(rowIndex: number, pageSize: number): number {
  return Math.floor(rowIndex / pageSize);
}
