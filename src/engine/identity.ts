import { sanitizeDisplayName, validateDisplayName } from "../../shared/names";

const NAME_KEY = "astroguesser.v2.displayName";
const TOKEN_KEY = "astroguesser.v2.clientToken";

export function loadDisplayName(): string {
  try {
    return sanitizeDisplayName(localStorage.getItem(NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

export function saveDisplayName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const result = validateDisplayName(raw);
  if (!result.ok) return result;
  localStorage.setItem(NAME_KEY, result.name);
  return result;
}

export function loadClientToken(): string {
  try {
    const existing = localStorage.getItem(TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const token = crypto.randomUUID();
    localStorage.setItem(TOKEN_KEY, token);
    return token;
  } catch {
    return crypto.randomUUID();
  }
}
