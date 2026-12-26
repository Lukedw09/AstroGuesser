import { MARS_CATALOG, type BodyCatalog } from "./mars";
import { MOON_CATALOG } from "./moon";
import type { BodyId } from "./types";

export type { BodyCatalog };

export function isBodyId(value: unknown): value is BodyId {
  return value === "moon" || value === "mars";
}

export function getCatalog(id: BodyId | string | null | undefined): BodyCatalog {
  return id === "mars" ? MARS_CATALOG : MOON_CATALOG;
}
