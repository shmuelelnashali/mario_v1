import "server-only";

import { Agent } from "undici";
import { z } from "zod";

import { DomainError, NotFoundError } from "@/core/errors";
import { logger } from "@/core/observability/logger";

import { buildFileServicePayload } from "./payload";
import type {
  FileServiceClient,
  FileServiceConnection,
  FileServiceFileInfo,
  FileSourceQuery,
} from "./types";

const DEFAULT_TIMEOUT_MS = 60_000;
const NOT_FOUND = "File or layer not found in the file service";

type Retry = { attempts: number; delayMs: number };

/** Metadata is retried 3 times, 3 seconds apart. */
const METADATA_RETRY: Retry = { attempts: 3, delayMs: 3_000 };
/** A failed page is retried 3 times, 10 seconds apart. */
const FEATURES_RETRY: Retry = { attempts: 3, delayMs: 10_000 };

/**
 * File services may sit behind certificates Mario cannot verify, so their
 * calls skip TLS verification. The agent is only ever used for these calls.
 */
const insecureTlsAgent = new Agent({ connect: { rejectUnauthorized: false } });

const optionalText = z.string().min(1).nullable().catch(null);
const optionalCount = z.number().int().nonnegative().nullable().catch(null);

const fieldSchema = z.object({
  alias: optionalText.default(null),
  key: z.string(),
});

const spatialReferenceSchema = z.object({
  epsg: z.union([z.number(), z.string()]).nullable().catch(null),
  wkt: optionalText.default(null),
  isGuessed: z.boolean().nullable().catch(null),
  name: optionalText.default(null),
});

const layerSchema = z.object({
  name: z.string(),
  fields: z.array(fieldSchema).catch([]),
  spatialReference: spatialReferenceSchema.nullable().catch(null),
  geometryType: optionalText.default(null),
});

const fileSchema = z
  .object({
    file_id: z.string(),
    item_id: z.string(),
    file_name: optionalText.default(null),
    file_path: optionalText.default(null),
    file_md5: optionalText.default(null),
    extension: optionalText.default(null),
    record_collection_time: optionalText.default(null),
    create_date: optionalText.default(null),
    last_modified_date: optionalText.default(null),
    file_feturecount: optionalCount.default(null),
    file_featurecount: optionalCount.default(null),
    layer: z.array(layerSchema).catch([]),
  })
  .transform(
    ({
      file_feturecount,
      file_featurecount,
      ...file
    }): FileServiceFileInfo => ({
      ...file,
      file_features_count: file_feturecount ?? file_featurecount,
    }),
  );

const filesResponseSchema = z.object({ results: z.array(fileSchema) });

const countResponseSchema = z.object({
  count: z.number().int().nonnegative(),
});

const featuresResponseSchema = z.object({
  results: z.array(z.record(z.string(), z.unknown())),
  hasMoreResults: z.boolean().catch(false),
  nextPage: z.number().int().nullable().catch(null),
});

function fileServiceUnavailable(detail: string): DomainError {
  return new DomainError("file_service_unavailable", detail, {
    status: 503,
    title: "File Service Unavailable",
  });
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

type Outcome<T> =
  { ok: true; value: T } | { ok: false; retry: boolean; error: Error };

type FileServiceCall<T> = {
  path: string;
  body: unknown;
  schema: z.ZodType<T>;
  retry?: Retry;
};

async function attempt<T>(
  connection: FileServiceConnection,
  { path, body, schema }: FileServiceCall<T>,
): Promise<Outcome<T>> {
  let response: Response;
  try {
    response = await fetch(joinUrl(connection.baseUrl, path), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        username: connection.username,
        Authorization: connection.authorization,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(connection.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      dispatcher: insecureTlsAgent,
    } as RequestInit);
  } catch (error) {
    logger.warn({ err: error, path }, "file service request failed");
    return {
      ok: false,
      retry: true,
      error: fileServiceUnavailable("File service is unreachable"),
    };
  }
  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      retry: false,
      error: fileServiceUnavailable("File service rejected the credentials"),
    };
  }
  if (response.status === 404) {
    return { ok: false, retry: false, error: new NotFoundError(NOT_FOUND) };
  }
  if (!response.ok) {
    return {
      ok: false,
      retry: true,
      error: fileServiceUnavailable(
        `File service ${path} failed with HTTP ${response.status}`,
      ),
    };
  }
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    return {
      ok: false,
      retry: false,
      error: fileServiceUnavailable(`File service ${path} returned bad data`),
    };
  }
  return { ok: true, value: parsed.data };
}

async function call<T>(
  connection: FileServiceConnection,
  options: FileServiceCall<T>,
  sleep: (ms: number) => Promise<void>,
): Promise<T> {
  const attempts = options.retry?.attempts ?? 1;
  let failure: Error = fileServiceUnavailable("File service is unreachable");
  for (let index = 0; index < attempts; index += 1) {
    if (index > 0 && options.retry) {
      await sleep(options.retry.delayMs);
    }
    const outcome = await attempt(connection, options);
    if (outcome.ok) {
      return outcome.value;
    }
    if (!outcome.retry) {
      throw outcome.error;
    }
    failure = outcome.error;
  }
  throw failure;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function queryPayload(query: FileSourceQuery) {
  const payload = buildFileServicePayload(query, query.size);
  if (query.page !== undefined) {
    payload.page = query.page;
  }
  return payload;
}

export function createFileServiceClient(
  connection: FileServiceConnection,
  options: { sleep?: (ms: number) => Promise<void> } = {},
): FileServiceClient {
  const sleep = options.sleep ?? wait;
  return {
    async getFiles(query: FileSourceQuery) {
      const data = await call(
        connection,
        {
          path: "/getFiles",
          body: { ...queryPayload(query), fetchPaging: false },
          schema: filesResponseSchema,
          retry: METADATA_RETRY,
        },
        sleep,
      );
      return data.results;
    },
    countEntities(query: FileSourceQuery) {
      return call(
        connection,
        {
          path: "/countEntities",
          body: queryPayload(query),
          schema: countResponseSchema,
        },
        sleep,
      ).then((data) => data.count);
    },
    features(query: FileSourceQuery) {
      return call(
        connection,
        {
          path: "/features",
          body: queryPayload(query),
          schema: featuresResponseSchema,
          retry: FEATURES_RETRY,
        },
        sleep,
      );
    },
  };
}
