import { fetchAttachmentContent } from "@/infrastructure/api";
import {
  ACCOUNTS_ROLES,
  INTERNAL_ROLES,
  getSession,
  hasRole,
} from "@/infrastructure/auth";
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
  // CQW Phase 5 (T5.7/OQ-2): accounts can read quotation context attachments
  // (backend QUOTATION_CONTEXT_READ_ROLES includes accounts); the backend still
  // enforces per-attachment access and returns 403 for non-context roles.
  if (
    !hasRole(session, INTERNAL_ROLES) &&
    !hasRole(session, ACCOUNTS_ROLES)
  ) {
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
