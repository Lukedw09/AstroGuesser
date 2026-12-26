import { MARS_CATALOG } from "../../shared/mars";
import { MARS_LANDMARKS } from "../../shared/mars-landmarks";
import type { BodyConfig } from "./types";

export const MARS: BodyConfig = {
  id: "mars",
  name: "Mars",
  meanRadiusKm: MARS_CATALOG.meanRadiusKm,
  tileLayer: {
    id: "Mars_Viking_MDIM21_ClrMosaic_global_232m",
    title: "Viking MDIM 2.1 Colorized Global Mosaic",
    attribution: "NASA Mars Trek · Viking MDIM 2.1 · NASA/USGS",
    urlTemplate:
      "https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg",
    capabilitiesUrl:
      "https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/WMTSCapabilities.xml",
    tileSize: 256,
    minZoom: 0,
    maxZoom: 7,
    format: "jpg",
    projection: "equirectangular",
    west: -180,
    south: -90,
    east: 180,
    north: 90,
  },
  landmarks: MARS_LANDMARKS,
  cropByDifficulty: MARS_CATALOG.cropByDifficulty,
  fullScoreKm: MARS_CATALOG.fullScoreKm,
  scoreDecayKm: MARS_CATALOG.scoreDecayKm,
  maxRoundScore: MARS_CATALOG.maxRoundScore,
  roundsPerGame: MARS_CATALOG.roundsPerGame,
};

export { MARS_LANDMARKS };
