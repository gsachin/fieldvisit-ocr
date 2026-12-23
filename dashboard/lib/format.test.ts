import { describe, expect, it } from "vitest";

import type { ChangeRequest } from "../domain/types";
import {
  formatDateTime,
  formatGstPercent,
  formatInrFromPaise,
  formatUtcDateTime,
  requestCentreHeading,
  stockStatusLabel,
  utcTimestampTitle,
} from "./format";

describe("MW-03/MW-04 formatting helpers", () => {
  it("formats paise as Indian currency with two decimals", () => {
    expect(formatInrFromPaise(123456)).toBe("₹1,234.56");
    // DEC-10: Indian grouping, never raw paise to end users.
    expect(formatInrFromPaise(12345678)).toBe("₹1,23,456.78");
    expect(formatInrFromPaise(80000)).toBe("₹800.00");
    expect(formatInrFromPaise(0)).toBe("₹0.00");
    expect(formatInrFromPaise(null)).toBe("—");
    expect(formatInrFromPaise(undefined)).toBe("—");
  });

  it("formats GST basis points as percentages", () => {
    expect(formatGstPercent(1800)).toBe("18%");
    expect(formatGstPercent(1750)).toBe("17.5%");
    expect(formatGstPercent(0)).toBe("0%");
    expect(formatGstPercent(null)).toBe("—");
  });

  it("labels stock statuses in plain language", () => {
    expect(stockStatusLabel("out_of_stock")).toBe("Out of stock");
    expect(stockStatusLabel("below_minimum")).toBe("Below minimum");
    expect(stockStatusLabel("in_stock")).toBe("In stock");
    expect(stockStatusLabel("no_minimum_set")).toBe("No minimum set");
    expect(stockStatusLabel("negative_exception")).toBe(
      "Negative stock — exception",
    );
    expect(stockStatusLabel("unknown")).toBe("—");
  });
});


describe("RM-012 timestamp display and RM-001 request identity", () => {
  it("renders UTC instants in IST with a UTC value available for hover", () => {
    const instant = "2026-12-01T21:19:00Z";
    expect(formatDateTime(instant)).toContain("2 Dec 2026");
    expect(formatDateTime(instant)).toContain("2:49 am");
    expect(formatDateTime(null)).toBe("—");
    expect(formatUtcDateTime(instant)).toBe("2026-12-01 21:19 UTC");
    expect(utcTimestampTitle(instant)).toBe("UTC: 2026-12-01T21:19:00.000Z");
    expect(utcTimestampTitle(null)).toBeUndefined();
  });

  it("identifies update requests with the centre name and code", () => {
    const base = {
      id: "r-1",
      centre_id: "c-1",
      status: "pending",
      reason: null,
      requester_user_id: "u-1",
      requester_name: null,
      requester_phone: null,
      submission_id: null,
      reviewer_user_id: null,
      reviewer_name: null,
      decision_comment: null,
      created_at: "2026-12-01T09:00:00Z",
      decided_at: null,
    } as const;
    const update = {
      ...base,
      kind: "update",
      previous_values: {
        centre: { centre_name: "Shree Diagnostics", centre_code: "SHREE-01" },
      },
      proposed_values: { changes: { centre_name: "Shree Diagnostics" } },
    } as unknown as ChangeRequest;
    expect(requestCentreHeading(update)).toBe(
      "Update: Shree Diagnostics (SHREE-01)",
    );
    const create = {
      ...base,
      kind: "create",
      previous_values: null,
      proposed_values: {
        centre: { centre_name: "New Clinic", centre_code: "NEW-01" },
      },
    } as unknown as ChangeRequest;
    expect(requestCentreHeading(create)).toBe("New centre: New Clinic (NEW-01)");
  });
});
