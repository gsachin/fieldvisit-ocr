import { fetchBinaryFile } from "@/infrastructure/api";
import { INVENTORY_ROLES, getSession, hasRole } from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, INVENTORY_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const { id } = await params;
  try {
    const upstream = await fetchBinaryFile(
      `/v1/materials/${id}/image`,
      session.phone,
    );
    const extra: Record<string, string> = {
      "Content-Type":
        upstream.headers.get("content-type") ?? "application/octet-stream",
    };
    const etag = upstream.headers.get("etag");
    if (etag) extra.ETag = etag;
    // The master page must show an upload immediately; the API's 5-minute
    // private cache is for field clients, not this admin thumbnail proxy.
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders(extra),
    });
  } catch (error) {
    return upstreamErrorResponse(error, "Material image not found.");
  }
}
