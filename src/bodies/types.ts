export type BodyId = "moon" | "mars";

export type LonLat = {
  lon: number;
  lat: number;
};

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

export type LandmarkKind =
  | "crater"
  | "mare"
  | "rille"
  | "mons"
  | "basin"
  | "landing"
  | "vallis"
  | "rupes"
  | "planitia";

export type LandmarkSide = "near" | "far" | "limb" | "pole";

export type Difficulty = "easy" | "medium" | "hard";

export type Landmark = {
  id: string;
  bodyId: BodyId;
  name: string;
  region: string;
  lat: number;
  lon: number;
  kind: LandmarkKind;
  side: LandmarkSide;
  minDifficulty: Difficulty;
  fact: string;
};

export type CropSpec = {
  /** Half-width of the playable crop window, degrees of longitude. */
  lonHalfSpan: number;
  latHalfSpan: number;
  startZoom: number;
  maxZoom: number;
  /** Max camera offset from the target as a fraction of the crop half-span. */
  centerJitter: number;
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
