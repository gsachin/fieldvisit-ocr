import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookiesGet = vi.fn();

describe("BFF api actor forwarding (MW-13)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.resetModules();
    cookiesGet.mockReset();
    vi.doMock("next/headers", () => ({
      cookies: async () => ({ get: cookiesGet }),
    }));
    vi.stubEnv("API_BASE_URL", "http://api.test");
    vi.stubEnv("SERVICE_API_KEY", "service-key");
    vi.stubEnv("WORKLOAD_IDENTITY_SECRET", "test-workload-secret-at-least-32-bytes");
    vi.stubEnv("BFF_IDENTITY_MODE", "workload_identity");
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.doUnmock("next/headers");
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("forwards actor headers on attachment and service-report downloads", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response("ok", { status: 200 }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const api = await import("./api");

    await api.fetchAttachmentContent("att-1", "+919700000001");
    await api.fetchServiceReportFile(
      "/v1/tickets/t-1/service-report/pdf",
      "+919700000001",
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const call of fetchMock.mock.calls) {
      const url = String(call[0]);
      const init = call[1] as RequestInit;
      const headers = init.headers as Record<string, string>;
      expect(url.startsWith("http://api.test/")).toBe(true);
      expect(headers.Authorization).toMatch(/^Bearer /);
      expect(headers["X-Actor-Id"]).toBe("+919700000001");
      expect(headers["X-Actor-Phone"]).toBe("+919700000001");
      expect(headers["X-Service-Key"]).toBeUndefined();
    }
  });

  it("service_key fallback mode sends the actor phone and no bearer", async () => {
    vi.stubEnv("BFF_IDENTITY_MODE", "service_key");
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response("ok", { status: 200 }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const api = await import("./api");

    await api.fetchAttachmentContent("att-1", "+919876543210");

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Service-Key"]).toBe("service-key");
    expect(headers["X-Actor-Phone"]).toBe("+919876543210");
    expect(headers.Authorization).toBeUndefined();
  });

  it("maps session and role failures to plain-language messages", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "SESSION_INVALID",
            detail: "The session token is invalid or expired.",
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "FORBIDDEN",
            detail: "The actor account is not active.",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      );
    global.fetch = fetchMock as unknown as typeof fetch;
    const api = await import("./api");

    await expect(
      api.apiGet("/v1/tickets", "+919700000001"),
    ).rejects.toMatchObject({
      status: 401,
      code: "SESSION_INVALID",
      message:
        "Your session has expired or could not be verified. Sign in again to continue.",
    });
    await expect(
      api.apiGet("/v1/tickets", "+919700000001"),
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      message: "Your account is no longer active. Contact an administrator.",
    });
  });

  it("preserves backend request IDs and allowed actions on ApiError", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: "STALE_CHANGE_REQUEST",
          detail: "This centre has changed since the request was created.",
          request_id: "req-abc-123",
          allowed_actions: ["view_centre", "create_update_request"],
        }),
        {
          status: 409,
          headers: {
            "Content-Type": "application/problem+json",
            "X-Request-ID": "req-abc-123",
          },
        },
      ),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const api = await import("./api");
    await expect(
      api.apiPost("/v1/change-requests/r-1/decision", {}, "+919700000001"),
    ).rejects.toMatchObject({
      status: 409,
      code: "STALE_CHANGE_REQUEST",
      requestId: "req-abc-123",
      allowedActions: ["view_centre", "create_update_request"],
    });
  });

  it("keeps structured problem extensions such as stale count details", async () => {
    const stale = {
      snapshot_at: "2026-12-01T10:00:00Z",
      stale_lines: [{ line_id: "a", counted: true }],
      movements: [],
      cleared_counted_line_count: 1,
      cleared_counted_line_ids: ["a"],
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: "COUNT_STOCK_CHANGED",
          detail: "Stock changed at this location since the count snapshot.",
          fields: [{ field: "stale_lines", message: "raw" }],
          stale,
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const api = await import("./api");

    await expect(
      api.apiPost("/v1/inventory/counts/c-1/submit", {}, "+919700000001"),
    ).rejects.toMatchObject({
      status: 409,
      code: "COUNT_STOCK_CHANGED",
      extra: { stale },
    });
  });
});
