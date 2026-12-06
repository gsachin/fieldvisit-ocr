import { createHash, randomBytes } from "node:crypto";

import { SignJWT, createRemoteJWKSet, jwtVerify } from "jose";

import type { UserOut } from "@/domain/types";

// User OIDC (ADR-003 Phase 1): Authorization Code + PKCE confidential-client
// flow for the dashboard. The BFF exchanges the code server-side, verifies
// the IdP ID token against the provider JWKS, resolves the local user via
// the backend (/v1/auth/me with the IdP access token), then mints its own
// short-lived session cookie. The raw IdP access token is kept in a second
// httpOnly cookie so API calls can present it (X-User-Token) alongside the
// workload credential; the backend derives the actor from verified claims.

export const OIDC_PKCE_COOKIE = "anita_oidc_pkce";
export const OIDC_STATE_COOKIE = "anita_oidc_state";
export const OIDC_NONCE_COOKIE = "anita_oidc_nonce";
export const IDP_TOKEN_COOKIE = "anita_idp_token";

const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8010";

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  audience: string;
  redirectUri: string;
  jwksUrl: string | null;
}

export function oidcConfig(): OidcConfig | null {
  const issuer = process.env.USER_OIDC_ISSUER ?? "";
  const clientId = process.env.USER_OIDC_CLIENT_ID ?? "";
  const clientSecret = process.env.USER_OIDC_CLIENT_SECRET ?? "";
  const redirectUri = process.env.USER_OIDC_REDIRECT_URI ?? "";
  if (!issuer || !clientId || !clientSecret || !redirectUri) return null;
  return {
    issuer: issuer.replace(/\/$/, ""),
    clientId,
    clientSecret,
    audience: process.env.USER_OIDC_AUDIENCE ?? process.env.WORKLOAD_IDENTITY_AUDIENCE ?? "anita-api",
    redirectUri,
    jwksUrl: process.env.USER_OIDC_JWKS_URL ?? null,
  };
}

export function isOidcConfigured(): boolean {
  return oidcConfig() !== null;
}

function base64Url(buffer: Buffer): string {
  return buffer.toString("base64url");
}

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function createPkcePair(random: Buffer = randomBytes(32)): { verifier: string; challenge: string } {
  const verifier = base64Url(random);
  return { verifier, challenge: pkceChallenge(verifier) };
}

export function randomToken(bytes = 32): string {
  return base64Url(randomBytes(bytes));
}

interface DiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
}

const discoveryCache = new Map<string, Promise<DiscoveryDocument>>();

async function discovery(issuer: string): Promise<DiscoveryDocument> {
  const cached = discoveryCache.get(issuer);
  if (cached) return cached;
  const pending = (async () => {
    const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error("OIDC discovery failed.");
    return (await response.json()) as DiscoveryDocument;
  })();
  discoveryCache.set(issuer, pending);
  return pending;
}

export async function buildAuthorizeUrl(
  redirectUri: string,
  opts: { state: string; nonce: string; challenge: string },
): Promise<string> {
  const config = oidcConfig();
  if (!config) throw new Error("OIDC is not configured.");
  const document = await discovery(config.issuer);
  const url = new URL(document.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", "openid profile phone");
  url.searchParams.set("audience", config.audience);
  url.searchParams.set("state", opts.state);
  url.searchParams.set("nonce", opts.nonce);
  url.searchParams.set("code_challenge", opts.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export interface TokenResponse {
  accessToken: string;
  idToken: string | null;
  expiresIn: number;
}

export async function exchangeCode(
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<TokenResponse> {
  const config = oidcConfig();
  if (!config) throw new Error("OIDC is not configured.");
  const document = await discovery(config.issuer);
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
  const response = await fetch(document.token_endpoint, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("OIDC token exchange failed.");
  const data = (await response.json()) as {
    access_token?: string;
    id_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) throw new Error("OIDC token response had no access token.");
  return {
    accessToken: data.access_token,
    idToken: data.id_token ?? null,
    expiresIn: data.expires_in ?? 900,
  };
}

export async function verifyIdToken(idToken: string, expectedNonce: string): Promise<void> {
  const config = oidcConfig();
  if (!config) throw new Error("OIDC is not configured.");
  const jwksUrl = config.jwksUrl ?? (await discovery(config.issuer)).jwks_uri;
  const { payload } = await jwtVerify(idToken, createRemoteJWKSet(new URL(jwksUrl)), {
    issuer: config.issuer,
    audience: config.audience,
  });
  if (typeof payload.nonce === "string" && payload.nonce !== expectedNonce) {
    throw new Error("OIDC nonce mismatch.");
  }
  if (payload.nonce === undefined) {
    throw new Error("OIDC ID token has no nonce.");
  }
}

// Resolve the local user through the backend using the IdP access token.
// The backend (oidc mode) links/denies by subject+verified phone claim.
export async function fetchLocalUser(accessToken: string): Promise<UserOut> {
  const response = await fetch(`${API_BASE_URL}/v1/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Local user resolution failed.");
  return (await response.json()) as UserOut;
}

export function dashboardSessionIssuer(): string {
  return process.env.DASHBOARD_SESSION_ISSUER ?? "anita-dashboard";
}

function dashboardSessionSecret(): Uint8Array {
  const secret = process.env.DASHBOARD_SESSION_SECRET ?? process.env.JWT_SECRET ?? "";
  if (!secret) throw new Error("DASHBOARD_SESSION_SECRET (or JWT_SECRET) is not configured.");
  return new TextEncoder().encode(secret);
}

export async function mintDashboardSession(user: UserOut, maxAgeSeconds: number): Promise<string> {
  const now = Date.now();
  return new SignJWT({ phone: user.phone, name: user.name, roles: user.roles })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuer(dashboardSessionIssuer())
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(Math.floor(now / 1000) + maxAgeSeconds)
    .sign(dashboardSessionSecret());
}
