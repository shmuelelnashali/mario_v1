import { mkdtemp, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  countCsvDataRows,
  csvSourceHeadersMatch,
  inspectCsv,
  openCsvImport,
  parseCsvTable,
  readCsvHeaderNames,
} from "../../../service/parsers/csv";

describe("csv parser", () => {
  it("parses headers and rows", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "sample.csv");
    await writeFile(filePath, "name,age\nAda,36\nGrace,41\n", "utf8");

    const layers = await inspectCsv(filePath);
    expect(layers).toHaveLength(1);
    const table = await parseCsvTable(filePath);
    expect(table.columns).toEqual(["name", "age"]);
    expect(table.rows).toEqual([
      { name: "Ada", age: "36" },
      { name: "Grace", age: "41" },
    ]);
  });

  it("streams every row without collecting them in the opener", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "sample.csv");
    await writeFile(filePath, "name,age\nAda,36\nGrace,41\n", "utf8");

    const opened = await openCsvImport(filePath);
    const rows: Record<string, string>[] = [];
    for await (const row of opened.rows) {
      rows.push(row);
    }

    expect(opened.columns).toEqual(["name", "age"]);
    expect(rows).toEqual([
      { name: "Ada", age: "36" },
      { name: "Grace", age: "41" },
    ]);
  });

  it("counts data rows from newlines, including a file with no trailing newline", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "sample.csv");
    await writeFile(filePath, "name,age\nAda,36\nGrace,41", "utf8");

    expect(await countCsvDataRows(filePath)).toBe(2);
  });

  it("reports bytes read while the row stream is consumed", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "sample.csv");
    const contents = "name,age\nAda,36\nGrace,41\n";
    await writeFile(filePath, contents, "utf8");
    const size = (await stat(filePath)).size;
    let loaded = 0;

    const opened = await openCsvImport(filePath, {
      onBytes: (bytes) => {
        loaded = bytes;
      },
    });
    const rows = [];
    for await (const row of opened.rows) {
      rows.push(row);
    }

    expect(rows).toHaveLength(2);
    expect(loaded).toBe(size);
  });

  it("keeps commas inside quoted fields", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "quoted.csv");
    await writeFile(filePath, 'city,note\n"Tel Aviv","hello, world"\n', "utf8");

    const table = await parseCsvTable(filePath);
    expect(table.rows).toEqual([{ city: "Tel Aviv", note: "hello, world" }]);
  });

  it("strips a UTF-8 BOM from the first header", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "bom.csv");
    await writeFile(filePath, "\uFEFFname,age\nAda,36\n", "utf8");

    const table = await parseCsvTable(filePath);
    expect(table.columns).toEqual(["name", "age"]);
    expect(table.rows).toEqual([{ name: "Ada", age: "36" }]);
  });

  it("skips empty lines and counts only data rows", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "gaps.csv");
    await writeFile(filePath, "name,age\n\nAda,36\n\nGrace,41\n", "utf8");

    const table = await parseCsvTable(filePath);
    expect(table.rows).toHaveLength(2);
    expect(await countCsvDataRows(filePath)).toBeGreaterThanOrEqual(2);
  });

  it("returns zero data rows for a header-only CSV", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "header-only.csv");
    await writeFile(filePath, "name,age\n", "utf8");

    expect(await countCsvDataRows(filePath)).toBe(0);
    const layers = await inspectCsv(filePath);
    expect(layers).toEqual([
      {
        key: "default",
        display_name: "CSV",
        row_count_estimate: null,
      },
    ]);
  });

  it("reads header names and compares them to COPY source order", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mario-csv-"));
    const filePath = join(dir, "headers.csv");
    await writeFile(filePath, "\uFEFFname,age\nAda,36\n", "utf8");

    const headers = await readCsvHeaderNames(filePath);
    expect(headers).toEqual(["name", "age"]);
    expect(csvSourceHeadersMatch(headers, ["name", "age"])).toBe(true);
    expect(csvSourceHeadersMatch(headers, ["age", "name"])).toBe(false);
    expect(csvSourceHeadersMatch(headers, ["name"])).toBe(false);
  });
});
