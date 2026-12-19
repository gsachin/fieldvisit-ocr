import { ApiError, fetchBinaryFile } from "@/infrastructure/api";
import { REPORT_VIEW_ROLES, getSession, hasRole } from "@/infrastructure/auth";

export const dynamic = "force-dynamic";

// Only these filters are forwarded; everything else is ignored.
const FILTERS = [
  "date_from",
  "date_to",
  "district",
  "centre_id",
  "engineer_id",
  "model_id",
  "service_type_id",
  "status",
  "approval_state",
  "transaction_type",
  "material_id",
];

/**
 * Report export proxy (FR-035). The browser downloads through the BFF so the
 * service credential stays server-side and the backend audit attributes the
 * signed-in user. Allow-listed filters only; private, no-store responses.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (!hasRole(session, REPORT_VIEW_ROLES)) {
    return new Response("Forbidden", { status: 403 });
  }

  const { kind } = await params;
  if (kind !== "visits" && kind !== "materials") {
    return new Response("Not found", { status: 404 });
  }

  const supplied = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const key of FILTERS) {
    const value = supplied.get(key);
    if (value) query.set(key, value);
  }
  query.set("format", supplied.get("format") === "json" ? "json" : "csv");

  try {
    const upstream = await fetchBinaryFile(
      `/v1/exports/${kind}?${query.toString()}`,
      session.phone,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "text/csv",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ?? "attachment",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return new Response(error.message, {
        status: error.status >= 400 ? error.status : 502,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return new Response("The export failed.", { status: 502 });
  }
}
