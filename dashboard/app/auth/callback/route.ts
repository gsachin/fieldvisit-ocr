import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { homeRouteForRoles } from "@/domain/access";
import { SESSION_COOKIE } from "@/infrastructure/auth";
import {
  IDP_TOKEN_COOKIE,
  OIDC_NONCE_COOKIE,
  OIDC_PKCE_COOKIE,
  OIDC_STATE_COOKIE,
  exchangeCode,
  fetchLocalUser,
  mintDashboardSession,
  oidcConfig,
  verifyIdToken,
} from "@/infrastructure/oidc";
import {
  SESSION_ABSOLUTE_SECONDS,
  sessionCookieOptions,
} from "@/infrastructure/session-policy";

// OIDC callback (ADR-003 Phase 1): exchange the authorization code, verify
// the ID token, resolve the local user through the backend, then mint the
// dashboard session cookie and park the IdP access token for present-both
// API calls. Any failure returns to /login with a generic error.
export async function GET(request: NextRequest) {
  const loginUrl = new URL("/login", request.url);
  const fail = (message: string) => {
    loginUrl.searchParams.set("error", message);
    return NextResponse.redirect(loginUrl);
  };

  const config = oidcConfig();
  if (!config) return fail("Identity provider is not configured.");

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  if (params.get("error") || !code || !state) {
    return fail("Sign-in was cancelled or invalid. Try again.");
  }

  const store = await cookies();
  const verifier = store.get(OIDC_PKCE_COOKIE)?.value;
  const expectedState = store.get(OIDC_STATE_COOKIE)?.value;
  const nonce = store.get(OIDC_NONCE_COOKIE)?.value;
  store.delete(OIDC_PKCE_COOKIE);
  store.delete(OIDC_STATE_COOKIE);
  store.delete(OIDC_NONCE_COOKIE);
  if (!verifier || !nonce || state !== expectedState) {
    return fail("Sign-in could not be verified. Try again.");
  }

  try {
    const tokens = await exchangeCode(code, verifier, config.redirectUri);
    if (!tokens.idToken) return fail("Sign-in failed. Try again.");
    await verifyIdToken(tokens.idToken, nonce);
    const user = await fetchLocalUser(tokens.accessToken);
    const maxAge = Math.min(tokens.expiresIn, SESSION_ABSOLUTE_SECONDS);
    const sessionJwt = await mintDashboardSession(user, maxAge);
    store.set(SESSION_COOKIE, sessionJwt, sessionCookieOptions(maxAge));
    store.set(IDP_TOKEN_COOKIE, tokens.accessToken, sessionCookieOptions(maxAge));
    return NextResponse.redirect(
      new URL(homeRouteForRoles(user.roles), request.url),
    );
  } catch {
    return fail("Sign-in failed. Try again.");
  }
}
