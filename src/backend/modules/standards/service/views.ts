import "server-only";

import { NotFoundError } from "@/core/errors";

import type { CatalogViewDto, CatalogViewVersionDto } from "../schemas";
import * as repository from "../repository";
import type {
  CatalogViewRow,
  CatalogViewVersionRow,
} from "../repository/views";
import {
  assertCanViewCatalog,
  requireActor,
  requireReadableCatalog,
} from "./shared";

type CatalogScope = { catalogId: string };
type ViewScope = CatalogScope & { viewId: string };
type VersionScope = ViewScope & { versionId: string };

function toVersionDto(row: CatalogViewVersionRow): CatalogViewVersionDto {
  return {
    id: row.id,
    view_id: row.view_id,
    catalog_id: row.catalog_id,
    version_number: row.version_number,
    alias: row.alias,
    description: row.description,
    sql_text: row.sql_text,
    geometry_field_key: row.geometry_field_key,
    table_ids: row.table_ids,
    fields: row.fields,
    entity_status: row.entity_status,
    stream_status: row.stream_status,
    created_at: row.created_at.toISOString(),
    created_by: row.created_by,
  };
}

export function toViewDto(
  view: CatalogViewRow,
  latest: CatalogViewVersionRow,
): CatalogViewDto {
  return {
    id: view.id,
    catalog_id: view.catalog_id,
    name: view.name,
    latest_version: toVersionDto(latest),
    created_at: view.created_at.toISOString(),
    updated_at: view.updated_at.toISOString(),
  };
}

async function requireView(input: ViewScope): Promise<CatalogViewRow> {
  const view = await repository.findViewById(input);
  if (!view) throw new NotFoundError("View not found");
  return view;
}

export async function listCatalogViews(
  request: Request,
  input: CatalogScope,
): Promise<CatalogViewDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  return loadLatestViews(input.catalogId);
}

export async function loadLatestViews(
  catalogId: string,
): Promise<CatalogViewDto[]> {
  const rows = await repository.listLatestViewsForCatalog(catalogId);
  return rows.map((row) => toViewDto(row.view, row.version));
}

export async function listCatalogViewVersions(
  request: Request,
  input: ViewScope,
): Promise<CatalogViewVersionDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  await requireView(input);
  const versions = await repository.listVersionsForView(input);
  return versions.map(toVersionDto);
}

export async function getCatalogViewVersion(
  request: Request,
  input: VersionScope,
): Promise<CatalogViewVersionDto> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  await requireView(input);
  const version = await repository.findVersionById(input);
  if (!version) throw new NotFoundError("View version not found");
  return toVersionDto(version);
}
