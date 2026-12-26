export type CacheStrategy = "bypass" | "network-first" | "cache-first" | "stale-while-revalidate";

export type CachePolicyInput = {
  method: string;
  url: string;
  origin: string;
  mode?: string;
  upgrade?: string | null;
};

export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

export function isWebSocketRequest(input: { protocol?: string; upgrade?: string | null }): boolean {
  const protocol = (input.protocol ?? "").toLowerCase();
  const upgrade = (input.upgrade ?? "").toLowerCase();
  return protocol === "ws:" || protocol === "wss:" || upgrade === "websocket";
}

export function cacheStrategyForRequest(input: CachePolicyInput): CacheStrategy {
  const url = new URL(input.url, input.origin);
  if (input.method.toUpperCase() !== "GET") return "bypass";
  if (url.origin !== input.origin) return "bypass";
  if (isApiPath(url.pathname)) return "bypass";
  if (isWebSocketRequest({ protocol: url.protocol, upgrade: input.upgrade })) return "bypass";
  if (url.pathname === "/sw.js") return "bypass";
  if (input.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html")) {
    return "network-first";
  }
  if (url.pathname.startsWith("/assets/")) return "cache-first";
  return "stale-while-revalidate";
}
