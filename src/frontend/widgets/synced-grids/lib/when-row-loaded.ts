import type { GridApi, IRowNode } from "ag-grid-community";

type RowSource<TRow> = Pick<
  GridApi<TRow>,
  "getRowNode" | "addEventListener" | "removeEventListener"
>;

/** Long enough for a slow page, short enough not to leak a listener. */
const ROW_LOAD_TIMEOUT_MS = 10_000;

/**
 * The row's node once its page has loaded, or null on timeout. After a page
 * jump the server-side model has only loading stubs (or nothing) at the new
 * indexes, and scrolling to one of those throws, so wait for the real row.
 */
export function whenRowLoaded<TRow>(
  api: RowSource<TRow>,
  rowId: string,
  timeoutMs = ROW_LOAD_TIMEOUT_MS,
): Promise<IRowNode<TRow> | null> {
  const loaded = (): IRowNode<TRow> | null => {
    const node = api.getRowNode(rowId);
    return node && !node.stub ? node : null;
  };
  const now = loaded();
  if (now) {
    return Promise.resolve(now);
  }
  return new Promise((resolve) => {
    const finish = (node: IRowNode<TRow> | null) => {
      clearTimeout(timer);
      api.removeEventListener("modelUpdated", onModelUpdated);
      resolve(node);
    };
    const onModelUpdated = () => {
      const node = loaded();
      if (node) {
        finish(node);
      }
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    api.addEventListener("modelUpdated", onModelUpdated);
  });
}
