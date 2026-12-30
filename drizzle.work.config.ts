import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/backend/core/db/schema/work/index.ts",
  out: "./src/backend/migrations/work",
  dbCredentials: {
    url: process.env.WORK_DATABASE_URL ?? "",
  },
  migrations: {
    table: "__drizzle_migrations",
    schema: "drizzle",
  },
  strict: true,
  verbose: true,
});
