import { fetchBinaryFile } from "@/infrastructure/api";
import { COMMERCIAL_ROLES, getSession, hasRole } from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";

export const dynamic = "force-dynamic";

/**
 * G12/MDA-119: quotation PDF download proxy. The browser never sees the
 * backend/workload credential; the signed-in approver is forwarded as actor
 * so backend ticket scope + audit attribution apply.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, COMMERCIAL_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const { id } = await params;
  try {
    const upstream = await fetchBinaryFile(
      `/v1/quotations/${encodeURIComponent(id)}/pdf`,
      session.phone,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/pdf",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ??
          `attachment; filename="quotation-${id}.pdf"`,
      }),
    });
  } catch (error) {
    return upstreamErrorResponse(error, "Quotation PDF not available.");
  }
}
