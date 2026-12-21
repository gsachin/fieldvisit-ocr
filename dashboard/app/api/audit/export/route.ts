import { ApiError, fetchBinaryFile } from "@/infrastructure/api";
import { AUDIT_ROLES, getSession, hasRole } from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";
import { filterAuditExportParams } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * MW-14 audit CSV export proxy. The browser downloads through the BFF so the
 * workload/service credential stays server-side and the signed-in actor is
 * forwarded to the backend role/masking/audit gates. Only allow-listed filters
 * are proxied; responses are private, no-store and nosniff.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, AUDIT_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const query = filterAuditExportParams(new URL(request.url).searchParams);
  const path = `/v1/audit/export${query ? `?${query}` : ""}`;
  try {
    const upstream = await fetchBinaryFile(path, session.phone);
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ??
          "text/csv; charset=utf-8",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ??
          'attachment; filename="audit-export.csv"',
      }),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return upstreamErrorResponse(error, "The audit export failed.");
    }
    return new Response("The audit export failed.", {
      status: 502,
      headers: privateFileHeaders({
        "Content-Type": "text/plain; charset=utf-8",
      }),
    });
  }
}
