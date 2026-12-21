// BFF identity transport helpers (MW-13 / Dashboard Session BFF spec 25).
//
// The dashboard is a trusted first-party client, but its transport credential
// (workload JWT or local-dev service key) never grants user role or record
// scope by itself. Every backend call that serves an interactive user must
// forward the acting user so the API can resolve an active user, load roles
// from the DB and enforce the same scope as a user JWT.

export type BffIdentityMode = "workload_identity" | "service_key";

// Hardened default: a short-lived workload token plus actor headers. The
// static service key is a local-dev fallback only and logs a warning.
export const DEFAULT_BFF_IDENTITY_MODE: BffIdentityMode = "workload_identity";

export function resolveBffIdentityMode(raw?: string | null): BffIdentityMode {
  const value = (raw ?? "").trim();
  if (value === "service_key") return "service_key";
  // Empty or unknown values fail towards the hardened mode.
  return DEFAULT_BFF_IDENTITY_MODE;
}

export function buildBffIdentityHeaders(input: {
  mode: BffIdentityMode;
  actorId?: string;
  workloadToken?: string;
  serviceKey?: string;
  idpToken?: string;
}): Record<string, string> {
  const result: Record<string, string> = {};
  if (input.mode === "workload_identity") {
    if (input.workloadToken) {
      result.Authorization = `Bearer ${input.workloadToken}`;
    }
    if (input.actorId) {
      result["X-Actor-Id"] = input.actorId;
      result["X-Actor-Phone"] = input.actorId;
    }
    if (input.idpToken) {
      result["X-User-Token"] = input.idpToken;
    }
  } else {
    if (input.serviceKey) {
      result["X-Service-Key"] = input.serviceKey;
    }
    if (input.actorId) {
      result["X-Actor-Phone"] = input.actorId;
    }
  }
  return result;
}
