/**
 * Stands in for the OpenLayers worker that draws text labels on WebGL layers
 * (see `resolveAlias` in next.config.ts). No map style here has text, and the
 * worker carries a second copy of the renderer. OpenLayers calls this only
 * when a style has a `text-*` property: remove the alias to use one.
 */
export function create(): never {
  throw new Error(
    "Map text styles need the OpenLayers text worker: remove its alias from next.config.ts",
  );
}
