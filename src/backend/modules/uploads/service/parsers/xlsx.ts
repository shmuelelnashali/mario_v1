import "server-only";

import ExcelJS from "exceljs";

import type { DiscoveredLayer, ParsedTable } from "./types";

export async function inspectXlsx(
  filePath: string,
): Promise<DiscoveredLayer[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  return workbook.worksheets.map((sheet) => ({
    key: sheet.name,
    display_name: sheet.name,
    row_count_estimate: Math.max(sheet.rowCount - 1, 0),
  }));
}

export async function parseXlsxTable(
  filePath: string,
  sheetName: string,
  maxRows = Number.POSITIVE_INFINITY,
): Promise<ParsedTable> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet =
    workbook.getWorksheet(sheetName) ?? workbook.worksheets[0] ?? null;
  if (!sheet) {
    return { columns: [], rows: [] };
  }

  const headerRow = sheet.getRow(1);
  const columns: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    columns[colNumber - 1] = String(cell.text || `col_${colNumber}`);
  });

  const rows: Record<string, string>[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1 || rows.length >= maxRows) {
      return;
    }
    const record: Record<string, string> = {};
    columns.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      record[column] = cell.text ?? "";
    });
    rows.push(record);
  });
  return { columns, rows };
}
