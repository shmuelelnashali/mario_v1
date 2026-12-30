import type { IServerSideGetRowsParams } from "ag-grid-community";
import { describe, expect, it, vi } from "vitest";

import type { RowsRequest, RowsResponse } from "@/entities/dataset";

import { createDatasource } from "./create-datasource";

type Row = { mario_cursor: string };

const cityFilter = {
  filterType: "text" as const,
  type: "equals" as const,
  filter: "north",
};
const tagFilter = { filterType: "text", type: "blank" };

function createParams(request: Partial<IServerSideGetRowsParams["request"]>) {
  const success = vi.fn();
  const fail = vi.fn();
  const params = {
    request: { startRow: 0, endRow: 100, filterModel: null, ...request },
    success,
    fail,
  } as unknown as IServerSideGetRowsParams<Row>;
  return { params, success, fail };
}

/** `count` rows whose ids encode their index, so cursors are predictable. */
function rowsFrom(start: number, count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    mario_cursor: `id-${start + i}`,
  }));
}

/** A server that pages by index and counts 1,000 rows when asked. */
function createServer() {
  return vi.fn((request: RowsRequest): Promise<RowsResponse<Row>> =>
    Promise.resolve({
      rows: rowsFrom(request.startRow, request.endRow - request.startRow),
      lastRow: request.includeTotal ? 1000 : null,
    }),
  );
}

describe("createDatasource", () => {
  it("sends the combined filter model and returns rows with the total", async () => {
    const fetchRows = vi
      .fn()
      .mockResolvedValue({ rows: [{ mario_cursor: "a" }], lastRow: 7 });
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({ tag: tagFilter }),
      getAreaId: () => null,
    });
    const { params, success } = createParams({
      filterModel: { city: cityFilter },
    });

    datasource.getRows(params);

    await vi.waitFor(() => {
      expect(success).toHaveBeenCalledWith({
        rowData: [{ mario_cursor: "a" }],
        rowCount: 7,
      });
    });
    expect(fetchRows).toHaveBeenCalledWith({
      startRow: 0,
      endRow: 100,
      filterModel: { tag: tagFilter, city: cityFilter },
      areaId: null,
      after: null,
      includeTotal: true,
    });
  });

  it("opens the next block after the previous block's last id", async () => {
    const fetchRows = createServer();
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const first = createParams({ startRow: 0, endRow: 100 });
    datasource.getRows(first.params);
    await vi.waitFor(() => expect(first.success).toHaveBeenCalled());
    const second = createParams({ startRow: 100, endRow: 200 });

    datasource.getRows(second.params);

    await vi.waitFor(() =>
      expect(second.success).toHaveBeenCalledWith({
        rowData: rowsFrom(100, 100),
        rowCount: 1000,
      }),
    );
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({ after: "id-99", includeTotal: false }),
    );
  });

  it("waits for a block still loading before opening the one after it", async () => {
    const fetchRows = createServer();
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const first = createParams({ startRow: 0, endRow: 100 });
    const second = createParams({ startRow: 100, endRow: 200 });

    datasource.getRows(first.params);
    datasource.getRows(second.params);

    await vi.waitFor(() => expect(second.success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({ startRow: 100, after: "id-99" }),
    );
  });

  it("leaves a jump with no known cursor to the server", async () => {
    const fetchRows = createServer();
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const jump = createParams({ startRow: 900, endRow: 1000 });

    datasource.getRows(jump.params);

    await vi.waitFor(() => expect(jump.success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenCalledWith(
      expect.objectContaining({ startRow: 900, after: null }),
    );
  });

  it("opens a seeded block by its cursor", async () => {
    const fetchRows = createServer();
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    datasource.seedCursor(
      { filterModel: { city: cityFilter }, areaId: null },
      500,
      "id-499",
    );
    const jump = createParams({
      startRow: 500,
      endRow: 600,
      filterModel: { city: cityFilter },
    });

    datasource.getRows(jump.params);

    await vi.waitFor(() => expect(jump.success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenCalledWith(
      expect.objectContaining({ startRow: 500, after: "id-499" }),
    );
  });

  it("starts over, total included, when the filter changes", async () => {
    const fetchRows = createServer();
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const first = createParams({ startRow: 0, endRow: 100 });
    datasource.getRows(first.params);
    await vi.waitFor(() => expect(first.success).toHaveBeenCalled());
    const filtered = createParams({
      startRow: 100,
      endRow: 200,
      filterModel: { city: cityFilter },
    });

    datasource.getRows(filtered.params);

    await vi.waitFor(() => expect(filtered.success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({ after: null, includeTotal: true }),
    );
  });

  it("sends the drawn area with the request", async () => {
    const fetchRows = createServer();
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => "ARA-1",
    });
    const { params, success } = createParams({});

    datasource.getRows(params);

    await vi.waitFor(() => expect(success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenCalledWith(
      expect.objectContaining({ areaId: "ARA-1" }),
    );
  });

  it("starts over, total included, when only the area changes", async () => {
    const fetchRows = createServer();
    let areaId: string | null = null;
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => areaId,
    });
    const first = createParams({ startRow: 0, endRow: 100 });
    datasource.getRows(first.params);
    await vi.waitFor(() => expect(first.success).toHaveBeenCalled());
    areaId = "ARA-1";
    const inArea = createParams({ startRow: 100, endRow: 200 });

    datasource.getRows(inArea.params);

    await vi.waitFor(() => expect(inArea.success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({
        areaId: "ARA-1",
        after: null,
        includeTotal: true,
      }),
    );
  });

  it("gives no cursor past a short last block", async () => {
    const fetchRows = vi
      .fn()
      .mockResolvedValueOnce({ rows: rowsFrom(0, 40), lastRow: 40 })
      .mockResolvedValue({ rows: [], lastRow: null });
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const first = createParams({ startRow: 0, endRow: 100 });
    datasource.getRows(first.params);
    await vi.waitFor(() => expect(first.success).toHaveBeenCalled());
    const after = createParams({ startRow: 100, endRow: 200 });

    datasource.getRows(after.params);

    await vi.waitFor(() => expect(after.success).toHaveBeenCalled());
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({ after: null }),
    );
  });

  it("defaults a missing range to an empty request at the start", async () => {
    const fetchRows = vi.fn().mockResolvedValue({ rows: [], lastRow: 0 });
    const datasource = createDatasource<Row>({
      fetchRows,
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const { params, success } = createParams({
      startRow: undefined,
      endRow: undefined,
    });

    datasource.getRows(params);

    await vi.waitFor(() => {
      expect(success).toHaveBeenCalled();
    });
    expect(fetchRows).toHaveBeenCalledWith(
      expect.objectContaining({ startRow: 0, endRow: 0, filterModel: {} }),
    );
  });

  it("reports a failed request to the grid", async () => {
    const datasource = createDatasource<Row>({
      fetchRows: vi.fn().mockRejectedValue(new Error("offline")),
      getPeerFilterModel: () => ({}),
      getAreaId: () => null,
    });
    const { params, fail } = createParams({});

    datasource.getRows(params);

    await vi.waitFor(() => {
      expect(fail).toHaveBeenCalled();
    });
  });
});
