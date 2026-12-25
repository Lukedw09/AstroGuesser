import type { TileLayerSpec } from "../bodies/types";

export type WorldSize = { width: number; height: number };

/** Trek default028mm: zoom 0 is 2×1 tiles covering 360° × 180°. */
export function worldSize(layer: TileLayerSpec, zoom: number): WorldSize {
  const tilesX = 2 ** (zoom + 1);
  const tilesY = 2 ** zoom;
  return {
    width: tilesX * layer.tileSize,
    height: tilesY * layer.tileSize,
  };
}

export function lonLatToWorld(
  lon: number,
  lat: number,
  layer: TileLayerSpec,
  zoom: number,
): { x: number; y: number } {
  const { width, height } = worldSize(layer, zoom);
  const x = ((lon - layer.west) / (layer.east - layer.west)) * width;
  const y = ((layer.north - lat) / (layer.north - layer.south)) * height;
  return { x, y };
}

export function worldToLonLat(
  x: number,
  y: number,
  layer: TileLayerSpec,
  zoom: number,
): { lon: number; lat: number } {
  const { width, height } = worldSize(layer, zoom);
  const lon = layer.west + (x / width) * (layer.east - layer.west);
  const lat = layer.north - (y / height) * (layer.north - layer.south);
  return { lon, lat };
}

export function tileUrl(
  layer: TileLayerSpec,
  z: number,
  row: number,
  col: number,
): string {
  return layer.urlTemplate
    .replace("{z}", String(z))
    .replace("{y}", String(row))
    .replace("{x}", String(col));
}

export function tileIndexForLonLat(
  lon: number,
  lat: number,
  layer: TileLayerSpec,
  zoom: number,
): { col: number; row: number; cols: number; rows: number } {
  const cols = 2 ** (zoom + 1);
  const rows = 2 ** zoom;
  const col = Math.min(
    cols - 1,
    Math.max(0, Math.floor(((lon - layer.west) / (layer.east - layer.west)) * cols)),
  );
  const row = Math.min(
    rows - 1,
    Math.max(0, Math.floor(((layer.north - lat) / (layer.north - layer.south)) * rows)),
  );
  return { col, row, cols, rows };
}
