/**
 * Batch 43 / RM-011 (MP-07): ticket decision reason enforcement in the
 * dashboard action. Reject and return require a non-blank note before any
 * backend call; approve keeps the note optional.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiPatch: vi.fn(),
  apiPost: vi.fn(),
  apiUploadForm: vi.fn(),
  requireRole: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;

    constructor(message: string, status = 500, code = "UNKNOWN") {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
  apiUploadForm: (...args: unknown[]) => mocks.apiUploadForm(...args),
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { decideTicketAction } from "@/app/(app)/tickets/[id]/actions";

function decisionForm(extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("ticketId", "ticket-1");
  form.set("decision", "reject");
  form.set("comment", "");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

async function captureRedirect(
  run: () => Promise<unknown>,
): Promise<string> {
  let target = "";
  vi.mocked(redirect).mockImplementation((url: string) => {
    target = url;
    throw new Error("NEXT_REDIRECT");
  });
  await expect(run()).rejects.toThrow("NEXT_REDIRECT");
  return target;
}

beforeEach(() => {
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    phone: "+919876543210",
    roles: ["reporting_manager"],
  });
  mocks.apiPost.mockReset();
  mocks.apiPost.mockResolvedValue({ id: "ticket-1", status: "rejected" });
  mocks.apiPatch.mockReset();
  mocks.apiUploadForm.mockReset();
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(redirect).mockReset();
});

describe("decideTicketAction", () => {
  it("guards the action with the ticket approver role set", async () => {
    await captureRedirect(() =>
      decideTicketAction(
        decisionForm({ decision: "approve", comment: "" }),
      ),
    );
    expect(mocks.requireRole).toHaveBeenCalledWith([
      "reporting_manager",
      "system_admin",
    ]);
  });

  it("blocks a blank reject before calling the backend", async () => {
    const target = await captureRedirect(() =>
      decideTicketAction(decisionForm({ decision: "reject", comment: "   " })),
    );
    expect(target).toBe(
      "/tickets/ticket-1?error=Add%20a%20note%20explaining%20why%20the%20ticket%20is%20rejected.",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("blocks a blank return before calling the backend", async () => {
    const target = await captureRedirect(() =>
      decideTicketAction(decisionForm({ decision: "return", comment: "" })),
    );
    expect(target).toBe(
      "/tickets/ticket-1?error=Add%20a%20note%20explaining%20what%20needs%20correction.",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("sends the reject note with an idempotency key and redirects to the decided tab", async () => {
    const target = await captureRedirect(() =>
      decideTicketAction(
        decisionForm({
          decision: "reject",
          comment: "Duplicate visit request.",
        }),
      ),
    );
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, body, phone, idempotencyKey] =
      mocks.apiPost.mock.calls[0] as [
        string,
        Record<string, unknown>,
        string,
        string,
      ];
    expect(path).toBe("/v1/tickets/ticket-1/decision");
    expect(body).toEqual({
      decision: "reject",
      comment: "Duplicate visit request.",
      reviewer_phone: "+919876543210",
    });
    expect(phone).toBe("+919876543210");
    expect(typeof idempotencyKey).toBe("string");
    expect(idempotencyKey.length).toBeGreaterThan(10);
    expect(revalidatePath).toHaveBeenCalledWith("/tickets");
    expect(revalidatePath).toHaveBeenCalledWith("/tickets/ticket-1");
    expect(target).toBe("/tickets?decided=reject");
  });

  it("still allows an approve with no note", async () => {
    const target = await captureRedirect(() =>
      decideTicketAction(decisionForm({ decision: "approve", comment: "" })),
    );
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    expect(mocks.apiPost.mock.calls[0]?.[1]).toEqual({
      decision: "approve",
      comment: null,
      reviewer_phone: "+919876543210",
    });
    expect(target).toBe("/tickets?decided=approve");
  });
});
