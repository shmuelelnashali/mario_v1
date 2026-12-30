import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { detectFormat } from "../../../service/parsers/detect";

describe("detectFormat", () => {
  it("detects by extension", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-detect-"));
    const csvPath = join(dir, "sample.csv");
    await writeFile(csvPath, "a,b\n1,2\n");
    expect(await detectFormat(csvPath, "sample.csv")).toBe("csv");
    expect(await detectFormat(csvPath, "sample.json")).toBe("json");
    expect(await detectFormat(csvPath, "parcels.geojson")).toBe("json");
    expect(await detectFormat(csvPath, "layer.shp")).toBe("shp");
    expect(await detectFormat(csvPath, "data.gdb.zip")).toBe("gdb");
  });

  it("sniffs JSON content without extension", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-detect-"));
    const path = join(dir, "blob");
    await writeFile(path, '[{"id":1}]');
    expect(await detectFormat(path, "blob")).toBe("json");
  });

  it("rejects unsupported ZIP archives renamed as .csv", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-detect-"));
    const path = join(dir, "israel_cities_1000000.csv");
    const name = "Index/Document.iwa";
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(0, 18);
    local.writeUInt32LE(0, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    await writeFile(path, local);

    await expect(
      detectFormat(path, "israel_cities_1000000.csv"),
    ).rejects.toThrow(/Unsupported ZIP archive/);
  });
});
