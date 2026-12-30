import "server-only";

import { ValidationError } from "@/core/errors";

import type {
  FileServiceClient,
  FileServiceFeatureRow,
  FileSourceQuery,
} from "./types";

export const NO_FEATURES_MESSAGE =
  "File has no features. Choose files with at least one";

export type FeatureStream = {
  /** Number of features the service reports for the query. */
  total: number;
  /** Pages in the order the service returns them. */
  pages: AsyncGenerator<FileServiceFeatureRow[]>;
};

async function* readPages(
  client: FileServiceClient,
  query: FileSourceQuery,
): AsyncGenerator<FileServiceFeatureRow[]> {
  let pageNumber: number | undefined;
  for (;;) {
    const page = await client.features(
      pageNumber === undefined ? query : { ...query, page: pageNumber },
    );
    if (page.results.length === 0) {
      return;
    }
    yield page.results;
    if (!page.hasMoreResults || page.nextPage === null) {
      return;
    }
    pageNumber = page.nextPage;
  }
}

/**
 * Counts the query's features first; when there are none, counts again
 * without the layer filter. No features at all is an error. The returned
 * pages follow `nextPage` while the service reports more results.
 */
export async function getFeaturesByQuery(
  client: FileServiceClient,
  query: FileSourceQuery,
): Promise<FeatureStream> {
  let request = query;
  let total = await client.countEntities(request);
  if (total === 0) {
    const { layer_name: dropped, ...withoutLayer } = request;
    void dropped;
    request = withoutLayer;
    total = await client.countEntities(request);
  }
  if (total === 0) {
    throw new ValidationError(NO_FEATURES_MESSAGE);
  }
  return { total, pages: readPages(client, request) };
}
