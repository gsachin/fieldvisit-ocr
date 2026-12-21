import { fetchServiceReportFile } from "@/infrastructure/api";
import { TICKET_APPROVER_ROLES, getSession, hasRole } from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, TICKET_APPROVER_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const { ticketId } = await params;
  try {
    // Actor forwarded so the backend applies the caller's ticket scope.
    const upstream = await fetchServiceReportFile(
      `/v1/tickets/${ticketId}/service-report/signed-copy`,
      session.phone,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ?? "attachment",
      }),
    });
  } catch (error) {
    return upstreamErrorResponse(error, "Signed report copy not available.");
  }
}
