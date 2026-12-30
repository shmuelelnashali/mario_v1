import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "./src/backend/openapi/openapi.yaml",
  output: {
    path: "./src/frontend/shared/api/generated",
    format: "prettier",
  },
  plugins: [
    "@hey-api/typescript",
    {
      name: "@hey-api/sdk",
      asClass: false,
    },
    {
      name: "zod",
      compatibilityVersion: 4,
    },
  ],
});
