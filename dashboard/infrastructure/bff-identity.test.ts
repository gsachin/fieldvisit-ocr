import { describe, expect, it } from "vitest";

import {
  DEFAULT_BFF_IDENTITY_MODE,
  buildBffIdentityHeaders,
  resolveBffIdentityMode,
} from "./bff-identity";

describe("BFF identity mode (MW-13)", () => {
  it("defaults to workload_identity, including unknown values", () => {
    expect(DEFAULT_BFF_IDENTITY_MODE).toBe("workload_identity");
    expect(resolveBffIdentityMode(undefined)).toBe("workload_identity");
    expect(resolveBffIdentityMode("")).toBe("workload_identity");
    expect(resolveBffIdentityMode("workload_identity")).toBe("workload_identity");
    expect(resolveBffIdentityMode("something-else")).toBe("workload_identity");
  });

  it("treats service_key as an explicit local-dev fallback only", () => {
    expect(resolveBffIdentityMode("service_key")).toBe("service_key");
  });

  it("workload mode forwards the workload bearer plus both actor headers", () => {
    const headers = buildBffIdentityHeaders({
      mode: "workload_identity",
      actorId: "+919700000001",
      workloadToken: "workload-token",
      serviceKey: "should-not-be-used",
      idpToken: "idp-token",
    });
    expect(headers.Authorization).toBe("Bearer workload-token");
    expect(headers["X-Actor-Id"]).toBe("+919700000001");
    expect(headers["X-Actor-Phone"]).toBe("+919700000001");
    expect(headers["X-User-Token"]).toBe("idp-token");
    expect(headers["X-Service-Key"]).toBeUndefined();
  });

  it("service_key mode forwards the actor phone and never a bearer", () => {
    const headers = buildBffIdentityHeaders({
      mode: "service_key",
      actorId: "+919700000001",
      serviceKey: "local-key",
      workloadToken: "should-not-be-used",
    });
    expect(headers["X-Service-Key"]).toBe("local-key");
    expect(headers["X-Actor-Phone"]).toBe("+919700000001");
    expect(headers.Authorization).toBeUndefined();
  });

  it("never invents an actor header when none was supplied", () => {
    const headers = buildBffIdentityHeaders({
      mode: "workload_identity",
      workloadToken: "workload-token",
    });
    expect(headers["X-Actor-Id"]).toBeUndefined();
    expect(headers["X-Actor-Phone"]).toBeUndefined();
  });
});
