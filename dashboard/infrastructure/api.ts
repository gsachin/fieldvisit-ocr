import { SignJWT } from "jose";
import { cookies } from "next/headers";

import {
  buildBffIdentityHeaders,
  resolveBffIdentityMode,
} from "./bff-identity";
import { IDP_TOKEN_COOKIE } from "./oidc";

const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8010";
const SERVICE_API_KEY = process.env.SERVICE_API_KEY ?? "";
const BFF_IDENTITY_MODE = resolveBffIdentityMode(process.env.BFF_IDENTITY_MODE);
if (BFF_IDENTITY_MODE === "service_key" && process.env.NODE_ENV !== "test") {
  // Explicit local-dev fallback; production config refuses service_key.
  console.warn(
    "[bff] BFF_IDENTITY_MODE=service_key is a local-dev fallback. Use workload_identity in deployed environments.",
  );
}
const WORKLOAD_IDENTITY_SECRET = process.env.WORKLOAD_IDENTITY_SECRET ?? "";
const WORKLOAD_IDENTITY_ISSUER = process.env.WORKLOAD_IDENTITY_ISSUER ?? "anita-bff";
const WORKLOAD_IDENTITY_AUDIENCE = process.env.WORKLOAD_IDENTITY_AUDIENCE ?? "anita-api";
const WORKLOAD_IDENTITY_SUBJECT = process.env.WORKLOAD_IDENTITY_SUBJECT ?? "dashboard-bff";

const WORKLOAD_TOKEN_TTL_MS = 5 * 60_000;
// OIDC/JWKS mode (ADR-004 step): when a token URL is configured the BFF
// obtains IdP-issued client-credentials tokens instead of self-minting
// HS256. The IdP access-token lifetime must be <= 15 minutes (backend cap).
const WORKLOAD_OIDC_TOKEN_URL = process.env.WORKLOAD_OIDC_TOKEN_URL ?? "";
const WORKLOAD_OIDC_CLIENT_ID = process.env.WORKLOAD_OIDC_CLIENT_ID ?? "";
const WORKLOAD_OIDC_CLIENT_SECRET = process.env.WORKLOAD_OIDC_CLIENT_SECRET ?? "";
const WORKLOAD_OIDC_AUDIENCE = process.env.WORKLOAD_OIDC_AUDIENCE ?? WORKLOAD_IDENTITY_AUDIENCE;
let cachedWorkloadToken: { value: string; expiresAtMs: number } | null = null;

async function fetchOidcToken(): Promise<string> {
  if (!WORKLOAD_OIDC_CLIENT_ID || !WORKLOAD_OIDC_CLIENT_SECRET) {
    throw new ApiError(
      "The BFF OIDC client credentials are not available.",
      503,
      "BFF_IDENTITY_UNAVAILABLE",
    );
  }
  const basic = Buffer.from(
    `${WORKLOAD_OIDC_CLIENT_ID}:${WORKLOAD_OIDC_CLIENT_SECRET}`,
  ).toString("base64");
  const response = await fetch(WORKLOAD_OIDC_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      audience: WORKLOAD_OIDC_AUDIENCE,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError(
      "The identity provider did not issue a workload token.",
      503,
      "BFF_IDENTITY_UNAVAILABLE",
    );
  }
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new ApiError(
      "The identity provider response had no access token.",
      503,
      "BFF_IDENTITY_UNAVAILABLE",
    );
  }
  const ttlMs = Math.min((data.expires_in ?? 300) * 1000, WORKLOAD_TOKEN_TTL_MS);
  cachedWorkloadToken = { value: data.access_token, expiresAtMs: Date.now() + ttlMs };
  return data.access_token;
}

// Cleanup (ex-#36): mint a fresh short-lived workload JWT in-process instead
// of presenting a static pre-minted token, so the credential rotates
// automatically and never outlives the backend's 15-minute lifetime cap.
async function workloadToken(): Promise<string> {
  const now = Date.now();
  if (cachedWorkloadToken && cachedWorkloadToken.expiresAtMs > now + 30_000) {
    return cachedWorkloadToken.value;
  }
  if (WORKLOAD_OIDC_TOKEN_URL) {
    return fetchOidcToken();
  }
  if (!WORKLOAD_IDENTITY_SECRET) {
    throw new ApiError(
      "The BFF workload identity secret is not available.",
      503,
      "BFF_IDENTITY_UNAVAILABLE",
    );
  }
  const value = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(WORKLOAD_IDENTITY_SUBJECT)
    .setIssuer(WORKLOAD_IDENTITY_ISSUER)
    .setAudience(WORKLOAD_IDENTITY_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(WORKLOAD_IDENTITY_SECRET));
  cachedWorkloadToken = { value, expiresAtMs: now + WORKLOAD_TOKEN_TTL_MS };
  return value;
}

export class ApiError extends Error {
  status: number;
  code: string;
  fields: { field: string; message: string }[];
  /** Full problem+json body (structured extensions such as `stale`). */
  extra: Record<string, unknown>;
  /** RM-020: backend problem request id (body `request_id` or X-Request-ID). */
  requestId: string | null;
  /** Backend `allowed_actions` recovery hints when present. */
  allowedActions: string[];

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    fields: { field: string; message: string }[] = [],
    extra: Record<string, unknown> = {},
    requestId: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.extra = extra;
    this.requestId =
      requestId ??
      (typeof extra.request_id === "string" && extra.request_id
        ? extra.request_id
        : null);
    this.allowedActions = Array.isArray(extra.allowed_actions)
      ? extra.allowed_actions.filter(
          (value): value is string => typeof value === "string",
        )
      : [];
  }
}

const SESSION_AUTH_CODES = new Set([
  "SESSION_INVALID",
  "ACTOR_REQUIRED",
  "UNAUTHORIZED",
]);

const ROLE_DENIED_DETAILS: Record<string, string> = {
  "This action requires an approval role.":
    "Your role does not allow this action. Ask an administrator if you need access.",
  "This action requires a ticket-approval role.":
    "Your role does not allow this action. Ask an administrator if you need access.",
  "This action requires an inventory or master-data role.":
    "Your role does not allow this action. Ask an administrator if you need access.",
  "This action requires a master-data or system-admin role.":
    "Your role does not allow this action. Ask an administrator if you need access.",
  "This action requires the system-admin role.":
    "Your role does not allow this action. Ask an administrator if you need access.",
};

// UX-03: explain what happened and what to do instead of surfacing raw
// authorization codes. The ApiError code is preserved for action handlers.
function friendlyErrorMessage(
  status: number,
  code: string,
  detail: string,
): string {
  if (SESSION_AUTH_CODES.has(code)) {
    return "Your session has expired or could not be verified. Sign in again to continue.";
  }
  if (status === 403) {
    if (detail.toLowerCase().includes("not active")) {
      return "Your account is no longer active. Contact an administrator.";
    }
    const mapped = ROLE_DENIED_DETAILS[detail];
    if (mapped) return mapped;
  }
  return detail;
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      detail?: string;
      code?: string;
      fields?: { field: string; message: string }[];
      [key: string]: unknown;
    };
    const code = body.code ?? "API_ERROR";
    const detail = body.detail ?? `Request failed with status ${response.status}.`;
    const requestId =
      response.headers.get("X-Request-ID") ??
      response.headers.get("x-request-id") ??
      (typeof body.request_id === "string" ? body.request_id : null);
    if (requestId && !body.request_id) body.request_id = requestId;
    return new ApiError(
      friendlyErrorMessage(response.status, code, detail),
      response.status,
      code,
      Array.isArray(body.fields) ? body.fields : [],
      body as Record<string, unknown>,
      requestId,
    );
  } catch {
    return new ApiError(
      `Request failed with status ${response.status}.`,
      response.status,
    );
  }
}

async function headers(actorId?: string, json = false): Promise<HeadersInit> {
  let workload: string | undefined;
  let idpToken: string | undefined;
  if (BFF_IDENTITY_MODE === "workload_identity") {
    workload = await workloadToken();
    // Present-both (ADR-003 Phase 1): forward the signed-in user's IdP
    // access token so the backend derives the actor from verified claims.
    idpToken = (await cookies()).get(IDP_TOKEN_COOKIE)?.value;
  }
  const result: Record<string, string> = {
    Accept: "application/json",
    ...buildBffIdentityHeaders({
      mode: BFF_IDENTITY_MODE,
      actorId,
      workloadToken: workload,
      serviceKey: SERVICE_API_KEY,
      idpToken,
    }),
  };
  if (json) result["Content-Type"] = "application/json";
  return result;
}

async function request<T>(
  path: string,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "The API could not be reached. Check that the backend is running.",
      0,
      "NETWORK_ERROR",
    );
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function apiGet<T>(path: string, actorId?: string): Promise<T> {
  return request<T>(path, { method: "GET", headers: await headers(actorId) });
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  const extra: Record<string, string> = {};
  if (idempotencyKey) extra["Idempotency-Key"] = idempotencyKey;
  return request<T>(path, {
    method: "POST",
    headers: { ...(await headers(actorId, true)), ...extra },
    body: JSON.stringify(body),
  });
}

export async function apiPatch<T>(
  path: string,
  body: unknown,
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  const extra: Record<string, string> = {};
  if (idempotencyKey) extra["Idempotency-Key"] = idempotencyKey;
  return request<T>(path, {
    method: "PATCH",
    headers: { ...(await headers(actorId, true)), ...extra },
    body: JSON.stringify(body),
  });
}

export async function apiPut<T>(
  path: string,
  body: unknown,
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  const extra: Record<string, string> = {};
  if (idempotencyKey) extra["Idempotency-Key"] = idempotencyKey;
  return request<T>(path, {
    method: "PUT",
    headers: { ...(await headers(actorId, true)), ...extra },
    body: JSON.stringify(body),
  });
}

export async function apiDelete<T = void>(
  path: string,
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  const extra: Record<string, string> = {};
  if (idempotencyKey) extra["Idempotency-Key"] = idempotencyKey;
  return request<T>(path, {
    method: "DELETE",
    headers: { ...(await headers(actorId)), ...extra },
  });
}

export async function fetchAttachmentContent(
  id: string,
  actorId?: string,
): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/v1/attachments/${id}/content`, {
    headers: await headers(actorId),
    cache: "no-store",
  });
  if (!response.ok) throw await toApiError(response);
  return response;
}

export async function fetchBinaryFile(
  path: string,
  actorId?: string,
): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: await headers(actorId),
    cache: "no-store",
  });
  if (!response.ok) throw await toApiError(response);
  return response;
}

export async function fetchServiceReportFile(
  path: string,
  actorId?: string,
): Promise<Response> {
  return fetchBinaryFile(path, actorId);
}

async function uploadForm<T>(
  path: string,
  formData: FormData,
  method: "POST" | "PUT",
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  const extra: Record<string, string> = {};
  if (idempotencyKey) extra["Idempotency-Key"] = idempotencyKey;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: { ...(await headers(actorId, false)), ...extra },
      body: formData,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "The API could not be reached. Check that the backend is running.",
      0,
      "NETWORK_ERROR",
    );
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function apiUploadForm<T>(
  path: string,
  formData: FormData,
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  return uploadForm<T>(path, formData, "POST", actorId, idempotencyKey);
}

export async function apiPutForm<T>(
  path: string,
  formData: FormData,
  actorId?: string,
  idempotencyKey?: string,
): Promise<T> {
  return uploadForm<T>(path, formData, "PUT", actorId, idempotencyKey);
}
