import type { BodyId, CropSpec, Difficulty, Landmark } from "../../shared/types";

export type {
  BodyId,
  CropSpec,
  Difficulty,
  Landmark,
  LandmarkKind,
  LandmarkSide,
  LonLat,
} from "../../shared/types";

export type TileLayerSpec = {
  id: string;
  title: string;
  attribution: string;
  /** WMTS REST template with {z}/{y}/{x} in TileMatrix / TileRow / TileCol order. */
  urlTemplate: string;
  capabilitiesUrl: string;
  tileSize: number;
  minZoom: number;
  maxZoom: number;
  format: "jpg" | "png";
  projection: "equirectangular";
  /** Geographic bounds covered by the tile matrix, degrees. */
  west: number;
  south: number;
  east: number;
  north: number;
};

export type BodyConfig = {
  id: BodyId;
  name: string;
  meanRadiusKm: number;
  tileLayer: TileLayerSpec;
  landmarks: Landmark[];
  cropByDifficulty: Record<Difficulty, CropSpec>;
  fullScoreKm: number;
  scoreDecayKm: number;
  maxRoundScore: number;
  roundsPerGame: number;
};
