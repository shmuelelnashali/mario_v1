export type PaginationState = {
  page: number;
  pageSize: number;
};

export type PaginationSync = {
  /** Page size the peer must switch to (applied first: it resets the page). */
  pageSize?: number;
  page?: number;
};

/**
 * What the peer grid must change to show the same page as the grid the user
 * just paged. Empty when they already match, which also stops the echo.
 */
export function getPaginationSync(
  own: PaginationState,
  peer: PaginationState,
): PaginationSync {
  const sync: PaginationSync = {};
  if (own.pageSize !== peer.pageSize) {
    sync.pageSize = own.pageSize;
  }
  if (own.page !== peer.page || sync.pageSize !== undefined) {
    sync.page = own.page;
  }
  return sync;
}
