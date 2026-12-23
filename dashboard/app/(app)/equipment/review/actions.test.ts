/**
 * G10 / MDA-017..019: model review server action keeps errors in state,
 * validates link/reject, sends idempotency keys and redirects back to the
 * validated queue context with the equipment label.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status = 422;
    code: string;
    fields: { field: string; message: string }[];
    extra: Record<string, unknown>;
    constructor(
      message: string,
      code: string,
      fields: { field: string; message: string }[] = [],
      extra: Record<string, unknown> = {},
    ) {
      super(message);
      this.code = code;
      this.fields = fields;
      this.extra = extra;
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
  MODEL_REVIEW_ROLES: ["master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["master_data_admin"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  INITIAL_MODEL_REVIEW_STATE,
  type ModelReviewState,
} from "@/lib/model-review";
import { reviewModelAction } from "./actions";

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  mocks.redirect.mockReset();
  mocks.revalidatePath.mockReset();
  mocks.apiPost.mockResolvedValue({ id: "eq-1" });
});

describe("reviewModelAction G10", () => {
  it("returns field errors for missing link model or reject note without calling the API", async () => {
    const missingModel = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({ equipmentId: "eq-1", decision: "link" }),
    );
    expect(missingModel.fieldErrors.modelId).toBe(
      "Choose a catalogue model to link.",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();

    const missingNote = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({ equipmentId: "eq-1", decision: "reject", modelId: "m1" }),
    );
    expect(missingNote.fieldErrors.note).toContain("Add a note");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("returns a state error when the equipment id is missing", async () => {
    const result = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({ decision: "approve_text" }),
    );
    expect(result.error).toContain("equipment was not valid");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("maps API errors and backend fields into inline state without redirecting", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError("Validation failed", "VALIDATION_FAILED", [
        { field: "model_id", message: "Choose an active model." },
      ]),
    );
    const result = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "link",
        modelId: "inactive",
        idempotencyKey: "key-1",
      }),
    );
    expect(result.fieldErrors.modelId).toBe("Choose an active model.");
    expect(result.error).toBeNull();
    expect(mocks.redirect).not.toHaveBeenCalled();

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "Already approved; only pending can be decided.",
        "EQUIPMENT_REVIEW_ALREADY_DECIDED",
      ),
    );
    const conflict = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "approve_text",
        idempotencyKey: "key-2",
      }),
    );
    expect(conflict.error).toContain("no longer pending review");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("links a model, sends the idempotency key and redirects with queue context", async () => {
    const returnTo = `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`;
    await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "link",
        modelId: "m1",
        note: "Matched nameplate.",
        returnTo,
        equipmentLabel: "Anita · CT 64 · SN ANITA-1",
        modelLabel: "Anita CT 64 (ANITA-CT-64)",
        idempotencyKey: "key-link",
      }),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/equipment/eq-1/model-review",
      {
        decision: "link",
        model_id: "m1",
        note: "Matched nameplate.",
      },
      "+919812345678",
      "key-link",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/equipment/review");
    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    const target = String(mocks.redirect.mock.calls[0][0]);
    expect(target).toContain("/equipment/review?");
    expect(target).toContain("q=Anita");
    expect(target).toContain("reviewed=link");
    expect(target).toContain("equipment_label=Anita");
    expect(target).toContain("model_label=Anita+CT+64");
    expect(target).toContain("cursor=");
    expect(target.endsWith("#review-queue")).toBe(true);
  });

  it("sends no model id for approve/reject and rejects untrusted returnTo", async () => {
    await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "reject",
        modelId: "m1",
        note: "Not an Anita model.",
        returnTo: "https://evil.test/equipment/review?q=x",
        equipmentLabel: "Anita · CT 64",
        idempotencyKey: "key-reject",
      }),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/equipment/eq-1/model-review",
      { decision: "reject", model_id: null, note: "Not an Anita model." },
      "+919812345678",
      "key-reject",
    );
    const target = String(mocks.redirect.mock.calls[0][0]);
    expect(target).not.toContain("evil.test");
    expect(target).toContain("reviewed=reject");
    expect(target).toContain("equipment_label=Anita");
    expect(target.endsWith("#review-queue")).toBe(true);
  });
});
