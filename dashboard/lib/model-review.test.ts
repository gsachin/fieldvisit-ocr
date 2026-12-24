import { describe, expect, it } from "vitest";

import type { Equipment, Model } from "../domain/types";
import {
  buildReviewQueueHref,
  buildReviewSuccessRedirect,
  decodeReviewTrail,
  defaultReviewOrder,
  equipmentCentreLabel,
  equipmentReviewLabel,
  filterModelOptions,
  formatEquipmentDate,
  groupModelsByBrand,
  isReviewStale,
  modelOptionLabel,
  modelReviewBannerText,
  modelReviewDecisionConsequence,
  modelReviewErrorState,
  modelReviewStateLabel,
  obviousModelMatch,
  parseReviewQueueParams,
  reviewPageSummary,
  reviewPendingAgeHours,
  reviewPendingCue,
  reviewStatusTone,
  reviewTabCounts,
  sanitizeReviewReturnTo,
  validateModelReviewInput,
} from "./model-review";

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");
const NEXT_CURSOR = Buffer.from(
  "2026-11-30T10:00:00+00:00|22222222-2222-4222-8222-222222222222",
).toString("base64url");

const models: Model[] = [
  {
    id: "m1",
    product_code: "ANITA-CT-64",
    name: "Anita CT 64",
    brand: "Anita",
    family: "CT",
    active: true,
    public_description: null,
    website_published: true,
  },
  {
    id: "m2",
    product_code: "SIEMENS-MR-1",
    name: "Siemens MR 1",
    brand: "Siemens",
    family: "MRI",
    active: true,
    public_description: null,
    website_published: false,
  },
  {
    id: "m3",
    product_code: "INACTIVE",
    name: "Inactive model",
    brand: "Anita",
    family: "CT",
    active: false,
    public_description: null,
    website_published: false,
  },
];

function equipment(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "eq-1",
    centre_id: "centre-1",
    centre_name: "Shree Diagnostics",
    make: "Anita",
    model_id: null,
    model_name: null,
    model_code: null,
    model_text: "ANITA UNKNOWN 500",
    serial_number: "SN-1",
    asset_ref: null,
    status: "active",
    install_date: null,
    warranty_until: null,
    nameplate_attachment_id: null,
    model_review_state: "pending",
    model_review_note: null,
    model_reviewed_by: null,
    model_reviewed_by_name: null,
    model_reviewed_at: null,
    created_by: null,
    created_by_name: null,
    created_at: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

describe("G10 model review helpers", () => {
  it("labels decisions with consequences, banners and status tones", () => {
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
    expect(reviewStatusTone("approved")).toBe("approved");
    expect(reviewStatusTone("rejected")).toBe("rejected");
    expect(reviewStatusTone("pending")).toBe("pending");
    expect(reviewStatusTone("not_required")).toBe("neutral");
  });

  it("requires an explicit decision before validating link/reject details", () => {
    expect(validateModelReviewInput({ decision: "" })).toEqual({
      decision: "Choose a review decision before submitting.",
    });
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

  it("parses tab, order, search, cursor trail and selected equipment", () => {
    const parsed = parseReviewQueueParams({
      q: " Anita ",
      cursor: CURSOR,
      equipment: "eq-2",
    });
    expect(parsed.filters).toMatchObject({
      q: "Anita",
      tab: "pending",
      order: "oldest",
      trail: [CURSOR],
      cursor: CURSOR,
      selected: "eq-2",
    });
    expect(parsed.query).toBe(
      `limit=50&q=Anita&model_review_state=pending&order=oldest&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(parsed.page).toBe(2);
    expect(parsed.error).toBeNull();
    const returnParams = new URLSearchParams(
      parsed.returnTo.split("?")[1] ?? "",
    );
    expect(decodeReviewTrail(returnParams.get("trail"))).toEqual([CURSOR]);
    expect(returnParams.has("equipment")).toBe(false);

    const approved = parseReviewQueueParams({ tab: "approved" });
    expect(approved.filters.order).toBe("newest");
    expect(approved.query).toContain("model_review_state=approved");
    expect(approved.query).toContain("order=newest");
    expect(approved.returnTo).toBe("/equipment/review?tab=approved");

    const all = parseReviewQueueParams({ tab: "all" });
    expect(all.query).not.toContain("model_review_state=");
    expect(all.query).toContain("order=newest");

    expect(defaultReviewOrder("pending")).toBe("oldest");
    expect(defaultReviewOrder("approved")).toBe("newest");

    const badOrder = parseReviewQueueParams({ order: "sideways" });
    expect(badOrder.error).toContain("sort order is not valid");
    expect(badOrder.filters.order).toBe("oldest");

    const badCursor = parseReviewQueueParams({ q: "Anita", cursor: "bad" });
    expect(badCursor.error).toContain("cursor is not valid");
    expect(badCursor.filters.trail).toEqual([]);
    expect(badCursor.query).not.toContain("cursor=");
    expect(badCursor.query).toContain("q=Anita");

    const tamperedTrail = parseReviewQueueParams({
      trail: Buffer.from(JSON.stringify(["not-a-cursor"]), "utf8").toString(
        "base64url",
      ),
    });
    expect(tamperedTrail.error).toContain("cursor is not valid");
    expect(tamperedTrail.filters.trail).toEqual([]);

    expect(parseReviewQueueParams({ equipment: "bad value!" }).filters.selected).toBe(
      "",
    );
  });

  it("builds canonical queue links and sanitises returnTo context", () => {
    expect(buildReviewQueueHref({})).toBe("/equipment/review");
    expect(buildReviewQueueHref({ q: " Anita ", cursor: CURSOR })).toBe(
      `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(
      buildReviewQueueHref({ q: "Anita", tab: "pending", order: "newest" }),
    ).toBe("/equipment/review?q=Anita&order=newest");
    expect(
      buildReviewQueueHref({ tab: "approved", order: "oldest" }),
    ).toBe("/equipment/review?tab=approved&order=oldest");
    expect(
      buildReviewQueueHref({ tab: "approved", order: "newest" }),
    ).toBe("/equipment/review?tab=approved");
    const trailHref = buildReviewQueueHref({
      tab: "all",
      trail: [CURSOR, NEXT_CURSOR],
      equipment: "eq-2",
    });
    const trailParams = new URLSearchParams(trailHref.split("?")[1] ?? "");
    expect(decodeReviewTrail(trailParams.get("trail"))).toEqual([
      CURSOR,
      NEXT_CURSOR,
    ]);
    expect(trailParams.get("equipment")).toBe("eq-2");

    expect(sanitizeReviewReturnTo("/equipment/review?q=Anita")).toBe(
      "/equipment/review?q=Anita",
    );
    const sanitizedTrail = sanitizeReviewReturnTo(
      `/equipment/review?q=Anita&tab=approved&cursor=${encodeURIComponent(
        CURSOR,
      )}&reviewed_token=evil&equipment=eq-1`,
    );
    const sanitizedUrl = new URL(sanitizedTrail, "http://local");
    expect(sanitizedUrl.searchParams.get("tab")).toBe("approved");
    expect(sanitizedUrl.searchParams.get("q")).toBe("Anita");
    expect(sanitizedUrl.searchParams.has("reviewed_token")).toBe(false);
    expect(sanitizedUrl.searchParams.has("equipment")).toBe(false);
    expect(
      decodeReviewTrail(sanitizedUrl.searchParams.get("trail")),
    ).toEqual([CURSOR]);
    expect(sanitizeReviewReturnTo("https://evil.test/equipment/review")).toBe(
      "/equipment/review",
    );
    expect(sanitizeReviewReturnTo("//evil.test")).toBe("/equipment/review");
    expect(sanitizeReviewReturnTo("/queue?status=pending")).toBe(
      "/equipment/review",
    );

    const redirect = buildReviewSuccessRedirect({
      returnTo: "/equipment/review?q=Anita&tab=approved",
      token: "signed-token",
    });
    expect(redirect).toContain("q=Anita");
    expect(redirect).toContain("tab=approved");
    expect(redirect).toContain("reviewed_token=signed-token");
    expect(redirect.endsWith("#review-queue")).toBe(true);
    expect(
      buildReviewSuccessRedirect({
        returnTo: "https://evil.test",
        token: "signed-token",
      }),
    ).toBe("/equipment/review?reviewed_token=signed-token#review-queue");
  });

  it("summarises paging, tab counts and backlog", () => {
    expect(reviewPageSummary(1, 2, 2)).toBe(
      "Page 1 of 1 · showing 1–2 of 2 equipment records",
    );
    expect(reviewPageSummary(2, 1, 51)).toBe(
      "Page 2 of 2 · showing 51–51 of 51 equipment records",
    );
    expect(reviewPageSummary(1, 0, 0)).toBe("0 equipment records");
    expect(reviewPageSummary(1, 50, null)).toBe(
      "Page 1 · showing 1–50",
    );

    expect(
      reviewTabCounts({
        pending: 12,
        approved: 3,
        rejected: 1,
        not_required: 4,
      }),
    ).toEqual({ pending: 12, approved: 3, rejected: 1, all: 20 });
    expect(reviewTabCounts(undefined)).toEqual({
      pending: null,
      approved: null,
      rejected: null,
      all: null,
    });
  });

  it("highlights pending equipment stale after 48 hours", () => {
    const now = Date.parse("2026-12-03T12:00:00Z");
    const old = equipment({ created_at: "2026-12-01T10:00:00Z" });
    expect(reviewPendingAgeHours(old.created_at, now)).toBeCloseTo(50, 1);
    expect(isReviewStale(old, now)).toBe(true);
    expect(reviewPendingCue(old, now)).toBe("Pending 2d (over 48h)");

    const fresh = equipment({ created_at: "2026-12-03T09:00:00Z" });
    expect(isReviewStale(fresh, now)).toBe(false);
    expect(reviewPendingCue(fresh, now)).toBe("Pending 3h");

    const approved = equipment({
      model_review_state: "approved",
      created_at: "2026-11-20T10:00:00Z",
    });
    expect(isReviewStale(approved, now)).toBe(false);
    expect(reviewPendingCue(approved, now)).toBeNull();
  });

  it("filters, groups and suggests model picker options", () => {
    const anitaOnly = filterModelOptions(models, { make: "Anita" });
    expect(anitaOnly.brandFiltered).toBe(true);
    expect(anitaOnly.models.map((model) => model.id)).toEqual(["m1"]);
    expect(anitaOnly.poolCount).toBe(1);

    const allBrands = filterModelOptions(models, {
      make: "Anita",
      showAllBrands: true,
      query: "siemens",
    });
    expect(allBrands.brandFiltered).toBe(false);
    expect(allBrands.models.map((model) => model.id)).toEqual(["m2"]);

    const noneBrand = filterModelOptions(models, { make: "Unknown" });
    expect(noneBrand.brandFiltered).toBe(false);
    expect(noneBrand.models.map((model) => model.id)).toEqual(["m1", "m2"]);

    expect(groupModelsByBrand(models.filter((m) => m.active))).toEqual([
      { brand: "Anita", models: [models[0]] },
      { brand: "Siemens", models: [models[1]] },
    ]);
    expect(modelOptionLabel(models[0])).toBe("Anita CT 64 (ANITA-CT-64)");

    expect(
      obviousModelMatch(models, equipment({ model_text: "Anita CT 64" }))?.id,
    ).toBe("m1");
    expect(
      obviousModelMatch(models, equipment({ model_text: "anita-ct-64" }))?.id,
    ).toBe("m1");
    expect(
      obviousModelMatch(
        models,
        equipment({ make: "Siemens", model_text: "UNKNOWN" }),
      )?.id,
    ).toBe("m2");
    expect(
      obviousModelMatch(
        [...models, { ...models[0], id: "m4", product_code: "ANITA-CT-128" }],
        equipment({ make: "Anita", model_text: "UNKNOWN" }),
      ),
    ).toBeNull();
  });

  it("formats equipment labels, centre fallback and dates", () => {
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
    expect(equipmentCentreLabel(equipment())).toBe("Shree Diagnostics");
    expect(equipmentCentreLabel(equipment({ centre_name: null }))).toBe(
      "Centre unavailable",
    );
    expect(formatEquipmentDate("2024-04-12")).toContain("2024");
    expect(formatEquipmentDate(null)).toBe("—");
    expect(formatEquipmentDate("not-a-date")).toBe("not-a-date");
  });
});
