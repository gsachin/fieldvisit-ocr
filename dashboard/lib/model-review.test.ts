import { describe, expect, it } from "vitest";

import {
  buildReviewQueueHref,
  buildReviewSuccessRedirect,
  equipmentReviewLabel,
  formatEquipmentDate,
  modelReviewBannerText,
  modelReviewDecisionConsequence,
  modelReviewErrorState,
  modelReviewStateLabel,
  parseReviewQueueParams,
  sanitizeReviewReturnTo,
  validateModelReviewInput,
} from "./model-review";

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");

describe("G10 model review helpers", () => {
  it("labels decisions with consequences and banners", () => {
    expect(modelReviewDecisionConsequence("link")).toContain(
      "Replaces the printed model text",
    );
    expect(modelReviewDecisionConsequence("approve_text")).toContain(
      "Keeps the free-text model",
    );
    expect(modelReviewDecisionConsequence("reject")).toContain(
      "must correct it",
    );
    expect(modelReviewBannerText("link")).toBe("linked to a catalogue model");
    expect(modelReviewBannerText("approve_text")).toBe("approved as printed");
    expect(modelReviewBannerText("reject")).toBe("rejected");
    expect(modelReviewBannerText("bogus")).toBeNull();
    expect(modelReviewStateLabel("pending")).toBe("Pending review");
    expect(modelReviewStateLabel("approved")).toBe("Approved");
    expect(modelReviewStateLabel("rejected")).toBe("Rejected");
  });

  it("validates link model and reject note", () => {
    expect(validateModelReviewInput({ decision: "link" })).toEqual({
      modelId: "Choose a catalogue model to link.",
    });
    expect(
      validateModelReviewInput({ decision: "link", modelId: "model-1" }),
    ).toEqual({});
    expect(
      validateModelReviewInput({ decision: "approve_text", modelId: "" }),
    ).toEqual({});
    expect(validateModelReviewInput({ decision: "reject" })).toEqual({
      note: "Add a note explaining why the printed model text is rejected.",
    });
    expect(
      validateModelReviewInput({ decision: "reject", note: "Not Anita." }),
    ).toEqual({});
    expect(validateModelReviewInput({ decision: "bogus" })).toEqual({
      decision: "Choose a valid review decision.",
    });
    expect(
      validateModelReviewInput({ decision: "reject", note: "x".repeat(501) }),
    ).toHaveProperty("note");
  });

  it("maps API errors and backend fields into form state", () => {
    expect(
      modelReviewErrorState({ code: "FORBIDDEN", message: "nope" }),
    ).toEqual({
      error: "Your role cannot review equipment models.",
      fieldErrors: {},
    });
    const already = modelReviewErrorState({
      code: "EQUIPMENT_REVIEW_ALREADY_DECIDED",
      message: "Already approved",
    });
    expect(already.error).toContain("no longer pending review");
    const fields = modelReviewErrorState({
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      fields: [
        { field: "model_id", message: "Choose an active model." },
        { field: "note", message: "Note too long." },
      ],
    });
    expect(fields.fieldErrors.modelId).toBe("Choose an active model.");
    expect(fields.fieldErrors.note).toBe("Note too long.");
    expect(fields.error).toBeNull();
  });

  it("parses queue filters, returnTo and redirects preserving context", () => {
    const parsed = parseReviewQueueParams({ q: " Anita ", cursor: CURSOR });
    expect(parsed.filters).toEqual({ q: "Anita", cursor: CURSOR });
    expect(parsed.query).toContain("model_review_state=pending");
    expect(parsed.query).toContain("limit=50");
    expect(parsed.query).toContain("q=Anita");
    expect(parsed.query).toContain(`cursor=${encodeURIComponent(CURSOR)}`);
    expect(parsed.returnTo).toBe(
      `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(parsed.error).toBeNull();

    const badCursor = parseReviewQueueParams({ q: "Anita", cursor: "bad" });
    expect(badCursor.error).toContain("cursor is not valid");
    expect(badCursor.filters.cursor).toBe("");
    expect(badCursor.query).not.toContain("cursor=");
    expect(
      parseReviewQueueParams({}).query,
    ).toBe("model_review_state=pending&limit=50");
    expect(parseReviewQueueParams({}).returnTo).toBe("/equipment/review");
  });

  it("sanitizes returnTo and builds success redirects", () => {
    expect(sanitizeReviewReturnTo("/equipment/review?q=Anita")).toBe(
      "/equipment/review?q=Anita",
    );
    expect(
      sanitizeReviewReturnTo(
        `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}&evil=1`,
      ),
    ).toBe(`/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`);
    expect(sanitizeReviewReturnTo("https://evil.test/equipment/review")).toBe(
      "/equipment/review",
    );
    expect(sanitizeReviewReturnTo("//evil.test")).toBe("/equipment/review");
    expect(sanitizeReviewReturnTo("/queue?status=pending")).toBe(
      "/equipment/review",
    );

    const redirect = buildReviewSuccessRedirect({
      returnTo: `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
      decision: "link",
      equipmentLabel: "Anita · CT 64 · SN 1",
      modelLabel: "Anita CT 64 (ANITA-CT-64)",
    });
    expect(redirect).toContain("/equipment/review?");
    expect(redirect).toContain("q=Anita");
    expect(redirect).toContain("reviewed=link");
    expect(redirect).toContain("equipment_label=Anita");
    expect(redirect).toContain("model_label=Anita+CT+64");
    expect(redirect).toContain("cursor=");
    expect(redirect.endsWith("#review-queue")).toBe(true);
    expect(
      buildReviewSuccessRedirect({
        returnTo: "https://evil.test",
        decision: "approve_text",
      }),
    ).toBe("/equipment/review?reviewed=approve_text#review-queue");
    expect(buildReviewQueueHref({ q: " Anita ", cursor: CURSOR })).toBe(
      `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(buildReviewQueueHref({ q: "Anita", cursor: "bad" })).toBe(
      "/equipment/review?q=Anita",
    );
  });

  it("formats equipment labels and dates", () => {
    expect(
      equipmentReviewLabel({
        make: "Anita",
        model_text: "CT 64",
        model_code: null,
        model_name: null,
        serial_number: "SN-1",
      }),
    ).toBe("Anita · CT 64 · SN SN-1");
    expect(
      equipmentReviewLabel({
        make: null,
        model_text: null,
        model_code: "CT-64",
        model_name: "Anita CT",
        serial_number: null,
      }),
    ).toBe("CT-64");
    expect(
      equipmentReviewLabel({
        make: null,
        model_text: null,
        model_code: null,
        model_name: null,
        serial_number: null,
      }),
    ).toBe("Equipment");
    expect(formatEquipmentDate("2024-04-12")).toContain("2024");
    expect(formatEquipmentDate(null)).toBe("—");
    expect(formatEquipmentDate("not-a-date")).toBe("not-a-date");
  });
});
