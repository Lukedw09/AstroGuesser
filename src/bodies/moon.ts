import { MOON_LANDMARKS } from "../data/moon-landmarks";
import type { BodyConfig } from "./types";

export const MOON: BodyConfig = {
  id: "moon",
  name: "Moon",
  meanRadiusKm: 1737.4,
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
  cropByDifficulty: {
    easy: {
      lonHalfSpan: 18,
      latHalfSpan: 12,
      startZoom: 5,
      maxZoom: 8,
      centerJitter: 0.12,
    },
    medium: {
      lonHalfSpan: 15,
      latHalfSpan: 10,
      startZoom: 5,
      maxZoom: 8,
      centerJitter: 0.22,
    },
    hard: {
      lonHalfSpan: 12,
      latHalfSpan: 8,
      startZoom: 6,
      maxZoom: 8,
      centerJitter: 0.35,
    },
  },
  fullScoreKm: 25,
  scoreDecayKm: 450,
  maxRoundScore: 5000,
  roundsPerGame: 5,
};
