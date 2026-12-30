import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const CHUNKS_DIR = ".next/static/chunks";

// Chunk names are content hashes, so the heavy chunks loaded only on the
// Dataset workspace are found by a string their package embeds.
const LAZY_PACKAGES = [
  // The AG Grid packages alone are about 415 KB with the modules the grids
  // register. 460 KB leaves room for the menu, clipboard and rich select modules.
  { name: "ag-grid-chunk", marker: "ag-grid-enterprise", limit: "460 KB" },
  { name: "openlayers-chunk", marker: "ol-viewport", limit: "150 KB" },
];

const chunks = readdirSync(CHUNKS_DIR, { recursive: true })
  .filter((file) => file.endsWith(".js"))
  .map((file) => join(CHUNKS_DIR, file).replaceAll("\\", "/"));

const sources = new Map(
  chunks.map((file) => [file, readFileSync(file, "utf8")]),
);

const lazyBudgets = LAZY_PACKAGES.map(({ name, marker, limit }) => {
  const path = chunks.filter((file) => sources.get(file).includes(marker));
  if (path.length === 0) {
    throw new Error(
      `No chunk in ${CHUNKS_DIR} contains "${marker}"; update the ${name} size budget.`,
    );
  }
  return { name, path, limit, gzip: true };
});

const lazyChunks = new Set(lazyBudgets.flatMap((budget) => budget.path));

export default [
  {
    name: "next-static-chunks",
    path: chunks.filter((file) => !lazyChunks.has(file)),
    limit: "620 KB",
    gzip: true,
  },
  ...lazyBudgets,
];
