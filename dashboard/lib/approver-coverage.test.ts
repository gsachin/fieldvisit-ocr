import { describe, expect, it } from "vitest";

import {
  coverageNormalDetail,
  coverageOverrideDetail,
  coverageStatusLabel,
  coverageStatusTone,
  coverageSummaryMessage,
} from "./approver-coverage";
import type { ApprovalCoverage } from "../domain/types";

const covered: ApprovalCoverage = {
  minimum_required: 2,
  normal_approver_count: 2,
  override_approver_count: 2,
  normal_covered: true,
  override_covered: true,
  needs_attention: false,
  active_approvers: [
    { id: "1", name: "Meera Joshi", roles: ["system_admin"] },
    { id: "2", name: "Nisha Rao", roles: ["inventory_user"] },
  ],
};

describe("IU-007 approval coverage helpers", () => {
  it("reports ready coverage with counts", () => {
    expect(coverageStatusLabel(covered)).toBe("Covered");
    expect(coverageStatusTone(covered)).toBe("approved");
    expect(coverageSummaryMessage(covered)).toContain(
      "Approval coverage is ready",
    );
    expect(coverageNormalDetail(covered)).toContain("2 active approvers");
    expect(coverageOverrideDetail(covered)).toContain("minimum 2");
  });

  it("names both missing role groups when coverage needs attention", () => {
    const missing: ApprovalCoverage = {
      ...covered,
      normal_approver_count: 1,
      override_approver_count: 1,
      normal_covered: false,
      override_covered: false,
      needs_attention: true,
      active_approvers: [covered.active_approvers[0]],
    };
    expect(coverageStatusLabel(missing)).toBe("Needs attention");
    expect(coverageStatusTone(missing)).toBe("pending");
    const message = coverageSummaryMessage(missing);
    expect(message).toContain("1 active normal approver");
    expect(message).toContain("1 active override approver");
    expect(message).toContain("Add or activate another staff account");
    expect(coverageNormalDetail(missing)).toContain("minimum 2");
    expect(coverageOverrideDetail(missing)).toContain("minimum 2");
  });

  it("reports override-only coverage gaps", () => {
    const overrideGap: ApprovalCoverage = {
      ...covered,
      override_approver_count: 1,
      override_covered: false,
      needs_attention: true,
    };
    const message = coverageSummaryMessage(overrideGap);
    expect(message).toContain("1 active override approver");
    expect(message).not.toContain("normal approver");
  });
});
