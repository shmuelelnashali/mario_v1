import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  // unzipper 0.12 requires the optional @aws-sdk/client-s3 for Open.s3; keep it out
  // of the bundle so that lazy require is never resolved at build time.
  serverExternalPackages: ["unzipper"],
  turbopack: {
    resolveAlias: {
      // The specifier OpenLayers itself imports. Its text worker is 38 KB
      // gzipped, and no map style here draws text.
      "../../worker/textOverlay.js":
        "./src/frontend/shared/map/no-text-worker.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
