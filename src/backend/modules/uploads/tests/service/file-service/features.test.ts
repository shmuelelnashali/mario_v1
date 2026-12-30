import { describe, expect, it, vi } from "vitest";

import {
  getFeaturesByQuery,
  NO_FEATURES_MESSAGE,
} from "../../../service/file-service/features";
import type {
  FileServiceClient,
  FileServiceFeaturesPage,
  FileSourceQuery,
} from "../../../service/file-service/types";

const query: FileSourceQuery = {
  size: 2,
  layer_name: ["poles"],
};

function client(
  counts: number[],
  pages: FileServiceFeaturesPage[] = [],
): FileServiceClient {
  const features = vi.fn();
  for (const page of pages) {
    features.mockResolvedValueOnce(page);
  }
  const countEntities = vi.fn();
  for (const count of counts) {
    countEntities.mockResolvedValueOnce(count);
  }
  return { getFiles: vi.fn(), countEntities, features };
}

async function collect(stream: Awaited<ReturnType<typeof getFeaturesByQuery>>) {
  const rows: unknown[] = [];
  for await (const page of stream.pages) {
    rows.push(...page);
  }
  return rows;
}

describe("getFeaturesByQuery", () => {
  it("follows nextPage while the service has more results", async () => {
    const fake = client(
      [3],
      [
        { results: [{ id: 1 }, { id: 2 }], hasMoreResults: true, nextPage: 2 },
        { results: [{ id: 3 }], hasMoreResults: false, nextPage: null },
      ],
    );
    const stream = await getFeaturesByQuery(fake, query);

    expect(stream.total).toBe(3);
    expect(await collect(stream)).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(fake.features).toHaveBeenNthCalledWith(1, query);
    expect(fake.features).toHaveBeenNthCalledWith(2, { ...query, page: 2 });
    expect(query).not.toHaveProperty("page");
  });

  it("recounts without the layer filter when the layer has no features", async () => {
    const fake = client(
      [0, 5],
      [{ results: [{ id: 1 }], hasMoreResults: false, nextPage: null }],
    );
    const stream = await getFeaturesByQuery(fake, query);

    expect(stream.total).toBe(5);
    expect(fake.countEntities).toHaveBeenLastCalledWith({ size: 2 });
    await collect(stream);
    expect(fake.features).toHaveBeenCalledWith({ size: 2 });
  });

  it("rejects when there are no features at all", async () => {
    await expect(
      getFeaturesByQuery(client([0, 0]), query),
    ).rejects.toMatchObject({ status: 422, message: NO_FEATURES_MESSAGE });
  });

  it("stops on an empty page or a missing next page", async () => {
    const empty = client(
      [4],
      [{ results: [], hasMoreResults: true, nextPage: 2 }],
    );
    expect(await collect(await getFeaturesByQuery(empty, query))).toEqual([]);
    expect(empty.features).toHaveBeenCalledTimes(1);

    const stuck = client(
      [4],
      [{ results: [{ id: 1 }], hasMoreResults: true, nextPage: null }],
    );
    expect(await collect(await getFeaturesByQuery(stuck, query))).toEqual([
      { id: 1 },
    ]);
    expect(stuck.features).toHaveBeenCalledTimes(1);
  });
});
