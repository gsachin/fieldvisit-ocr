import { describe, expect, it } from "vitest";

import {
  BILLING_MODE_OPTIONS,
  billingModeLabel,
  commercialReleaseInfo,
  isBillingMode,
} from "./commercial-release";

describe("MW-02 commercial release context", () => {
  it("labels billing modes and validates the allow-list", () => {
    expect(BILLING_MODE_OPTIONS).toHaveLength(4);
    expect(billingModeLabel("customer_billable")).toBe("Customer billable");
    expect(billingModeLabel("warranty")).toBe("Warranty");
    expect(billingModeLabel("contract")).toBe("Contract");
    expect(billingModeLabel("internal")).toBe("Internal");
    expect(billingModeLabel(null)).toBe("Customer billable");
    expect(isBillingMode("warranty")).toBe(true);
    expect(isBillingMode("free")).toBe(false);
  });

  it("requires a release only when the server flags billable consumption", () => {
    const required = commercialReleaseInfo({
      transaction_type: "used",
      ticket_id: "ticket-1",
      release_required: true,
      material_chargeable: true,
      ticket_billing_mode: "customer_billable",
    });
    expect(required.required).toBe(true);
    expect(required.title).toBe("Customer release required");
    expect(required.detail).toContain("chargeable part on a customer-billable ticket");
  });

  it("explains no-release cases for non-billable types and contexts", () => {
    expect(
      commercialReleaseInfo({
        transaction_type: "returned",
        ticket_id: "ticket-1",
        release_required: false,
        material_chargeable: true,
      }),
    ).toMatchObject({
      required: false,
      detail: "Returned stock never needs a customer release.",
    });
    expect(
      commercialReleaseInfo({
        transaction_type: "damaged",
        ticket_id: "ticket-1",
        release_required: false,
      }).detail,
    ).toBe("Damaged stock never needs a customer release.");
    expect(
      commercialReleaseInfo({
        transaction_type: "used",
        ticket_id: "ticket-1",
        release_required: false,
        material_chargeable: false,
      }).detail,
    ).toBe("This material is not chargeable.");
    expect(
      commercialReleaseInfo({
        transaction_type: "used",
        ticket_id: "ticket-1",
        release_required: false,
        material_chargeable: true,
        ticket_billing_mode: "warranty",
      }).detail,
    ).toContain("Warranty");
    expect(
      commercialReleaseInfo({
        transaction_type: "adjustment",
        ticket_id: null,
      }).detail,
    ).toContain("outside a ticket");
  });
});
