import {
  MapPinIcon,
  PentagonIcon,
  ShapesIcon,
  SplineIcon,
  TableIcon,
  type LucideIcon,
} from "lucide-react";

import type { ViewLayer } from "../model/view-details";
import { copy } from "@/shared/copy";

const detailsCopy = copy.catalogs.views.details;
const GEOMETRY_LABELS: Record<string, string> =
  copy.standard.editor.geometryTypes;

const GEOMETRY_ICONS: Record<string, LucideIcon> = {
  point: MapPinIcon,
  multipoint: MapPinIcon,
  line: SplineIcon,
  multiline: SplineIcon,
  polygon: PentagonIcon,
  multipolygon: PentagonIcon,
};

type ViewLayersProps = {
  layers: readonly ViewLayer[];
};

export function ViewLayers({ layers }: ViewLayersProps) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{detailsCopy.layers}</h3>
      {layers.length === 0 ? (
        <p className="text-muted-foreground text-sm">{detailsCopy.noLayers}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {layers.map((layer) => (
            <LayerItem key={layer.id} layer={layer} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LayerItem({ layer }: { layer: ViewLayer }) {
  const type = layer.geometryType;
  const Icon = type ? (GEOMETRY_ICONS[type] ?? ShapesIcon) : TableIcon;
  const typeLabel = type
    ? (GEOMETRY_LABELS[type] ?? copy.standard.editor.geometryTypes.any)
    : detailsCopy.noGeometry;
  return (
    <li className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
      <Icon aria-hidden className="text-muted-foreground size-4" />
      <bdi className="font-medium">{layer.name}</bdi>
      <span className="text-muted-foreground">{typeLabel}</span>
    </li>
  );
}
