import { describe, expect, it } from "vitest";

import {
  findOverrideAuditEvent,
  isOverrideApprovedMovement,
  overrideReasonFromAudit,
} from "./inventory-outcome";
import type { AuditEvent } from "@/domain/types";

function event(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: "evt-1",
    created_at: "2027-01-02T00:00:00Z",
    entity: "inventory_transaction",
    entity_id: "tx-1",
    action: "inventory.approved_with_override",
    actor_user_id: "u-1",
    actor_name: "Priya Nair",
    actor_phone_masked: "***0001",
    actor_roles: ["inventory_user"],
    before: null,
    after: null,
    request_id: null,
    summary: "Approved with negative-stock override",
    reason: "Emergency replacement approved by service manager",
    price_visible: false,
    cost_visible: false,
    ...overrides,
  };
}

describe("inventory-outcome override helpers", () => {
  it("finds override event and reason from existing audit data", () => {
    const overrideEvent = findOverrideAuditEvent([
      event({ id: "proposed", action: "inventory.proposed" }),
      event(),
    ]);
    expect(overrideEvent?.id).toBe("evt-1");
    expect(overrideReasonFromAudit(overrideEvent)).toBe(
      "Emergency replacement approved by service manager",
    );
    expect(
      overrideReasonFromAudit(
        event({ reason: null, after: { override_reason: "After reason 12345" } }),
      ),
    ).toBe("After reason 12345");
  });

  it("detects override approved only for approved non-direct-post movements", () => {
    expect(
      isOverrideApprovedMovement({
        status: "approved",
        isDirectPost: false,
        overrideEvent: event(),
      }),
    ).toBe(true);
    expect(
      isOverrideApprovedMovement({
        status: "approved",
        isDirectPost: true,
        overrideEvent: event(),
      }),
    ).toBe(false);
    expect(
      isOverrideApprovedMovement({
        status: "rejected",
        isDirectPost: false,
        overrideEvent: event(),
      }),
    ).toBe(false);
    expect(
      isOverrideApprovedMovement({
        status: "approved",
        isDirectPost: false,
        overrideEvent: null,
        decidedOverrideParam: true,
      }),
    ).toBe(true);
  });
});
