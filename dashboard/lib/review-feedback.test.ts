import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  signReviewFeedback,
  verifyReviewFeedback,
  type ReviewFeedback,
} from "./review-feedback";

const ORIGINAL_JWT = process.env.JWT_SECRET;
const ORIGINAL_DASHBOARD = process.env.DASHBOARD_SESSION_SECRET;

const feedback: ReviewFeedback = {
  equipmentId: "eq-1",
  decision: "link",
  equipmentLabel: "Anita · ANITA UNKNOWN 500 · SN ANITA-1",
  modelLabel: "Anita CT 64 (ANITA-CT-64)",
  reviewedAt: "2026-12-24T06:00:00Z",
};

beforeEach(() => {
  process.env.JWT_SECRET = "g10-review-feedback-test-secret";
  delete process.env.DASHBOARD_SESSION_SECRET;
});

afterEach(() => {
  if (ORIGINAL_JWT === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = ORIGINAL_JWT;
  if (ORIGINAL_DASHBOARD === undefined) {
    delete process.env.DASHBOARD_SESSION_SECRET;
  } else {
    process.env.DASHBOARD_SESSION_SECRET = ORIGINAL_DASHBOARD;
  }
});

describe("G10 signed review outcome token", () => {
  it("round-trips a signed payload and rejects tampering or expiry", () => {
    const now = Date.parse("2026-12-24T06:00:00Z");
    const token = signReviewFeedback(feedback, now);
    expect(token).toContain(".");
    expect(verifyReviewFeedback(token, now + 1000)).toEqual(feedback);

    const [body, signature] = token.split(".");
    const tamperedBody = Buffer.from(
      JSON.stringify({
        ...feedback,
        decision: "approve_text",
        exp: now + 60_000,
      }),
      "utf8",
    ).toString("base64url");
    expect(verifyReviewFeedback(`${tamperedBody}.${signature}`, now + 1000)).toBeNull();
    expect(
      verifyReviewFeedback(`${body}.${signature.slice(0, -2)}AA`, now + 1000),
    ).toBeNull();
    expect(verifyReviewFeedback("not-a-token", now)).toBeNull();
    expect(verifyReviewFeedback("", now)).toBeNull();
    expect(
      verifyReviewFeedback(token, now + 15 * 60 * 1000 + 1),
    ).toBeNull();
  });

  it("rejects a validly signed payload with an unknown decision", () => {
    const now = Date.parse("2026-12-24T06:00:00Z");
    const body = Buffer.from(
      JSON.stringify({
        ...feedback,
        decision: "delete",
        exp: now + 60_000,
      }),
      "utf8",
    ).toString("base64url");
    const signature = createHmac("sha256", process.env.JWT_SECRET as string)
      .update(body)
      .digest("base64url");
    expect(verifyReviewFeedback(`${body}.${signature}`, now)).toBeNull();
  });
});
