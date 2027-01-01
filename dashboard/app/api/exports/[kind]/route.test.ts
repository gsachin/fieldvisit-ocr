import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status: number;
    code: string;
    constructor(message: string, status = 500, code = "API_ERROR") {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return {
    MockApiError,
    fetchBinaryFile: vi.fn(),
    getSession: vi.fn(),
    hasRole: vi.fn(),
  };
});

vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  fetchBinaryFile: (...args: unknown[]) => mocks.fetchBinaryFile(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  AUTHENTICATED_ROLES: [
    "field_visitor",
    "reporting_manager",
    "master_data_admin",
    "inventory_user",
    "website_admin",
    "system_admin",
    "accounts",
  ],
  REPORT_VIEW_ROLES: [
    "reporting_manager",
    "master_data_admin",
    "system_admin",
    "inventory_user",
  ],
  getSession: () => mocks.getSession(),
  hasRole: (...args: unknown[]) => mocks.hasRole(...args),
}));

import { GET } from "./route";

beforeEach(() => {
  mocks.fetchBinaryFile.mockReset();
  mocks.getSession.mockReset();
  mocks.hasRole.mockReset();
});

describe("report export proxy (G13/RM-084)", () => {
  it("rejects unauthenticated, non-report-role and unknown-kind requests", async () => {
    mocks.getSession.mockResolvedValueOnce(null);
    const unauth = await GET(new Request("http://local/api/exports/visits"), {
      params: Promise.resolve({ kind: "visits" }),
    });
    expect(unauth.status).toBe(401);

    mocks.getSession.mockResolvedValueOnce({
      phone: "+919700000001",
      roles: ["field_visitor"],
    });
    mocks.hasRole.mockReturnValueOnce(false);
    const forbidden = await GET(new Request("http://local/api/exports/visits"), {
      params: Promise.resolve({ kind: "visits" }),
    });
    expect(forbidden.status).toBe(403);

    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["reporting_manager"],
    });
    mocks.hasRole.mockReturnValueOnce(true);
    const missing = await GET(new Request("http://local/api/exports/other"), {
      params: Promise.resolve({ kind: "other" }),
    });
    expect(missing.status).toBe(404);
    expect(mocks.fetchBinaryFile).not.toHaveBeenCalled();
  });

  it("forwards only allow-listed filters and exposes truncation/cap headers", async () => {
    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["reporting_manager"],
    });
    mocks.hasRole.mockReturnValue(true);
    mocks.fetchBinaryFile.mockResolvedValueOnce(
      new Response("ticket_code\nTKT-1\n", {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": 'attachment; filename="visits-all-all.csv"',
          "x-export-truncated": "true",
          "x-export-row-cap": "1",
          "x-export-row-count": "1",
          "x-export-scope": "managed_team",
          "x-export-scope-label": "Your records, managed tickets and team visits",
        },
      }),
    );
    const response = await GET(
      new Request(
        "http://local/api/exports/visits?status=completed&tab=visits&ignored=1&format=csv",
      ),
      { params: Promise.resolve({ kind: "visits" }) },
    );
    expect(mocks.fetchBinaryFile).toHaveBeenCalledWith(
      "/v1/exports/visits?status=completed&format=csv",
      "+919812345678",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-export-truncated")).toBe("true");
    expect(response.headers.get("x-export-row-cap")).toBe("1");
    expect(response.headers.get("x-export-row-count")).toBe("1");
    expect(response.headers.get("x-export-scope")).toBe("managed_team");
    expect(response.headers.get("x-export-scope-label")).toBe(
      "Your records, managed tickets and team visits",
    );
    expect(response.headers.get("content-disposition")).toContain(
      "visits-all-all.csv",
    );
    expect(await response.text()).toBe("ticket_code\nTKT-1\n");
  });

  it("allows any authenticated role to export teams with team filters", async () => {
    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["field_visitor"],
    });
    mocks.hasRole.mockReturnValueOnce(true);
    mocks.fetchBinaryFile.mockResolvedValueOnce(
      new Response("team_name\nNorth Zone\n", {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": 'attachment; filename="teams.csv"',
          "x-export-scope": "all",
          "x-export-scope-label": "All teams",
        },
      }),
    );
    const response = await GET(
      new Request(
        "http://local/api/exports/teams?warning=no_manager&sort=team_name&order=asc&format=json&status=completed",
      ),
      { params: Promise.resolve({ kind: "teams" }) },
    );
    expect(response.status).toBe(200);
    expect(mocks.fetchBinaryFile).toHaveBeenCalledWith(
      "/v1/exports/teams?status=completed&warning=no_manager&sort=team_name&order=asc&format=json",
      "+919812345678",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-export-scope")).toBe("all");
  });

  it("forwards JSON preview and preserves upstream validation errors", async () => {
    mocks.getSession.mockResolvedValue({
      phone: "+919812345678",
      roles: ["master_data_admin"],
    });
    mocks.hasRole.mockReturnValue(true);
    mocks.fetchBinaryFile.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [], row_count: 0 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const preview = await GET(
      new Request(
        "http://local/api/exports/materials?format=json&transaction_type=used",
      ),
      { params: Promise.resolve({ kind: "materials" }) },
    );
    expect(mocks.fetchBinaryFile).toHaveBeenCalledWith(
      "/v1/exports/materials?transaction_type=used&format=json",
      "+919812345678",
    );
    expect(preview.headers.get("content-type")).toBe("application/json");

    mocks.fetchBinaryFile.mockRejectedValueOnce(
      new mocks.MockApiError("From date must be on or before To date.", 422, "VALIDATION_FAILED"),
    );
    const invalid = await GET(
      new Request(
        "http://local/api/exports/visits?date_from=2026-12-10&date_to=2026-12-01",
      ),
      { params: Promise.resolve({ kind: "visits" }) },
    );
    expect(invalid.status).toBe(422);
    expect(await invalid.text()).toContain("on or before");
    expect(invalid.headers.get("cache-control")).toBe("private, no-store");
  });
});
