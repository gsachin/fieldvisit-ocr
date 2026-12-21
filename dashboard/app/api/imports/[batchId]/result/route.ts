import { fetchBinaryFile } from "@/infrastructure/api";
import {
  MASTER_DATA_ROLES,
  getSession,
  hasRole,
} from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> },
) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, MASTER_DATA_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const { batchId } = await params;
  if (!UUID_PATTERN.test(batchId)) {
    return deniedResponse("Not found", 404);
  }
  try {
    const upstream = await fetchBinaryFile(
      `/v1/imports/${batchId}/result.csv`,
      session.phone,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ?? "text/csv; charset=utf-8",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ??
          `attachment; filename="import_${batchId}_result.csv"`,
      }),
    });
  } catch (error) {
    return upstreamErrorResponse(error, "The result report could not be downloaded.");
  }
}
