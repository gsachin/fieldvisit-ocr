/**
 * G09 / RM-005, RM-020: decideAction maps backend errors safely (request ID,
 * field errors, recovery hints), validates notes locally and preserves the
 * idempotency key.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status = 422;
    code: string;
    fields: { field: string; message: string }[];
    extra: Record<string, unknown>;
    requestId: string | null;
    allowedActions: string[];
    constructor(
      message: string,
      code: string,
      fields: { field: string; message: string }[] = [],
      extra: Record<string, unknown> = {},
      requestId: string | null = null,
      allowedActions: string[] = [],
    ) {
      super(message);
      this.code = code;
      this.fields = fields;
      this.extra = extra;
      this.requestId = requestId;
      this.allowedActions = allowedActions;
    }
  }
  return {
    MockApiError,
    apiPost: vi.fn(),
    redirect: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/infrastructure/auth", () => ({
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Approver",
    phone: "+919700000001",
    roles: ["reporting_manager"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import { decideAction } from "@/app/(app)/queue/[id]/actions";
import { INITIAL_DECISION_STATE } from "@/lib/queue";

const REQUEST_ID = "11111111-2222-3333-4444-555555555555";

function form(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("requestId", REQUEST_ID);
  data.set("decision", "approve");
  data.set("comment", "Checked against evidence");
  data.set("returnTo", "/queue?status=pending&order=oldest");
  data.set("idempotencyKey", "key-1");
  for (const [key, value] of Object.entries(overrides)) data.set(key, value);
  return data;
}

describe("G09 decideAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("requires a note for return/reject and caps reviewer notes at 2000 chars", async () => {
    const noNote = await decideAction(
      INITIAL_DECISION_STATE,
      form({ decision: "reject", comment: "" }),
    );
    expect(noNote.error).toContain("why the request is rejected");
    expect(noNote.fieldErrors.comment).toBeTruthy();
    expect(mocks.apiPost).not.toHaveBeenCalled();

    const longNote = await decideAction(
      INITIAL_DECISION_STATE,
      form({ comment: "x".repeat(2001) }),
    );
    expect(longNote.error).toContain("2000 characters");
    expect(longNote.fieldErrors.comment).toContain("2000");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("maps stale errors with request reference, field errors and recovery actions", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.MockApiError(
        "The centre has changed.",
        "STALE_CHANGE_REQUEST",
        [{ field: "address.pin", message: "This field is required." }],
        {},
        "req-ref-123",
        ["view_centre", "create_update_request"],
      ),
    );
    const state = await decideAction(INITIAL_DECISION_STATE, form());
    expect(state.code).toBe("STALE_CHANGE_REQUEST");
    expect(state.error).toContain("still pending");
    expect(state.error).not.toContain("SQL");
    expect(state.fieldErrors.pin).toBe("This field is required.");
    expect(state.requestId).toBe("req-ref-123");
    expect(state.allowedActions).toEqual(["view_centre", "create_update_request"]);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("lists missing mandatory fields and marks not-saved pending state", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.MockApiError(
        "Mandatory fields are missing.",
        "MANDATORY_FIELDS_MISSING",
        [
          { field: "address.pin", message: "Required" },
          { field: "centre.gstin", message: "Required" },
        ],
      ),
    );
    const state = await decideAction(INITIAL_DECISION_STATE, form());
    expect(state.error).toContain("address.pin");
    expect(state.error).toContain("centre.gstin");
    expect(state.error).toContain("still pending");
    expect(state.fieldErrors.pin).toBe("Required");
  });

  it("returns a safe pending message for network failures", async () => {
    mocks.apiPost.mockRejectedValue(new Error("ECONNRESET"));
    const state = await decideAction(INITIAL_DECISION_STATE, form());
    expect(state.code).toBe("UNKNOWN");
    expect(state.error).toContain("still pending");
    expect(state.error).not.toContain("ECONNRESET");
  });

  it("sends the stable idempotency key and redirects with validated context", async () => {
    mocks.apiPost.mockResolvedValue({ centre_id: "centre-1" });
    await expect(
      decideAction(
        INITIAL_DECISION_STATE,
        form({
          decision: "link_duplicate",
          duplicateCentreId: "centre-existing",
          duplicateAcknowledged: "false",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenCalledWith(
      `/v1/change-requests/${REQUEST_ID}/decision`,
      {
        decision: "link_duplicate",
        comment: "Checked against evidence",
        reviewer_phone: "+919700000001",
        duplicate_centre_id: "centre-existing",
        duplicate_acknowledged: false,
      },
      "+919700000001",
      "key-1",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/queue");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/queue/${REQUEST_ID}`);
    expect(mocks.redirect).toHaveBeenCalledWith(
      `/queue?status=pending&order=oldest&decided=link_duplicate&request=${REQUEST_ID}#queue-result`,
    );
  });
});
