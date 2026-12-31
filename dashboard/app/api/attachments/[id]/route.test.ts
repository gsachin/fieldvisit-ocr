import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchAttachmentContent: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(message: string, status = 500, code = "API_ERROR") {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
  fetchAttachmentContent: (...args: unknown[]) =>
    mocks.fetchAttachmentContent(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  ACCOUNTS_ROLES: ["accounts"],
  INTERNAL_ROLES: [
    "reporting_manager",
    "master_data_admin",
    "system_admin",
    "inventory_user",
    "website_admin",
  ],
  getSession: () => mocks.getSession(),
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
}));

import { GET } from "./route";

beforeEach(() => {
  mocks.fetchAttachmentContent.mockReset();
  mocks.getSession.mockReset();
});

function requestContext(id = "att-1") {
  return { params: Promise.resolve({ id }) };
}

describe("attachment content proxy (CQW T5.7 / OQ-2)", () => {
  it("rejects unauthenticated and non-context role requests", async () => {
    mocks.getSession.mockResolvedValueOnce(null);
    const unauth = await GET(new Request("http://local"), requestContext());
    expect(unauth.status).toBe(401);
    expect(mocks.fetchAttachmentContent).not.toHaveBeenCalled();

    mocks.getSession.mockResolvedValueOnce({
      phone: "+919700000001",
      roles: ["field_visitor"],
    });
    const forbidden = await GET(new Request("http://local"), requestContext());
    expect(forbidden.status).toBe(403);
    expect(mocks.fetchAttachmentContent).not.toHaveBeenCalled();
  });

  it("allows accounts to reach the backend quotation-context check", async () => {
    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["accounts"],
    });
    mocks.fetchAttachmentContent.mockResolvedValueOnce(
      new Response("file-bytes", {
        status: 200,
        headers: { "content-type": "application/pdf" },
      }),
    );
    const response = await GET(new Request("http://local"), requestContext());
    expect(response.status).toBe(200);
    expect(mocks.fetchAttachmentContent).toHaveBeenCalledWith(
      "att-1",
      "+919812345678",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("file-bytes");
  });

  it("keeps internal roles working and forwards upstream errors", async () => {
    mocks.getSession.mockResolvedValueOnce({
      phone: "+919812345678",
      roles: ["reporting_manager"],
    });
    mocks.fetchAttachmentContent.mockRejectedValueOnce(new Error("Not found"));
    const response = await GET(new Request("http://local"), requestContext());
    expect(response.status).toBe(404);
    expect(mocks.fetchAttachmentContent).toHaveBeenCalledWith(
      "att-1",
      "+919812345678",
    );
  });
});
