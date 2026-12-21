import { ApiError } from "./api";

// Binary/export proxy responses must never be cached or sniffed (spec 25 §5).
export const PRIVATE_FILE_CACHE_CONTROL = "private, no-store";
export const NO_SNIFF = "nosniff";

export function privateFileHeaders(
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    "Cache-Control": PRIVATE_FILE_CACHE_CONTROL,
    "X-Content-Type-Options": NO_SNIFF,
    ...extra,
  };
}

export function upstreamErrorResponse(
  error: unknown,
  fallbackMessage: string,
): Response {
  if (error instanceof ApiError) {
    const status =
      error.status >= 400 && error.status < 600 ? error.status : 502;
    return new Response(error.message || fallbackMessage, {
      status,
      headers: privateFileHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
    });
  }
  return new Response(fallbackMessage, {
    status: 404,
    headers: privateFileHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
  });
}

export function deniedResponse(
  message: string,
  status: 401 | 403 | 404,
): Response {
  return new Response(message, {
    status,
    headers: privateFileHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
  });
}
