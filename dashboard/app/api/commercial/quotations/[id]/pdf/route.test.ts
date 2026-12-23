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
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  getSession: () => mocks.getSession(),
  hasRole: (...args: unknown[]) => mocks.hasRole(...args),
}));

import { GET } from "./route";

beforeEach(() => {
  mocks.fetchBinaryFile.mockReset();
  mocks.getSession.mockReset();
  mocks.hasRole.mockReset();
});

describe("quotation PDF proxy (G12/MDA-119)", () => {
  it("rejects unauthenticated and non-approver requests", async () => {
    mocks.getSession.mockResolvedValueOnce(null);
    const unauth = await GET(new Request("http://local"), {
      params: Promise.resolve({ id: "q-1" }),
    });
    expect(unauth.status).toBe(401);
    expect(mocks.fetchBinaryFile).not.toHaveBeenCalled();

    mocks.getSession.mockResolvedValueOnce({
      phone: "+919700000001",
      roles: ["field_visitor"],
    });
    mocks.hasRole.mockReturnValueOnce(false);
    const forbidden = await GET(new Request("http://local"), {
      params: Promise.resolve({ id: "q-1" }),
    });
    expect(forbidden.status).toBe(403);
    expect(mocks.fetchBinaryFile).not.toHaveBeenCalled();
  });

  it("streams the PDF with private/no-store/nosniff headers and forwards the actor", async () => {
    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["reporting_manager"],
    });
    mocks.hasRole.mockReturnValueOnce(true);
    mocks.fetchBinaryFile.mockResolvedValueOnce(
      new Response("pdf-bytes", {
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-disposition": 'attachment; filename="Q-2026-001.pdf"',
        },
      }),
    );
    const response = await GET(new Request("http://local"), {
      params: Promise.resolve({ id: "q-1" }),
    });
    expect(mocks.fetchBinaryFile).toHaveBeenCalledWith(
      "/v1/quotations/q-1/pdf",
      "+919812345678",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain(
      "Q-2026-001.pdf",
    );
    expect(await response.text()).toBe("pdf-bytes");
  });

  it("preserves upstream API errors", async () => {
    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["master_data_admin"],
    });
    mocks.hasRole.mockReturnValueOnce(true);
    mocks.fetchBinaryFile.mockRejectedValueOnce(
      new mocks.MockApiError("The quotation PDF is not ready yet.", 409, "PDF_NOT_READY"),
    );
    const response = await GET(new Request("http://local"), {
      params: Promise.resolve({ id: "q-1" }),
    });
    expect(response.status).toBe(409);
    expect(await response.text()).toContain("not ready");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
