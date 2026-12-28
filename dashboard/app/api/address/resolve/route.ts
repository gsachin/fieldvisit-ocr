import { ApiError, apiPost } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, getSession, hasRole } from "@/infrastructure/auth";
import { privateFileHeaders } from "@/infrastructure/bff-proxy";
import { pinValidationError } from "@/lib/indian-identifiers";

export const dynamic = "force-dynamic";

interface AddressResolveResult {
  address: {
    line1?: string | null;
    locality?: string | null;
    district?: string | null;
    state?: string | null;
    pin?: string | null;
    post_office?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  source: string;
  verification_status: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: privateFileHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}

/**
 * BFF proxy for the centre correction form's "location from PIN" lookup.
 * The backend geocoder converts the PIN to an address + coordinates; the
 * result is only used inside the correction form and is not cached.
 */
export async function POST(request: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }
  if (!hasRole(session, MASTER_DATA_ROLES)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }
  let rawPin = "";
  try {
    const body = (await request.json()) as { pin?: unknown };
    rawPin = typeof body?.pin === "string" ? body.pin : "";
  } catch {
    return jsonResponse({ error: "Enter a valid PIN code." }, 400);
  }
  const pinError = pinValidationError(rawPin, { required: true });
  if (pinError) {
    return jsonResponse({ error: pinError, fieldErrors: { pin: pinError } }, 422);
  }
  try {
    const result = await apiPost<AddressResolveResult>(
      "/v1/address/resolve",
      { pin: rawPin.trim() },
      session.phone,
    );
    return jsonResponse(result);
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldMessage = error.fields?.[0]?.message;
      return jsonResponse(
        { error: fieldMessage ?? error.message, code: error.code },
        error.status >= 400 && error.status < 600 ? error.status : 502,
      );
    }
    return jsonResponse(
      { error: "The location lookup failed. Try again." },
      502,
    );
  }
}
