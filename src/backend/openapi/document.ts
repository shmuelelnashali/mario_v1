import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";

import { registerAuthPaths } from "./paths/auth";
import { registerDatasetsPaths } from "./paths/datasets";
import { registerIngestionPaths } from "./paths/ingestion";
import { registerFieldDefinitionPaths } from "./paths/field-definitions";
import { registerFieldTypesPaths } from "./paths/field-types";
import { registerCatalogsPaths } from "./paths/catalogs";
import { registerPublishingPaths } from "./paths/publishing";
import { registerRunsPaths } from "./paths/runs";
import { registerCatalogStandardPaths } from "./paths/catalog-standard";
import { registerSystemPaths } from "./paths/system";
import { registerTeamsPaths } from "./paths/teams";
import { registerRulesPaths } from "./paths/rules";
import { registerTransformsPaths } from "./paths/transforms";
import { registerUsersPaths } from "./paths/users";
import { registerViewsPaths } from "./paths/views";
import { registerComponents } from "./register-components";

/**
 * Build the Mario OpenAPI 3.1 document from Zod schemas + path registries.
 * Source of truth: module schemas and this folder — not hand-edited YAML.
 */
export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();
  const schemas = registerComponents(registry);

  registerSystemPaths(registry, schemas);
  registerAuthPaths(registry, schemas);
  registerUsersPaths(registry, schemas);
  registerTeamsPaths(registry, schemas);
  registerCatalogsPaths(registry, schemas);
  registerFieldDefinitionPaths(registry, schemas);
  registerFieldTypesPaths(registry, schemas);
  registerTransformsPaths(registry, schemas);
  registerCatalogStandardPaths(registry, schemas);
  registerRulesPaths(registry, schemas);
  registerViewsPaths(registry, schemas);
  registerDatasetsPaths(registry, schemas);
  registerPublishingPaths(registry, schemas);
  registerRunsPaths(registry, schemas);
  registerIngestionPaths(registry, schemas);

  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "Mario API",
      version: "0.1.0",
      description: "HTTP contract between the Mario client and Route Handlers.",
      contact: {
        name: "Mario team",
        url: "https://gitlab.com/nintendo770/mario2/supermario",
      },
    },
    servers: [{ url: "/" }],
    tags: [
      { name: "system", description: "Liveness and readiness" },
      {
        name: "auth",
        description: "Login, refresh, logout, and current user",
      },
      { name: "users", description: "User administration" },
      {
        name: "teams",
        description: "Teams, memberships, catalogs, and particular permissions",
      },
      {
        name: "catalogs",
        description: "Catalogs and target tables",
      },
      {
        name: "standards",
        description: "Field library, field types, and catalog standard editor",
      },
      {
        name: "processing",
        description: "Closed transform catalog and Dataset rows",
      },
      {
        name: "rules",
        description:
          "Global rule library, field rules (fill / check) and table routes",
      },
      { name: "datasets", description: "Dataset row actions" },
      { name: "ingestion", description: "File uploads and imports" },
      { name: "map", description: "Map features of a Dataset" },
      {
        name: "publishing",
        description: "Commits: approved rows on their way to the target",
      },
      { name: "runs", description: "Async runs: status, events, cancel" },
    ],
    security: [{ cookieAuth: [] }],
  });
}
