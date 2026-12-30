# Ingestion import pipeline

How upload formats become staging rows, and how to add a new parser.

## Shared pipeline

```mermaid
flowchart LR
  detect[detectFormat]
  inspect[inspectUploadFile]
  open[openImportRows]
  project[projectSourceRows]
  copy[loadRawRows COPY]
  convert[typed insert plus geom]
  detect --> inspect --> open --> project --> copy --> convert
```

1. **Detect + inspect** — `detectFormat` then per-format `inspect*` via [`./parsers/index.ts`](./parsers/index.ts). Samples land in the upload work dir (`sample-cache`).
2. **Open for import** — `openImportRows` in [`import-layer.ts`](./import-layer.ts) (CSV/JSON streamers, or `parseLayerTable` for other formats).
3. **Project** — **`projectSourceRows`** (same file) turns each `{ source_name: value }` row into a `string[]` in `columnConfig` order (missing cells → `""`).
4. **COPY** — [`loadRawRows`](../../../core/physical/staging.ts) re-encodes those arrays as CSV text into TEMP `stg_load`, then `INSERT…SELECT` casts types and optional `ST_GeomFromGeoJSON`.
5. **Index + seed** — raw indexes / `ANALYZE`, then one work row per raw row, keyed by `mario_id`; `ref_id` is `<dataset id>-<mario_row_no>` (the row's position in the source).

Staging accepts `AsyncIterable<string[]>`, not a file path. That is why every format currently goes through projection and CSV re-encode for `COPY FROM STDIN`.

### CSV fast path

When the file header names match `columnConfig` `source_name`s **in the same order**, import streams the temp file with `COPY … HEADER true` (`loadRawRows({ csvFilePath })`) and skips `projectSourceRows` / Node re-encode. Profile detail includes `directFile=true`. Reorder or subset falls back to the shared path above. Postgres CSV COPY failures map to the same stable `ValidationError` detail as inspect CSV failures.

## Where format code lives

| Concern                                                    | Location                                     |
| ---------------------------------------------------------- | -------------------------------------------- |
| Types (`DetectedFormat`, `DiscoveredLayer`, `ParsedTable`) | [`./parsers/types.ts`](./parsers/types.ts)   |
| Detect                                                     | [`./parsers/detect.ts`](./parsers/detect.ts) |
| Inspect / parse dispatch                                   | [`./parsers/index.ts`](./parsers/index.ts)   |
| CSV open / header peek                                     | [`./parsers/csv.ts`](./parsers/csv.ts)       |
| Import wiring (`openImportRows`, `projectSourceRows`)      | [`import-layer.ts`](./import-layer.ts)       |
| Upload allowlist                                           | [`upload.ts`](./upload.ts)                   |

## Checklist: add a new parser / format

1. Add the value to `DetectedFormat` and teach `detectFormat` (extension and content sniff if needed).
2. Implement `inspectX` (discovered layers) and `parseXTable` (columns + string-cell rows). Optional `openXImport` streaming API for large files.
3. Wire `inspectFormat` and `parseLayerTable` in `parsers/index.ts` (keep the `never` exhaustive default).
4. Wire `openImportRows` in `import-layer.ts` if you need a streaming open; otherwise the `parseLayerTable` branch is enough.
5. Allow the extension in [`upload.ts`](./upload.ts) and in the frontend allowed-extension / copy lists if users can upload it.
6. Update OpenAPI / generated client if the public contract mentions formats.
7. Add unit tests under `./parsers/` (and import-layer if behavior differs).
8. Geometry: use a source column name recognized by `isGeometrySourceColumn`, or extend that helper.
9. Prefer not to change staging unless rows cannot be expressed as `Record<string, string>`. Format-specific COPY shortcuts (like the CSV file stream) are exceptions; document them here when added.

See also format limits: [`docs/backend/ingestion-formats.md`](../../../../../docs/backend/ingestion-formats.md).
