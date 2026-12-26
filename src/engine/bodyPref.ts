import { isBodyId } from "../../shared/catalogs";
import type { BodyId } from "../../shared/types";
import { DEFAULT_BODY_ID } from "../bodies";

const BODY_KEY = "astroguesser.v1.bodyId";

export function loadBodyId(): BodyId {
  try {
    const raw = localStorage.getItem(BODY_KEY);
    return isBodyId(raw) ? raw : DEFAULT_BODY_ID;
  } catch {
    return DEFAULT_BODY_ID;
  }
}

export function saveBodyId(bodyId: BodyId): void {
  try {
    localStorage.setItem(BODY_KEY, bodyId);
  } catch {
    // Preference is optional; the in-memory selection still applies.
  }
}
