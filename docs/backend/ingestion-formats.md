# Ingestion formats (v1)

## Supported

| Format | Notes |
|--------|-------|
| CSV / TSV | Header row required; streamed via `csv-parse`. |
| JSON | Top-level array or object-of-arrays; nested objects flattened with `.` keys. |
| XLSX | One layer per worksheet (`exceljs`). |
| SHP | `.shp` or zip of shapefile companions (`shapefile` + `yauzl`). |
| GDB | Limited — see below. |

Original files land on **temp disk** (`UPLOAD_TEMP_DIR` / `core/storage/temp`). S3 originals are deferred (see code-quality uploads MUST / `.cursor` v1 exception).

Parser / import pipeline (including how to add a format): [`src/backend/modules/uploads/service/import-pipeline.md`](../../src/backend/modules/uploads/service/import-pipeline.md).

## File Geodatabase (GDB) limits

Node-only parse — **not** GDAL/OGR:

- Prefer `.gdb.zip`. Loose `.gdb` folders may fail depending on upload path.
- Feature-class discovery is heuristic (`.gdbtable` stems); system tables are skipped.
- Attribute and geometry extraction is incomplete; import may seed placeholder columns so the raw + enrichment pipeline remains exercisable.
- CRS may be unknown; SRID `4326` is never invented silently.
- Complex geometry types may be skipped.

Upgrade path: a stronger pure-JS FileGDB reader or an out-of-process GDAL worker (out of scope for v1).

## Staging result

Association is to a Catalog that has at least one active table with a field beyond its identity field. Per selected source layer the import creates **raw (גלם)** and a **work table** (`stg_enr_*`, registry kind `enrichment`) in Work PG, linked by `mario_id`. Work columns are the catalog's standard fields at the time of association, stored as canonical text and starting empty; each raw row gets one work row (`instance_no = 0`), and duplicates add instances.
