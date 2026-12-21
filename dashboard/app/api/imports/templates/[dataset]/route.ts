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

const DATASETS = new Set(["materials", "opening_stock"]);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ dataset: string }> },
) {
  const session = await getSession();
  if (!session) {
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, MASTER_DATA_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }
  const { dataset } = await params;
  if (!DATASETS.has(dataset)) {
    return deniedResponse("Not found", 404);
  }
  try {
    const upstream = await fetchBinaryFile(
      `/v1/imports/templates/${dataset}`,
      session.phone,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders({
        "Content-Type":
          upstream.headers.get("content-type") ?? "text/csv; charset=utf-8",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ??
          `attachment; filename="${dataset}_template.csv"`,
      }),
    });
  } catch (error) {
    return upstreamErrorResponse(error, "The template could not be downloaded.");
  }
}
