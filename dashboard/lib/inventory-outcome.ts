// Flow 01 rows 111-125: outcome/override audit helpers from existing AuditEvent data.

import type { AuditEvent } from "@/domain/types";

export const OVERRIDE_AUDIT_ACTION = "inventory.approved_with_override";

export function findOverrideAuditEvent(
  events: AuditEvent[],
): AuditEvent | null {
  return (
    events.find((event) => event.action === OVERRIDE_AUDIT_ACTION) ?? null
  );
}

export function overrideReasonFromAudit(event: AuditEvent | null): string | null {
  if (!event) return null;
  if (typeof event.reason === "string" && event.reason.trim()) {
    return event.reason.trim();
  }
  const afterReason = event.after?.override_reason;
  if (typeof afterReason === "string" && afterReason.trim()) {
    return afterReason.trim();
  }
  return null;
}

export function isOverrideApprovedMovement(input: {
  status: string;
  isDirectPost: boolean;
  overrideEvent: AuditEvent | null;
  decidedOverrideParam?: boolean;
}): boolean {
  if (input.status !== "approved" || input.isDirectPost) return false;
  return Boolean(input.overrideEvent || input.decidedOverrideParam);
}
