import "server-only";

import { tmpdir } from "node:os";
import { join } from "node:path";

import { z } from "zod";

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing required env: ${name}`);
  }
  return value;
}

function optional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function intEnv(
  name: string,
  value: string | undefined,
  fallback: number,
): number {
  if (value === undefined || value === "") {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid integer env ${name}=${value}`);
  }
  return parsed;
}

/** Non-negative integer (0 allowed), e.g. trusted proxy hop counts. */
function nonNegIntEnv(
  name: string,
  value: string | undefined,
  fallback: number,
): number {
  if (value === undefined || value === "") {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid non-negative integer env ${name}=${value}`);
  }
  return parsed;
}

function boolEnv(
  name: string,
  value: string | undefined,
  fallback: boolean,
): boolean {
  if (value === undefined || value === "") {
    return fallback;
  }
  switch (value.toLowerCase()) {
    case "1":
    case "true":
    case "yes":
      return true;
    case "0":
    case "false":
    case "no":
      return false;
    default:
      throw new Error(`Invalid boolean env ${name}=${value}`);
  }
}

export type S3Config = {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  forcePathStyle: boolean;
};

const FILE_UPLOAD_KINDS = ["file-service"] as const;
export type FileUploadKind = (typeof FILE_UPLOAD_KINDS)[number];

export const FILE_UPLOAD_QUERY_FIELDS = [
  "item_id",
  "file_id",
  "file_name",
  "file_path",
  "file_md5",
  "extension",
] as const;
export type FileUploadQueryField = (typeof FILE_UPLOAD_QUERY_FIELDS)[number];

const DEFAULT_FILE_UPLOAD_KIND: FileUploadKind = "file-service";
const DEFAULT_FILE_UPLOAD_QUERY_FIELDS: FileUploadQueryField[] = ["item_id"];

/** One external file service an upload can be pulled from. */
export type FileUploadSource = {
  id: string;
  name: string;
  baseApi: string;
  kind: FileUploadKind;
  queryFields: FileUploadQueryField[];
  /** Overrides the global header pair for this source when set. */
  username: string | null;
  authorization: string | null;
};

const fileUploadQueryFieldSchema = z.enum(FILE_UPLOAD_QUERY_FIELDS);

const fileUploadSourcesSchema = z
  .array(
    z.object({
      id: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, "must be URL-safe"),
      name: z.string().trim().min(1),
      base_api: z.url(),
      kind: z.enum(FILE_UPLOAD_KINDS).optional(),
      query_fields: z.array(fileUploadQueryFieldSchema).min(1).optional(),
      username: z.string().trim().min(1).optional(),
      authorization: z.string().trim().min(1).optional(),
    }),
  )
  .superRefine((sources, context) => {
    const seen = new Set<string>();
    for (const [index, source] of sources.entries()) {
      if (seen.has(source.id)) {
        context.addIssue({
          code: "custom",
          message: `duplicate id "${source.id}"`,
          path: [index, "id"],
        });
      }
      seen.add(source.id);
      const fields = source.query_fields;
      if (!fields) {
        continue;
      }
      const unique = new Set(fields);
      if (unique.size !== fields.length) {
        context.addIssue({
          code: "custom",
          message: "duplicate query field",
          path: [index, "query_fields"],
        });
      }
    }
  });

function parseFileUploadSources(raw: string | undefined): FileUploadSource[] {
  const text = optional(raw);
  if (!text) {
    return [];
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("Invalid FILE_UPLOAD_SOURCES: not valid JSON");
  }
  const parsed = fileUploadSourcesSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.join(".") ?? "";
    throw new Error(
      `Invalid FILE_UPLOAD_SOURCES${where ? ` at ${where}` : ""}: ${issue?.message ?? "invalid"}`,
    );
  }
  return parsed.data.map((source) => ({
    id: source.id,
    name: source.name,
    baseApi: source.base_api,
    kind: source.kind ?? DEFAULT_FILE_UPLOAD_KIND,
    queryFields: source.query_fields ?? [...DEFAULT_FILE_UPLOAD_QUERY_FIELDS],
    username: source.username ?? null,
    authorization: source.authorization ?? null,
  }));
}

export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug";

const LOG_LEVELS = new Set<LogLevel>([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
]);

export type AppConfig = {
  nodeEnv: string;
  appUrl: string;
  manageDatabaseUrl: string;
  workDatabaseUrl: string;
  /** null = Redis unavailable / unused; callers treat as degraded where allowed */
  redisUrl: string | null;
  /**
   * Object storage for originals (target architecture).
   * null in v1 when S3_* unset — ingestion uses temp disk instead.
   */
  s3: S3Config | null;
  /** Martin tile URL; null when unset (tiles not required for ingestion v1) */
  martinUrl: string | null;
  /** Local temp dir for upload originals until S3 is wired */
  uploadTempDir: string;
  /** Max upload size in bytes */
  uploadMaxBytes: number;
  /** HS256 secret for access JWTs (identity module) */
  authJwtSecret: string;
  /** Access token (and its cookie) lifetime in minutes. Default 15. */
  authAccessTtlMinutes: number;
  /** Refresh session lifetime in days */
  authRefreshTtlDays: number;
  /**
   * How many reverse-proxy hops append to X-Forwarded-For.
   * Used to pick the client IP from the right (spoof-resistant).
   * 0 = ignore XFF / X-Real-IP (no trusted proxy).
   */
  trustedProxyHops: number;
  /** Optional bootstrap Super Admin (seed script only) */
  seedAdminEmail: string | null;
  seedAdminPassword: string | null;
  /** Optional until Oracle is wired for local/CI */
  oracleDatabaseUrl: string | null;
  /** Schema Sync microservice — optional until publishing schema path lands */
  schemaSyncUrl: string | null;
  /** External file services, from the FILE_UPLOAD_SOURCES JSON array. */
  fileUploadSources: FileUploadSource[];
  /** Default `username` header for sources that do not set their own. */
  fileUploadUsername: string | null;
  /** Default `Authorization` header; never logged or returned. */
  fileUploadAuthorization: string | null;
  logLevel: LogLevel;
};

function loadOptionalS3(): S3Config | null {
  const endpoint = optional(process.env.S3_ENDPOINT);
  const accessKeyId = optional(process.env.S3_ACCESS_KEY_ID);
  const secretAccessKey = optional(process.env.S3_SECRET_ACCESS_KEY);
  const bucket = optional(process.env.S3_BUCKET);
  if (!endpoint && !accessKeyId && !secretAccessKey && !bucket) {
    return null;
  }
  return {
    endpoint: required("S3_ENDPOINT", endpoint ?? undefined),
    region: process.env.S3_REGION ?? "us-east-1",
    accessKeyId: required("S3_ACCESS_KEY_ID", accessKeyId ?? undefined),
    secretAccessKey: required(
      "S3_SECRET_ACCESS_KEY",
      secretAccessKey ?? undefined,
    ),
    bucket: required("S3_BUCKET", bucket ?? undefined),
    forcePathStyle: boolEnv(
      "S3_FORCE_PATH_STYLE",
      process.env.S3_FORCE_PATH_STYLE,
      true,
    ),
  };
}

/** Safe to call without full AppConfig (logger bootstrap). */
export function loadLogLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL?.trim().toLowerCase();
  if (!raw) {
    return "info";
  }
  if (!LOG_LEVELS.has(raw as LogLevel)) {
    throw new Error(`Invalid LOG_LEVEL=${raw}`);
  }
  return raw as LogLevel;
}

/** PG DSN only — used by pools /ready so missing S3/Martin/JWT does not block readiness. */
export function loadManageDatabaseUrl(): string {
  return required("MANAGE_DATABASE_URL", process.env.MANAGE_DATABASE_URL);
}

/** PG DSN only — used by pools /ready so missing S3/Martin/JWT does not block readiness. */
export function loadWorkDatabaseUrl(): string {
  return required("WORK_DATABASE_URL", process.env.WORK_DATABASE_URL);
}

/** Martin base URL only — the map needs it without S3/JWT being configured. */
export function loadMartinUrl(): string {
  return required("MARTIN_URL", process.env.MARTIN_URL);
}

/** WMTS address of the map's background; null = no background is drawn. */
export function loadBasemapUrl(): string | null {
  return optional(process.env.BASEMAP_WMTS_URL);
}

/** Redis URL only — null when unset (degraded cache/rate-limit). Does not require full AppConfig. */
export function loadRedisUrl(): string | null {
  return optional(process.env.REDIS_URL);
}

export type OracleConfig = {
  /** Easy Connect string: `host:port/service_name`. No user or password. */
  connectString: string;
  /** Oracle Client directory; null = the driver connects without one. */
  clientLibDir: string | null;
};

/** The external target database; null when this environment has none. */
export function loadOracleConfig(): OracleConfig | null {
  const connectString = optional(process.env.ORACLE_DATABASE_URL);
  if (!connectString) {
    return null;
  }
  if (connectString.includes("@") || connectString.includes("://")) {
    throw new Error(
      "Invalid ORACLE_DATABASE_URL: expected host:port/service_name, without a scheme or credentials",
    );
  }
  return {
    connectString,
    clientLibDir: optional(process.env.ORACLE_CLIENT_LIB_DIR),
  };
}

export type PublishWorkerConfig = {
  /** Rows written to the target in one transaction. */
  batchSize: number;
  /** Seconds between looks for new Commits when there is nothing to do. */
  pollSeconds: number;
  /** Attempts before a Commit that keeps losing its connection fails. */
  maxAttempts: number;
};

export function loadPublishWorkerConfig(): PublishWorkerConfig {
  return {
    batchSize: intEnv(
      "PUBLISH_BATCH_SIZE",
      process.env.PUBLISH_BATCH_SIZE,
      1000,
    ),
    pollSeconds: intEnv(
      "PUBLISH_POLL_SECONDS",
      process.env.PUBLISH_POLL_SECONDS,
      5,
    ),
    maxAttempts: intEnv(
      "PUBLISH_MAX_ATTEMPTS",
      process.env.PUBLISH_MAX_ATTEMPTS,
      5,
    ),
  };
}

/**
 * Load full server config from env. Fail fast on required values.
 * Modules must not read `process.env` — only this module.
 */
export function loadConfig(): AppConfig {
  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    appUrl: process.env.APP_URL ?? "http://localhost:3000",
    manageDatabaseUrl: loadManageDatabaseUrl(),
    workDatabaseUrl: loadWorkDatabaseUrl(),
    redisUrl: optional(process.env.REDIS_URL),
    s3: loadOptionalS3(),
    martinUrl: optional(process.env.MARTIN_URL),
    uploadTempDir:
      optional(process.env.UPLOAD_TEMP_DIR) ?? join(tmpdir(), "mario-uploads"),
    uploadMaxBytes: intEnv(
      "UPLOAD_MAX_BYTES",
      process.env.UPLOAD_MAX_BYTES,
      512 * 1024 * 1024,
    ),
    authJwtSecret: required("AUTH_JWT_SECRET", process.env.AUTH_JWT_SECRET),
    authAccessTtlMinutes: intEnv(
      "AUTH_ACCESS_TTL_MINUTES",
      process.env.AUTH_ACCESS_TTL_MINUTES,
      15,
    ),
    authRefreshTtlDays: intEnv(
      "AUTH_REFRESH_TTL_DAYS",
      process.env.AUTH_REFRESH_TTL_DAYS,
      30,
    ),
    trustedProxyHops: nonNegIntEnv(
      "TRUSTED_PROXY_HOPS",
      process.env.TRUSTED_PROXY_HOPS,
      1,
    ),
    seedAdminEmail: optional(process.env.SEED_ADMIN_EMAIL),
    seedAdminPassword: optional(process.env.SEED_ADMIN_PASSWORD),
    oracleDatabaseUrl: optional(process.env.ORACLE_DATABASE_URL),
    schemaSyncUrl: optional(process.env.SCHEMA_SYNC_URL),
    fileUploadSources: parseFileUploadSources(process.env.FILE_UPLOAD_SOURCES),
    fileUploadUsername: optional(process.env.FILE_UPLOAD_USERNAME),
    fileUploadAuthorization: optional(process.env.FILE_UPLOAD_AUTHORIZATION),
    logLevel: loadLogLevel(),
  };
}

export function loadRequiredSecret(name: string): string {
  return required(name, process.env[name]);
}
