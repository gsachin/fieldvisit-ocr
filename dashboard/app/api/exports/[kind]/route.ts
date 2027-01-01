import { ApiError, fetchBinaryFile } from "@/infrastructure/api";
import {
  AUTHENTICATED_ROLES,
  REPORT_VIEW_ROLES,
  getSession,
  hasRole,
} from "@/infrastructure/auth";
import {
  deniedResponse,
  privateFileHeaders,
  upstreamErrorResponse,
} from "@/infrastructure/bff-proxy";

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
  "q",
  "manager_role",
  "reportee_role",
  "reportee_status",
  "managed",
  "has_reportees",
  "warning",
  "sort",
  "order",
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
    return deniedResponse("Unauthorized", 401);
  }
  if (!hasRole(session, AUTHENTICATED_ROLES)) {
    return deniedResponse("Forbidden", 403);
  }

  const { kind } = await params;
  const isTeams = kind === "teams";
  if (kind !== "visits" && kind !== "materials" && !isTeams) {
    return deniedResponse("Not found", 404);
  }
  // Teams export is available to every authenticated user; the operational
  // visit/material exports remain restricted to report-viewing roles.
  if (!isTeams && !hasRole(session, REPORT_VIEW_ROLES)) {
    return deniedResponse("Forbidden", 403);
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
    const headers: Record<string, string> = {
      "Content-Type": upstream.headers.get("content-type") ?? "text/csv",
      "Content-Disposition":
        upstream.headers.get("content-disposition") ?? "attachment",
    };
    // RM-084: surface scope metadata from MDA-284 reports on CSV and JSON exports.
    for (const name of [
      "x-export-truncated",
      "x-export-row-cap",
      "x-export-row-count",
      "x-export-scope",
      "x-export-scope-label",
    ]) {
      const value = upstream.headers.get(name);
      if (value) headers[name] = value;
    }
    return new Response(upstream.body, {
      status: 200,
      headers: privateFileHeaders(headers),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return upstreamErrorResponse(error, "The export failed.");
    }
    return new Response("The export failed.", {
      status: 502,
      headers: privateFileHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
    });
  }
}
