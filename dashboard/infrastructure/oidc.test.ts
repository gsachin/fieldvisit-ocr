import { jwtVerify } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildAuthorizeUrl,
  createPkcePair,
  exchangeCode,
  mintDashboardSession,
  oidcConfig,
  pkceChallenge,
} from "./oidc";

const ISSUER = "https://idp-test.example.com";

function stubEnv() {
  vi.stubEnv("USER_OIDC_ISSUER", ISSUER);
  vi.stubEnv("USER_OIDC_CLIENT_ID", "dashboard-bff");
  vi.stubEnv("USER_OIDC_CLIENT_SECRET", "test-client-secret");
  vi.stubEnv("USER_OIDC_REDIRECT_URI", "http://localhost:3000/auth/callback");
  vi.stubEnv("USER_OIDC_AUDIENCE", "anita-api");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pkce", () => {
  it("matches the RFC 7636 test vector", () => {
    expect(
      pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("creates a 43-char verifier whose challenge derives from it", () => {
    const pair = createPkcePair(Buffer.alloc(32, 7));
    expect(pair.verifier).toHaveLength(43);
    expect(pair.challenge).toBe(pkceChallenge(pair.verifier));
  });
});

describe("oidc config", () => {
  it("is null until issuer/client/redirect are configured", () => {
    vi.stubEnv("USER_OIDC_ISSUER", "");
    expect(oidcConfig()).toBeNull();
  });
});

describe("authorize url + code exchange", () => {
  it("builds the PKCE authorize URL from discovery", async () => {
    stubEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          authorization_endpoint: `${ISSUER}/authorize`,
          token_endpoint: `${ISSUER}/token`,
          jwks_uri: `${ISSUER}/jwks.json`,
        }),
      ),
    );
    const url = new URL(
      await buildAuthorizeUrl("http://localhost:3000/auth/callback", {
        state: "state-1",
        nonce: "nonce-1",
        challenge: "challenge-1",
      }),
    );
    expect(url.origin + url.pathname).toBe(`${ISSUER}/authorize`);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("dashboard-bff");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-1");
    expect(url.searchParams.get("state")).toBe("state-1");
    expect(url.searchParams.get("nonce")).toBe("nonce-1");
  });

  it("exchanges the code with basic client auth and PKCE verifier", async () => {
    stubEnv();
    const seen: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        seen.push({ url: String(url), init });
        if (String(url).includes("openid-configuration")) {
          return Response.json({
            authorization_endpoint: `${ISSUER}/authorize`,
            token_endpoint: `${ISSUER}/token`,
            jwks_uri: `${ISSUER}/jwks.json`,
          });
        }
        return Response.json({
          access_token: "access-123",
          id_token: "id-123",
          expires_in: 900,
        });
      }),
    );
    const tokens = await exchangeCode(
      "code-9",
      "verifier-9",
      "http://localhost:3000/auth/callback",
    );
    expect(tokens.accessToken).toBe("access-123");
    expect(tokens.idToken).toBe("id-123");
    const tokenCall = seen.find((c) => c.url.endsWith("/token"));
    expect(tokenCall).toBeDefined();
    const headers = tokenCall?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(
      `Basic ${Buffer.from("dashboard-bff:test-client-secret").toString("base64")}`,
    );
    const body = new URLSearchParams(String(tokenCall?.init.body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("code-9");
    expect(body.get("code_verifier")).toBe("verifier-9");
  });
});

describe("dashboard session minting", () => {
  it("mints a verifiable dashboard-issuer session", async () => {
    vi.stubEnv("DASHBOARD_SESSION_SECRET", "test-dashboard-session-secret-32chars");
    const token = await mintDashboardSession(
      {
        id: "user-1",
        name: "Field User",
        phone: "+919700000001",
        status: "active",
        roles: ["field_visitor"],
        team: null,
      },
      900,
    );
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode("test-dashboard-session-secret-32chars"),
      { issuer: "anita-dashboard" },
    );
    expect(payload.sub).toBe("user-1");
    expect(payload.phone).toBe("+919700000001");
    expect(payload.roles).toEqual(["field_visitor"]);
  });
});
