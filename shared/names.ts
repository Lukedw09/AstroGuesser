import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN } from "./types";

const ALLOWED = /[^\p{L}\p{N} _.'-]/gu;

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const collapsed = raw
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(ALLOWED, "")
    .replace(/\s+/g, " ")
    .trim();
  return collapsed.slice(0, DISPLAY_NAME_MAX);
}

export function validateDisplayName(raw: unknown):
  | { ok: true; name: string }
  | { ok: false; error: string } {
  const name = sanitizeDisplayName(raw);
  if (name.length < DISPLAY_NAME_MIN) {
    return { ok: false, error: `Display name must be ${DISPLAY_NAME_MIN}–${DISPLAY_NAME_MAX} characters.` };
  }
  if (name.length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `Display name must be ${DISPLAY_NAME_MIN}–${DISPLAY_NAME_MAX} characters.` };
  }
  return { ok: true, name };
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function isRoomCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z0-9]{4,6}$/.test(value);
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(randomBytes: Uint8Array): string {
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += ROOM_ALPHABET[randomBytes[i]! % ROOM_ALPHABET.length];
  }
  return code;
}

export function isClientToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(value);
}
