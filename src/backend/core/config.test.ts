import { afterEach, describe, expect, it } from "vitest";

import {
  loadConfig,
  loadLogLevel,
  loadManageDatabaseUrl,
  loadBasemapUrl,
  loadMartinUrl,
  loadOracleConfig,
  loadPublishWorkerConfig,
  loadRedisUrl,
  loadRequiredSecret,
  loadWorkDatabaseUrl,
} from "./config";

const requiredKeys = [
  "MANAGE_DATABASE_URL",
  "WORK_DATABASE_URL",
  "AUTH_JWT_SECRET",
] as const;

function setLocalInfraEnv(): void {
  process.env.APP_URL = "http://localhost:3000";
  process.env.MANAGE_DATABASE_URL =
    "postgres://mario:mario@localhost:5432/mario_manage";
  process.env.WORK_DATABASE_URL =
    "postgres://mario:mario@localhost:5434/mario_work";
  process.env.REDIS_URL = "redis://localhost:6379/0";
  process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
  delete process.env.S3_ENDPOINT;
  delete process.env.S3_ACCESS_KEY_ID;
  delete process.env.S3_SECRET_ACCESS_KEY;
  delete process.env.S3_BUCKET;
  delete process.env.MARTIN_URL;
  delete process.env.UPLOAD_TEMP_DIR;
  delete process.env.UPLOAD_MAX_BYTES;
  delete process.env.ORACLE_DATABASE_URL;
  delete process.env.SCHEMA_SYNC_URL;
  delete process.env.FILE_UPLOAD_SOURCES;
  delete process.env.FILE_UPLOAD_USERNAME;
  delete process.env.FILE_UPLOAD_AUTHORIZATION;
  delete process.env.AUTH_ACCESS_TTL_MINUTES;
  delete process.env.AUTH_REFRESH_TTL_DAYS;
  delete process.env.TRUSTED_PROXY_HOPS;
  delete process.env.SEED_ADMIN_EMAIL;
  delete process.env.SEED_ADMIN_PASSWORD;
}

describe("loadConfig", () => {
  afterEach(() => {
    for (const key of requiredKeys) {
      delete process.env[key];
    }
    delete process.env.REDIS_URL;
    delete process.env.S3_ENDPOINT;
    delete process.env.S3_ACCESS_KEY_ID;
    delete process.env.S3_SECRET_ACCESS_KEY;
    delete process.env.S3_BUCKET;
    delete process.env.S3_FORCE_PATH_STYLE;
    delete process.env.MARTIN_URL;
    delete process.env.UPLOAD_TEMP_DIR;
    delete process.env.UPLOAD_MAX_BYTES;
    delete process.env.ORACLE_DATABASE_URL;
    delete process.env.SCHEMA_SYNC_URL;
    delete process.env.FILE_UPLOAD_SOURCES;
    delete process.env.LOG_LEVEL;
  });

  it("loads local infra DSNs without requiring S3 or Martin", () => {
    setLocalInfraEnv();
    const config = loadConfig();

    expect(config.appUrl).toBe("http://localhost:3000");
    expect(config.manageDatabaseUrl).toContain("mario_manage");
    expect(config.workDatabaseUrl).toContain("5434");
    expect(config.redisUrl).toBe("redis://localhost:6379/0");
    expect(config.s3).toBeNull();
    expect(config.martinUrl).toBeNull();
    expect(config.uploadTempDir).toContain("mario-uploads");
    expect(config.uploadMaxBytes).toBe(512 * 1024 * 1024);
    expect(config.authJwtSecret).toBe("dev-only-change-me-jwt-secret-32b");
    expect(config.authAccessTtlMinutes).toBe(15);
    expect(config.authRefreshTtlDays).toBe(30);
    expect(config.trustedProxyHops).toBe(1);
    expect(config.seedAdminEmail).toBeNull();
    expect(config.seedAdminPassword).toBeNull();
    expect(config.oracleDatabaseUrl).toBeNull();
    expect(config.schemaSyncUrl).toBeNull();
    expect(config.fileUploadSources).toEqual([]);
    expect(config.fileUploadUsername).toBeNull();
    expect(config.fileUploadAuthorization).toBeNull();
    expect(config.logLevel).toBe("info");
  });

  it("loads FILE_UPLOAD_SOURCES with optional per-source credentials", () => {
    setLocalInfraEnv();
    process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
      { id: "a", name: " Source A ", base_api: "https://a.example.com" },
      {
        id: "b",
        name: "Source B",
        base_api: "https://b.example.com",
        username: "b-user",
        authorization: "b-secret",
      },
    ]);

    expect(loadConfig().fileUploadSources).toEqual([
      {
        id: "a",
        name: "Source A",
        baseApi: "https://a.example.com",
        kind: "file-service",
        queryFields: ["item_id"],
        username: null,
        authorization: null,
      },
      {
        id: "b",
        name: "Source B",
        baseApi: "https://b.example.com",
        kind: "file-service",
        queryFields: ["item_id"],
        username: "b-user",
        authorization: "b-secret",
      },
    ]);
  });

  it("loads kind and query_fields when a source sets them", () => {
    setLocalInfraEnv();
    process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
      {
        id: "north",
        name: "North",
        base_api: "https://north.example.com",
        kind: "file-service",
        query_fields: ["file_id", "file_name"],
      },
    ]);

    expect(loadConfig().fileUploadSources).toEqual([
      {
        id: "north",
        name: "North",
        baseApi: "https://north.example.com",
        kind: "file-service",
        queryFields: ["file_id", "file_name"],
        username: null,
        authorization: null,
      },
    ]);
  });

  it.each([
    { title: "is not JSON", value: "not json", message: /not valid JSON/ },
    {
      title: "is not an array",
      value: '{"id":"a"}',
      message: /FILE_UPLOAD_SOURCES/,
    },
    {
      title: "has a duplicate id",
      value: JSON.stringify([
        { id: "a", name: "A", base_api: "https://a.example.com" },
        { id: "a", name: "A2", base_api: "https://a2.example.com" },
      ]),
      message: /duplicate id "a"/,
    },
    {
      title: "has an id that is not URL-safe",
      value: JSON.stringify([
        { id: "a/b", name: "A", base_api: "https://a.example.com" },
      ]),
      message: /at 0\.id/,
    },
    {
      title: "has an invalid base_api",
      value: JSON.stringify([{ id: "a", name: "A", base_api: "nope" }]),
      message: /at 0\.base_api/,
    },
    {
      title: "has an unknown kind",
      value: JSON.stringify([
        {
          id: "a",
          name: "A",
          base_api: "https://a.example.com",
          kind: "other-api",
        },
      ]),
      message: /at 0\.kind/,
    },
    {
      title: "has an unknown query field",
      value: JSON.stringify([
        {
          id: "a",
          name: "A",
          base_api: "https://a.example.com",
          query_fields: ["mission_id"],
        },
      ]),
      message: /at 0\.query_fields/,
    },
    {
      title: "has an empty query_fields list",
      value: JSON.stringify([
        {
          id: "a",
          name: "A",
          base_api: "https://a.example.com",
          query_fields: [],
        },
      ]),
      message: /at 0\.query_fields/,
    },
    {
      title: "has a duplicate query field",
      value: JSON.stringify([
        {
          id: "a",
          name: "A",
          base_api: "https://a.example.com",
          query_fields: ["item_id", "item_id"],
        },
      ]),
      message: /duplicate query field/,
    },
  ])("rejects FILE_UPLOAD_SOURCES that $title", ({ value, message }) => {
    setLocalInfraEnv();
    process.env.FILE_UPLOAD_SOURCES = value;

    expect(() => loadConfig()).toThrow(message);
  });

  it("loads the file-service header pair when set", () => {
    setLocalInfraEnv();
    process.env.FILE_UPLOAD_USERNAME = " reader ";
    process.env.FILE_UPLOAD_AUTHORIZATION = "secret";

    const config = loadConfig();
    expect(config.fileUploadUsername).toBe("reader");
    expect(config.fileUploadAuthorization).toBe("secret");
  });

  it("reads the access token lifetime from AUTH_ACCESS_TTL_MINUTES", () => {
    setLocalInfraEnv();
    process.env.AUTH_ACCESS_TTL_MINUTES = "43200";

    expect(loadConfig().authAccessTtlMinutes).toBe(43_200);
  });

  it("loads optional S3 when all S3_* are set", () => {
    setLocalInfraEnv();
    process.env.S3_ENDPOINT = "http://localhost:8333";
    process.env.S3_ACCESS_KEY_ID = "any";
    process.env.S3_SECRET_ACCESS_KEY = "any";
    process.env.S3_BUCKET = "mario";
    process.env.S3_FORCE_PATH_STYLE = "true";
    process.env.MARTIN_URL = "http://localhost:3001";

    const config = loadConfig();
    expect(config.s3).toEqual({
      endpoint: "http://localhost:8333",
      region: "us-east-1",
      accessKeyId: "any",
      secretAccessKey: "any",
      bucket: "mario",
      forcePathStyle: true,
    });
    expect(config.martinUrl).toBe("http://localhost:3001");
    expect(config.authJwtSecret).toBe("dev-only-change-me-jwt-secret-32b");
    expect(config.authRefreshTtlDays).toBe(30);
    expect(config.trustedProxyHops).toBe(1);
    expect(config.seedAdminEmail).toBeNull();
    expect(config.seedAdminPassword).toBeNull();
    expect(config.oracleDatabaseUrl).toBeNull();
    expect(config.schemaSyncUrl).toBeNull();
    expect(config.logLevel).toBe("info");
  });

  it("loadLogLevel reads LOG_LEVEL and rejects invalid values", () => {
    delete process.env.LOG_LEVEL;
    expect(loadLogLevel()).toBe("info");
    process.env.LOG_LEVEL = "debug";
    expect(loadLogLevel()).toBe("debug");
    process.env.LOG_LEVEL = "nope";
    expect(() => loadLogLevel()).toThrow(/Invalid LOG_LEVEL/);
  });

  it("fails fast when a required DSN is missing", () => {
    setLocalInfraEnv();
    delete process.env.MANAGE_DATABASE_URL;
    expect(() => loadConfig()).toThrow(
      /Missing required env: MANAGE_DATABASE_URL/,
    );
  });

  it("treats empty REDIS_URL as degraded/null", () => {
    setLocalInfraEnv();
    process.env.REDIS_URL = "  ";
    expect(loadConfig().redisUrl).toBeNull();
    expect(loadRedisUrl()).toBeNull();
  });

  it("loadRedisUrl works without full AppConfig", () => {
    process.env.REDIS_URL = "redis://localhost:6379/0";
    expect(loadRedisUrl()).toBe("redis://localhost:6379/0");
  });

  it("loadRequiredSecret fails when unset", () => {
    delete process.env.SOME_SECRET;
    expect(() => loadRequiredSecret("SOME_SECRET")).toThrow(
      /Missing required env: SOME_SECRET/,
    );
  });

  it("DSN helpers work without S3/Martin/JWT env", () => {
    process.env.MANAGE_DATABASE_URL =
      "postgres://mario:mario@localhost:5432/mario_manage";
    process.env.WORK_DATABASE_URL =
      "postgres://mario:mario@localhost:5434/mario_work";
    for (const key of [
      "S3_ENDPOINT",
      "S3_ACCESS_KEY_ID",
      "S3_SECRET_ACCESS_KEY",
      "S3_BUCKET",
      "MARTIN_URL",
      "AUTH_JWT_SECRET",
    ] as const) {
      delete process.env[key];
    }

    expect(loadManageDatabaseUrl()).toContain("mario_manage");
    expect(loadWorkDatabaseUrl()).toContain("5434");
    expect(() => loadConfig()).toThrow(/Missing required env/);
  });

  it("loadMartinUrl works without S3/JWT env", () => {
    process.env.MARTIN_URL = "http://localhost:3001";

    expect(loadMartinUrl()).toBe("http://localhost:3001");
  });

  it("loadMartinUrl fails when MARTIN_URL is unset", () => {
    delete process.env.MARTIN_URL;

    expect(() => loadMartinUrl()).toThrow(/Missing required env: MARTIN_URL/);
  });

  it("loadBasemapUrl is null unless BASEMAP_WMTS_URL is set", () => {
    delete process.env.BASEMAP_WMTS_URL;
    expect(loadBasemapUrl()).toBeNull();

    process.env.BASEMAP_WMTS_URL = "http://maps.test/wmts";
    expect(loadBasemapUrl()).toBe("http://maps.test/wmts");
    delete process.env.BASEMAP_WMTS_URL;
  });
});

describe("publishing config", () => {
  const names = [
    "ORACLE_DATABASE_URL",
    "ORACLE_CLIENT_LIB_DIR",
    "PUBLISH_BATCH_SIZE",
  ];
  afterEach(() => {
    for (const name of names) Reflect.deleteProperty(process.env, name);
  });

  it("has no target database by default", () => {
    expect(loadOracleConfig()).toBeNull();
    expect(loadPublishWorkerConfig()).toEqual({
      batchSize: 1000,
      pollSeconds: 5,
      maxAttempts: 5,
    });
  });

  it("reads the target's address and refuses credentials in it", () => {
    process.env.ORACLE_DATABASE_URL = "db:1521/gis";
    expect(loadOracleConfig()).toEqual({
      connectString: "db:1521/gis",
      clientLibDir: null,
    });
    process.env.ORACLE_DATABASE_URL = "user:pw@db:1521/gis";
    expect(() => loadOracleConfig()).toThrow("Invalid ORACLE_DATABASE_URL");
  });

  it("refuses a batch of no rows", () => {
    process.env.PUBLISH_BATCH_SIZE = "0";
    expect(() => loadPublishWorkerConfig()).toThrow("PUBLISH_BATCH_SIZE");
  });
});
