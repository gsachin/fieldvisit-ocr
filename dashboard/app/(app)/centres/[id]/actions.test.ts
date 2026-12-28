/**
 * Batch 42 / MDA-265 (+ shared root RM-057/RM-059/WA-007): server-action
 * regression coverage for the centre correction and contact-verification
 * workflow. Page-level rendering is covered in components/CentreDetail.test.ts;
 * these tests lock the role gates, API payloads, idempotency and error mapping.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];

    constructor(
      message: string,
      status = 500,
      code = "UNKNOWN",
      fields: { field: string; message: string }[] = [],
    ) {
      super(message);
      this.status = status;
      this.code = code;
      this.fields = fields;
    }
  }
  return {
    ApiError,
    apiPost: vi.fn(),
    requireRole: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.ApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  issueContactVerificationAction,
  proposeCorrectionAction,
  verifyContactVerificationAction,
} from "@/app/(app)/centres/[id]/actions";
import {
  INITIAL_CONTACT_VERIFICATION_STATE,
  INITIAL_CORRECTION_STATE,
} from "@/lib/centre-correction";

const ACTOR_PHONE = "+919876543210";

function correctionForm(extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("centreId", "centre-1");
  form.set("reason", "PIN was misread.");
  form.set("changesJson", JSON.stringify({ centre_name: "Shree Diagnostics" }));
  form.set("addressJson", JSON.stringify({ pin: "411002" }));
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

function contactForm(extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("centreId", "centre-1");
  form.set("phone", ACTOR_PHONE);
  form.set("code", "123456");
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
  mocks.apiPost.mockReset();
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    userId: "user-1",
    name: "Master Data Admin",
    phone: ACTOR_PHONE,
    roles: ["master_data_admin"],
  });
  vi.mocked(redirect).mockReset();
  vi.mocked(revalidatePath).mockReset();
});

describe("centre correction and verification server actions", () => {
  it("gates correction submission to master-data roles and posts the minimal payload", async () => {
    mocks.apiPost.mockResolvedValue({ id: "cr-1" });
    const target = await captureRedirect(() =>
      proposeCorrectionAction(INITIAL_CORRECTION_STATE, correctionForm()),
    );

    expect(mocks.requireRole).toHaveBeenCalledWith([
      "master_data_admin",
      "system_admin",
    ]);
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, body, actor, key] = mocks.apiPost.mock.calls[0];
    expect(path).toBe("/v1/centres/centre-1/change-requests");
    expect(body).toEqual({
      requested_by_phone: ACTOR_PHONE,
      changes: { centre_name: "Shree Diagnostics" },
      address: { pin: "411002" },
      reason: "PIN was misread.",
    });
    expect(actor).toBe(ACTOR_PHONE);
    expect(typeof key).toBe("string");
    expect(key.length).toBeGreaterThan(10);
    expect(revalidatePath).toHaveBeenCalledWith("/centres/centre-1");
    expect(revalidatePath).toHaveBeenCalledWith("/queue");
    expect(target).toBe("/centres/centre-1?correction=1");
  });

  it("rejects an empty correction locally before calling the API", async () => {
    const noReason = await proposeCorrectionAction(
      INITIAL_CORRECTION_STATE,
      correctionForm({ reason: "   " }),
    );
    expect(noReason.error).toBe("Add a reason for this correction.");
    expect(noReason.fieldErrors.reason).toBe(
      "Add a reason for this correction.",
    );

    const noChanges = await proposeCorrectionAction(
      INITIAL_CORRECTION_STATE,
      correctionForm({ changesJson: "{}", addressJson: "{}" }),
    );
    expect(noChanges.error).toBe(
      "Change at least one field before submitting a correction.",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps backend correction field errors onto the form", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("Validation failed.", 422, "VALIDATION_FAILED", [
        { field: "changes.centre_name", message: "Centre name is required." },
        { field: "address.pin", message: "PIN is required." },
      ]),
    );
    const result = await proposeCorrectionAction(
      INITIAL_CORRECTION_STATE,
      correctionForm(),
    );

    expect(result.error).toBe("Centre name is required.");
    expect(result.fieldErrors).toEqual({
      centre_name: "Centre name is required.",
      pin: "PIN is required.",
    });
    expect(result.code).toBe("VALIDATION_FAILED");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("gates contact code issue to approvers and returns any exposed code", async () => {
    mocks.apiPost.mockResolvedValue({
      centre_id: "centre-1",
      status: "pending",
      verified: false,
      code: "123456",
    });
    const result = await issueContactVerificationAction(
      INITIAL_CONTACT_VERIFICATION_STATE,
      contactForm(),
    );

    expect(mocks.requireRole).toHaveBeenCalledWith([
      "reporting_manager",
      "master_data_admin",
      "system_admin",
    ]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/centres/centre-1/contact-verification",
      { phone: ACTOR_PHONE },
      ACTOR_PHONE,
    );
    expect(result).toMatchObject({
      error: null,
      message: "Verification code issued.",
      verificationCode: "123456",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/centres/centre-1");
  });

  it("maps contact verification API errors to safe messages", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.ApiError("Too many verification requests; retry in 60 seconds.", 429, "RATE_LIMITED"),
    );
    const limited = await issueContactVerificationAction(
      INITIAL_CONTACT_VERIFICATION_STATE,
      contactForm(),
    );
    expect(limited.error).toBe(
      "Too many verification requests; retry in 60 seconds.",
    );
    expect(limited.code).toBe("RATE_LIMITED");

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.ApiError("Forbidden", 403, "FORBIDDEN"),
    );
    const forbidden = await issueContactVerificationAction(
      INITIAL_CONTACT_VERIFICATION_STATE,
      contactForm(),
    );
    expect(forbidden.error).toBe(
      "Only approval roles can issue or verify contact codes.",
    );
    expect(forbidden.code).toBe("FORBIDDEN");
  });

  it("validates the 6-digit code locally and verifies through the approver endpoint", async () => {
    const invalid = await verifyContactVerificationAction(
      INITIAL_CONTACT_VERIFICATION_STATE,
      contactForm({ code: "12ab" }),
    );
    expect(invalid.error).toBe("Enter the 6-digit verification code.");
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockResolvedValue({
      centre_id: "centre-1",
      status: "verified",
      verified: true,
    });
    const result = await verifyContactVerificationAction(
      INITIAL_CONTACT_VERIFICATION_STATE,
      contactForm(),
    );
    expect(mocks.requireRole).toHaveBeenLastCalledWith([
      "reporting_manager",
      "master_data_admin",
      "system_admin",
    ]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/centres/centre-1/contact-verification/verify",
      { code: "123456" },
      ACTOR_PHONE,
    );
    expect(result).toMatchObject({
      error: null,
      message: "Primary contact verified.",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/centres/centre-1");
  });

  it("passes a PIN-resolved location to the change request", async () => {
    mocks.apiPost.mockResolvedValue({ id: "cr-location" });
    await captureRedirect(() =>
      proposeCorrectionAction(
        INITIAL_CORRECTION_STATE,
        correctionForm({
          locationJson: JSON.stringify({ latitude: 19.08, longitude: 73.09 }),
        }),
      ),
    );
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [, body] = mocks.apiPost.mock.calls[0];
    expect(body).toMatchObject({
      address: { pin: "411002" },
      location: { latitude: 19.08, longitude: 73.09 },
    });
  });

  it("rejects invalid PIN, GSTIN and PAN locally with specific messages", async () => {
    const badPin = await proposeCorrectionAction(
      INITIAL_CORRECTION_STATE,
      correctionForm({ addressJson: JSON.stringify({ pin: "41A01" }) }),
    );
    expect(badPin.fieldErrors.pin).toBe(
      "PIN code must contain only digits (0-9).",
    );
    const badGstin = await proposeCorrectionAction(
      INITIAL_CORRECTION_STATE,
      correctionForm({
        changesJson: JSON.stringify({ gstin: ["27", "AAPFU", "0939F", "1Z0"].join("") }),
      }),
    );
    expect(badGstin.fieldErrors.gstin).toContain("check digit");
    const badPan = await proposeCorrectionAction(
      INITIAL_CORRECTION_STATE,
      correctionForm({ changesJson: JSON.stringify({ pan: ["AAADU", "0939F"].join("") }) }),
    );
    expect(badPan.fieldErrors.pan).toContain("4th character");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });
});
