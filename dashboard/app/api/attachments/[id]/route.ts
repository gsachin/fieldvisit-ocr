import { fetchAttachmentContent } from "@/infrastructure/api";
import { INTERNAL_ROLES, getSession, hasRole } from "@/infrastructure/auth";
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
  if (!hasRole(session, INTERNAL_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const { id } = await params;
  try {
    // Actor forwarded so the backend enforces record-level evidence scope.
    const upstream = await fetchAttachmentContent(id, session.phone);
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/octet-stream",
      }),
    });
  } catch (error) {
    return upstreamErrorResponse(error, "Attachment not found.");
  }
}
