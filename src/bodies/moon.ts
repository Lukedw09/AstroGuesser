import { MOON_CATALOG } from "../../shared/moon";
import { MOON_LANDMARKS } from "../../shared/moon-landmarks";
import type { BodyConfig } from "./types";

export const MOON: BodyConfig = {
  id: "moon",
  name: "Moon",
  meanRadiusKm: MOON_CATALOG.meanRadiusKm,
  tileLayer: {
    id: "LRO_WAC_Mosaic_Global_303ppd_v02",
    title: "LRO WAC Global Mosaic",
    attribution: "NASA Moon Trek · LRO LROC WAC · NASA/GSFC/Arizona State University",
    urlTemplate:
      "https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/{z}/{y}/{x}.jpg",
    capabilitiesUrl:
      "https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/WMTSCapabilities.xml",
    tileSize: 256,
    minZoom: 0,
    maxZoom: 8,
    format: "jpg",
    projection: "equirectangular",
    west: -180,
    south: -90,
    east: 180,
    north: 90,
  },
  landmarks: MOON_LANDMARKS,
  cropByDifficulty: MOON_CATALOG.cropByDifficulty,
  fullScoreKm: MOON_CATALOG.fullScoreKm,
  scoreDecayKm: MOON_CATALOG.scoreDecayKm,
  maxRoundScore: MOON_CATALOG.maxRoundScore,
  roundsPerGame: MOON_CATALOG.roundsPerGame,
};

export { MOON_LANDMARKS };
