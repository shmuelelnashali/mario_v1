import { defineConfig } from "steiger";
import fsd from "@feature-sliced/steiger-plugin";

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Next owns app/; Mario uses _app / _pages by design.
    // insignificant-slice is noisy during early scaffold with few screens.
    rules: {
      "fsd/typo-in-layer-name": "off",
      "fsd/insignificant-slice": "off",
    },
  },
  {
    files: ["./src/frontend/_app/**", "./src/frontend/shared/**"],
    rules: {
      "fsd/segments-by-purpose": "off",
      "fsd/public-api": "off",
    },
  },
  {
    // OpenAPI generated client is imported from entities/*/api and features/*/api by design.
    files: ["./src/frontend/entities/**", "./src/frontend/features/**"],
    rules: {
      "fsd/no-public-api-sidestep": "off",
    },
  },
]);
