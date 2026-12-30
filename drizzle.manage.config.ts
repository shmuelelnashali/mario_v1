import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/backend/core/db/schema/manage/index.ts",
  out: "./src/backend/migrations/manage",
  dbCredentials: {
    url: process.env.MANAGE_DATABASE_URL ?? "",
  },
  migrations: {
    table: "__drizzle_migrations",
    schema: "drizzle",
  },
  strict: true,
  verbose: true,
});
