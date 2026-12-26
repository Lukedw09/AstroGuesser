import { MARS } from "./mars";
import { MOON } from "./moon";
import type { BodyConfig, BodyId } from "./types";

const BODIES: Record<BodyId, BodyConfig> = {
  moon: MOON,
  mars: MARS,
};

export function getBody(id: BodyId): BodyConfig {
  return BODIES[id];
}

export const DEFAULT_BODY_ID: BodyId = "moon";
export const PLAYABLE_BODIES: BodyId[] = ["moon", "mars"];

export { MOON, MARS };
export type { BodyConfig, BodyId, Landmark, Difficulty, LonLat } from "./types";
