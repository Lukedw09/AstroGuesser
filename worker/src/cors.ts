const ALLOWED_HEADERS = "Content-Type, Authorization";
const ALLOWED_METHODS = "GET,POST,OPTIONS";

export function corsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": ALLOWED_METHODS,
    "Access-Control-Allow-Headers": ALLOWED_HEADERS,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function withCors(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  const extra = corsHeaders(request);
  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function json(request: Request, data: unknown, status = 200): Response {
  return withCors(
    request,
    Response.json(data, {
      status,
      headers: { "Cache-Control": "no-store" },
    }),
  );
}

export function emptyCors(request: Request, status = 204): Response {
  return withCors(request, new Response(null, { status }));
}
