/**
 * G10/MDA-296: server-signed model-review outcome token.
 *
 * The review action builds the banner payload from the authoritative API
 * response and signs it with HMAC-SHA256 using the dashboard secret; the
 * review page only renders a banner for a valid, unexpired token. Arbitrary
 * query params such as `?reviewed=link&equipment_label=...` are ignored, so
 * a fabricated URL cannot show a success banner.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

import { isModelReviewDecision, type ModelReviewDecision } from "./model-review";

export interface ReviewFeedback {
  equipmentId: string;
  decision: ModelReviewDecision;
  equipmentLabel: string;
  modelLabel: string;
  reviewedAt: string;
}

interface ReviewFeedbackPayload extends ReviewFeedback {
  exp: number;
}

const REVIEW_FEEDBACK_TTL_MS = 15 * 60 * 1000;

function feedbackSecret(): string {
  const secret = process.env.DASHBOARD_SESSION_SECRET ?? process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      "DASHBOARD_SESSION_SECRET or JWT_SECRET is not configured.",
    );
  }
  return secret;
}

function signature(body: string): string {
  return createHmac("sha256", feedbackSecret()).update(body).digest("base64url");
}

export function signReviewFeedback(
  input: ReviewFeedback,
  now: number = Date.now(),
): string {
  const payload: ReviewFeedbackPayload = {
    equipmentId: input.equipmentId,
    decision: input.decision,
    equipmentLabel: input.equipmentLabel,
    modelLabel: input.modelLabel,
    reviewedAt: input.reviewedAt,
    exp: now + REVIEW_FEEDBACK_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${body}.${signature(body)}`;
}

export function verifyReviewFeedback(
  token: string | null | undefined,
  now: number = Date.now(),
): ReviewFeedback | null {
  if (!token || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, suppliedSignature] = parts;
  const expectedSignature = signature(body);
  const suppliedBytes = Buffer.from(suppliedSignature);
  const expectedBytes = Buffer.from(expectedSignature);
  if (
    suppliedBytes.length !== expectedBytes.length ||
    !timingSafeEqual(suppliedBytes, expectedBytes)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as Partial<ReviewFeedbackPayload>;
    if (
      typeof parsed.exp !== "number" ||
      parsed.exp <= now ||
      typeof parsed.equipmentId !== "string" ||
      typeof parsed.equipmentLabel !== "string" ||
      typeof parsed.modelLabel !== "string" ||
      typeof parsed.reviewedAt !== "string" ||
      typeof parsed.decision !== "string" ||
      !isModelReviewDecision(parsed.decision)
    ) {
      return null;
    }
    return {
      equipmentId: parsed.equipmentId,
      decision: parsed.decision,
      equipmentLabel: parsed.equipmentLabel,
      modelLabel: parsed.modelLabel,
      reviewedAt: parsed.reviewedAt,
    };
  } catch {
    return null;
  }
}
