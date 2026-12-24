/**
 * G10 / MDA-017..019, MDA-027, MDA-296: model review server action keeps
 * errors in state, validates link/reject/decision, sends idempotency keys,
 * builds a signed outcome token from the API response and redirects back to
 * the validated queue context (tabs/order/search/trail).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  decodeReviewTrail,
  type ModelReviewState,
} from "@/lib/model-review";
import { verifyReviewFeedback } from "@/lib/review-feedback";
import { reviewModelAction } from "./actions";

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");
const ORIGINAL_JWT = process.env.JWT_SECRET;

const baseEquipment = {
  id: "eq-1",
  centre_id: "centre-1",
  centre_name: "Shree Diagnostics",
  make: "Anita",
  model_id: null,
  model_name: null,
  model_code: null,
  model_text: "ANITA UNKNOWN 500",
  serial_number: "ANITA-1",
  asset_ref: "AST-99",
  status: "active",
  install_date: null,
  warranty_until: null,
  nameplate_attachment_id: null,
  model_review_state: "approved",
  model_review_note: null,
  model_reviewed_by: "user-1",
  model_reviewed_by_name: "Meera Joshi",
  model_reviewed_at: "2026-12-24T06:00:00Z",
  created_by: "user-9",
  created_by_name: "Field Engineer",
  created_at: "2026-12-01T10:15:00Z",
};

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

beforeEach(() => {
  process.env.JWT_SECRET = "g10-actions-test-secret";
  mocks.apiPost.mockReset();
  mocks.redirect.mockReset();
  mocks.revalidatePath.mockReset();
  mocks.apiPost.mockResolvedValue(baseEquipment);
});

afterEach(() => {
  if (ORIGINAL_JWT === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = ORIGINAL_JWT;
});

describe("reviewModelAction G10", () => {
  it("returns field errors for missing decision, link model or reject note without calling the API", async () => {
    const missingDecision = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({ equipmentId: "eq-1" }),
    );
    expect(missingDecision.fieldErrors.decision).toContain(
      "Choose a review decision",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();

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

    mocks.apiPost.mockRejectedValueOnce(new Error("socket hang up: secret"));
    const generic = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "approve_text",
        idempotencyKey: "key-3",
      }),
    );
    expect(generic.error).toContain("could not be saved");
    expect(generic.error).not.toContain("secret");
  });

  it("links a model, signs the trusted outcome and redirects with tab/order/search/trail context", async () => {
    mocks.apiPost.mockResolvedValueOnce({
      ...baseEquipment,
      model_id: "m1",
      model_name: "Anita CT 64",
      model_code: "ANITA-CT-64",
      model_text: "Anita CT 64",
    });
    const returnTo = `/equipment/review?q=Anita&tab=approved&order=oldest&trail=${encodeURIComponent(
      Buffer.from(JSON.stringify([CURSOR]), "utf8").toString("base64url"),
    )}`;
    await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "link",
        modelId: "m1",
        note: "Matched nameplate.",
        returnTo,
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
    const url = new URL(target, "http://local");
    expect(url.pathname).toBe("/equipment/review");
    expect(url.hash).toBe("#review-queue");
    expect(url.searchParams.get("q")).toBe("Anita");
    expect(url.searchParams.get("tab")).toBe("approved");
    expect(url.searchParams.get("order")).toBe("oldest");
    expect(decodeReviewTrail(url.searchParams.get("trail"))).toEqual([CURSOR]);
    // Legacy unsigned params are no longer emitted.
    expect(url.searchParams.has("reviewed")).toBe(false);
    expect(url.searchParams.has("equipment_label")).toBe(false);
    const feedback = verifyReviewFeedback(url.searchParams.get("reviewed_token"));
    expect(feedback).toEqual({
      equipmentId: "eq-1",
      decision: "link",
      equipmentLabel: "Anita · Anita CT 64 · SN ANITA-1",
      modelLabel: "Anita CT 64 (ANITA-CT-64)",
      reviewedAt: "2026-12-24T06:00:00Z",
    });
  });

  it("sends no model id for approve/reject, rejects untrusted returnTo and signs reject outcome", async () => {
    await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({
        equipmentId: "eq-1",
        decision: "reject",
        modelId: "m1",
        note: "Not an Anita model.",
        returnTo: "https://evil.test/equipment/review?q=x",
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
    const url = new URL(target, "http://local");
    expect(url.pathname).toBe("/equipment/review");
    expect(url.searchParams.has("q")).toBe(false);
    expect(url.hash).toBe("#review-queue");
    const feedback = verifyReviewFeedback(url.searchParams.get("reviewed_token"));
    expect(feedback?.decision).toBe("reject");
    expect(feedback?.modelLabel).toBe("");
    expect(feedback?.equipmentLabel).toBe("Anita · ANITA UNKNOWN 500 · SN ANITA-1");
  });

  it("returns the same inline error state type for validation failures", async () => {
    const state: ModelReviewState = await reviewModelAction(
      INITIAL_MODEL_REVIEW_STATE,
      formData({ equipmentId: "eq-1", decision: "" }),
    );
    expect(state.fieldErrors.decision).toBeTruthy();
  });
});
