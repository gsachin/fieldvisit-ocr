// IU-007: wording and status helpers for the admin approval-coverage panel.
// Coverage is global because inventory approval roles have no site/team scope
// in the backend routing model; self-approval is always forbidden.

import type { ApprovalCoverage } from "../domain/types";

export function coverageStatusLabel(coverage: ApprovalCoverage): string {
  return coverage.needs_attention ? "Needs attention" : "Covered";
}

export function coverageStatusTone(
  coverage: ApprovalCoverage,
): "pending" | "approved" {
  return coverage.needs_attention ? "pending" : "approved";
}

function approverNoun(count: number): string {
  return count === 1 ? "approver" : "approvers";
}

export function coverageSummaryMessage(coverage: ApprovalCoverage): string {
  if (coverage.needs_attention) {
    const gaps: string[] = [];
    if (!coverage.normal_covered) {
      gaps.push(
        `${coverage.normal_approver_count} active normal ${approverNoun(
          coverage.normal_approver_count,
        )} (at least ${coverage.minimum_required} needed)`,
      );
    }
    if (!coverage.override_covered) {
      gaps.push(
        `${coverage.override_approver_count} active override ${approverNoun(
          coverage.override_approver_count,
        )} (at least ${coverage.minimum_required} needed)`,
      );
    }
    return `Approval coverage needs attention: ${gaps.join(
      "; ",
    )}. Add or activate another staff account with the required inventory role so every movement can be approved by someone other than its submitter.`;
  }
  return "Approval coverage is ready: at least two active approvers are available for both normal movements and negative-stock overrides.";
}

export function coverageNormalDetail(coverage: ApprovalCoverage): string {
  return `${coverage.normal_approver_count} active ${
    coverage.normal_approver_count === 1 ? "approver" : "approvers"
  } (inventory user, master-data admin or system admin; minimum ${
    coverage.minimum_required
  })`;
}

export function coverageOverrideDetail(coverage: ApprovalCoverage): string {
  return `${coverage.override_approver_count} active override ${
    coverage.override_approver_count === 1 ? "approver" : "approvers"
  } (inventory user or system admin; minimum ${
    coverage.minimum_required
  })`;
}
