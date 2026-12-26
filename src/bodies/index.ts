import { MOON } from "./moon";
import type { BodyConfig, BodyId } from "./types";

const BODIES: Record<BodyId, BodyConfig | undefined> = {
  moon: MOON,
  mars: undefined,
};

export function getBody(id: BodyId): BodyConfig {
  const body = BODIES[id];
  if (!body) {
    throw new Error(`Body "${id}" is not available in this build.`);
  }
  return body;
}

export const DEFAULT_BODY_ID: BodyId = "moon";

export { MOON };
export type { BodyConfig, BodyId, Landmark, Difficulty, LonLat } from "./types";
