import { ApiError, fetchBinaryFile } from "@/infrastructure/api";
import { APPROVER_ROLES, getSession, hasRole } from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";
import { buildFinanceExportQuery } from "@/lib/finance-export";

export const dynamic = "force-dynamic";

/**
 * Finance handoff download proxy (MOD-07 Phase 0). The browser receives
 * the export file through the BFF so the workload credential and actor
 * headers stay server-side; the signed-in manager is forwarded as the
 * actor so the backend role gate and export audit attribute correctly.
 * Only allow-listed window/format parameters are proxied.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, APPROVER_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const params = new URL(request.url).searchParams;
  const query = buildFinanceExportQuery({
    from: params.get("from"),
    to: params.get("to"),
    format: params.get("format"),
  });
  try {
    const upstream = await fetchBinaryFile(
      `/v1/commercial/finance-export?${query}`,
      session.phone,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/json",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ?? "attachment",
      }),
    });
  } catch (err) {
    if (err instanceof ApiError) {
      return upstreamErrorResponse(err, "Finance export download failed.");
    }
    return new Response("Finance export download failed.", {
      status: 502,
      headers: privateFileHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
    });
  }
}
