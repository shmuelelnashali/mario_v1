import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  buildLayerIndex,
  readLayerLines,
} from "../../../scripts/mock-file-api/layer-index";

let dir = "";

function writeFixture(text: string): string {
  dir = mkdtempSync(path.join(tmpdir(), "layer-index-"));
  const file = path.join(dir, "layer.ndjson");
  writeFileSync(file, text);
  return file;
}

afterEach(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
    dir = "";
  }
});

describe("buildLayerIndex", () => {
  it("counts lines and skips blank ones", async () => {
    const index = await buildLayerIndex(
      writeFixture('{"a":1}\n\n{"a":2}\n{"a":3}'),
    );
    expect(index.count).toBe(3);
    expect(await readLayerLines(index, 0, 10)).toEqual([
      '{"a":1}',
      '{"a":2}',
      '{"a":3}',
    ]);
  });

  it("reads a range by offset and limit", async () => {
    const lines = Array.from({ length: 20 }, (_, i) => `{"i":${i}}`);
    const index = await buildLayerIndex(writeFixture(`${lines.join("\n")}\n`));
    expect(index.count).toBe(20);
    expect(await readLayerLines(index, 18, 5)).toEqual([
      '{"i":18}',
      '{"i":19}',
    ]);
    expect(await readLayerLines(index, 20, 5)).toEqual([]);
  });

  it("handles multi-byte text", async () => {
    const index = await buildLayerIndex(
      writeFixture('{"name":"רחוב הרצל"}\n{"name":"שני"}\n'),
    );
    expect(await readLayerLines(index, 1, 1)).toEqual(['{"name":"שני"}']);
  });

  it("indexes an empty file", async () => {
    const index = await buildLayerIndex(writeFixture(""));
    expect(index.count).toBe(0);
    expect(await readLayerLines(index, 0, 10)).toEqual([]);
  });
});
