import { describe, expect, it } from "vitest";

import {
  attachmentIdSchema,
  decisionSchema,
  listQuerySchema,
  loginSchema,
} from "./schemas";

describe("listQuerySchema", () => {
  it("applies defaults and coerces the limit", () => {
    expect(listQuerySchema.parse({ limit: "25" })).toMatchObject({
      status: "pending_approval",
      limit: 25,
      sort: "created_at",
    });
  });

  it("rejects an unknown status and an over-limit page", () => {
    expect(listQuerySchema.safeParse({ status: "deleted" }).success).toBe(false);
    expect(listQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("accepts an Indian phone with a country code", () => {
    expect(
      loginSchema.safeParse({ phone: "+91 98765 43210", password: "secret" })
        .success,
    ).toBe(true);
  });

  it("rejects an empty password", () => {
    expect(
      loginSchema.safeParse({ phone: "+919876543210", password: "" }).success,
    ).toBe(false);
  });

  it("matches the backend LoginRequest phone length window (7-24)", () => {
    const accepted = `+${"1".repeat(23)}`;
    const rejected = `+${"1".repeat(24)}`;
    expect(accepted).toHaveLength(24);
    expect(rejected).toHaveLength(25);
    expect(
      loginSchema.safeParse({ phone: accepted, password: "secret" }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ phone: rejected, password: "secret" }).success,
    ).toBe(false);
  });
});

describe("decisionSchema", () => {
  it("accepts only the three decision values", () => {
    expect(decisionSchema.safeParse({ decision: "approve" }).success).toBe(true);
    expect(decisionSchema.safeParse({ decision: "delete" }).success).toBe(false);
  });
});

describe("attachmentIdSchema", () => {
  it("accepts a UUID and rejects a path fragment", () => {
    expect(
      attachmentIdSchema.safeParse("0f0b6f9e-2a5f-4b8a-9c3b-2f6a1d7e8c90")
        .success,
    ).toBe(true);
    expect(attachmentIdSchema.safeParse("../secret").success).toBe(false);
  });
});
