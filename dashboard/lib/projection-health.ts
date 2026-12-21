// MW-15 / DEC-07: pure helpers for the system-admin balance projection
// health panel (drift diff formatting, reason validation, status mapping and
// error copy). Backend remains the source of truth for role gates, reason
// bounds and the expected-drift-version precondition.

import type {
  ProjectionDriftField,
  ProjectionDriftItem,
  ProjectionRepair,
  ProjectionStatus,
} from "../domain/types";

export const PROJECTION_REASON_MIN = 10;
export const PROJECTION_REASON_MAX = 500;
export const PROJECTION_CHECK_LIMIT = 200;

export const PROJECTION_CONSEQUENCE_COPY =
  "Only projected balances are rebuilt from the immutable ledger; ledger movements are not changed. This action is audited.";

export const PROJECTION_FIELD_LABELS: Record<string, string> = {
  on_hand: "On hand",
  proposed_signed: "Proposed",
  new_quantity: "New condition",
  used_quantity: "Used condition",
};

export type ProjectionState = "in_sync" | "stale" | "unknown";

export interface ProjectionPanelStatus {
  state: ProjectionState;
  checkedAt: string | null;
  driftCount: number | null;
  checkedMaterials: number | null;
  checkedPairs: number | null;
  driftVersion: string | null;
  items: ProjectionDriftItem[];
  nextOffset: number | null;
}

export interface ProjectionPanelState {
  status: ProjectionPanelStatus | null;
  error: string | null;
  errorCode: string | null;
  repaired: ProjectionRepair | null;
}

export const INITIAL_PROJECTION_PANEL_STATE: ProjectionPanelState = {
  status: null,
  error: null,
  errorCode: null,
  repaired: null,
};

export interface TextValidation {
  ok: boolean;
  value: string;
  error: string | null;
}

export function validateProjectionRepairReason(raw: string): TextValidation {
  const value = raw.trim();
  if (value.length < PROJECTION_REASON_MIN) {
    return {
      ok: false,
      value,
      error: `Repair reason must be at least ${PROJECTION_REASON_MIN} characters.`,
    };
  }
  if (value.length > PROJECTION_REASON_MAX) {
    return {
      ok: false,
      value,
      error: `Repair reason must be ${PROJECTION_REASON_MAX} characters or fewer.`,
    };
  }
  return { ok: true, value, error: null };
}

export function projectionStatusLabel(state: ProjectionState): string {
  switch (state) {
    case "in_sync":
      return "In sync";
    case "stale":
      return "Drift detected";
    default:
      return "Not checked";
  }
}

export function projectionStatusTitle(
  status: Pick<ProjectionPanelStatus, "state" | "driftCount">,
): string {
  if (status.state === "in_sync") return "In sync";
  if (status.state === "unknown") return "Not checked";
  if (status.driftCount !== null) {
    return `Drift detected: ${status.driftCount} item${
      status.driftCount === 1 ? "" : "s"
    }`;
  }
  return "Drift detected";
}

export function projectionStatusDescription(
  status: Pick<ProjectionPanelStatus, "state" | "driftCount">,
): string {
  if (status.state === "in_sync") {
    return "Projected balances match the immutable ledger. Repair stays unavailable while in sync.";
  }
  if (status.state === "unknown") {
    return "No drift check has been recorded in the last 24 hours. Run a check to compare projected balances with the ledger.";
  }
  if (status.driftCount === null) {
    return "The last check found differences. Run a check to review the current drift items before repairing.";
  }
  return "Projected balances differ from the ledger. Repair is a manual, audited action and never runs automatically.";
}

export function formatProjectionQuantity(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatProjectionDifference(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value > 0) return `+${formatProjectionQuantity(value)}`;
  return formatProjectionQuantity(value);
}

export function projectionFieldLabel(field: string): string {
  return (
    PROJECTION_FIELD_LABELS[field] ??
    field
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
}

export function projectionFieldSummary(field: ProjectionDriftField): string {
  return `${projectionFieldLabel(field.field)}: projected ${formatProjectionQuantity(
    field.balance,
  )} → ledger ${formatProjectionQuantity(
    field.ledger,
  )} (${formatProjectionDifference(field.difference)})`;
}

export function projectionOtherFields(item: ProjectionDriftItem): string {
  const others = item.fields.filter((entry) => entry.field !== "on_hand");
  if (others.length === 0) return "—";
  return others.map(projectionFieldSummary).join(" · ");
}

export function projectionStatusFromApi(
  status: ProjectionStatus,
): ProjectionPanelStatus {
  return {
    state: status.projection_status,
    checkedAt: status.checked_at,
    driftCount: status.drift_count,
    checkedMaterials: status.checked_materials,
    checkedPairs: status.checked_pairs,
    driftVersion: status.drift_version,
    items: status.items,
    nextOffset: status.next_offset,
  };
}

export function initialProjectionStatus(
  projectionStatus: ProjectionState | undefined,
  checkedAt: string | null | undefined,
): ProjectionPanelStatus {
  return {
    state: projectionStatus ?? "unknown",
    checkedAt: checkedAt ?? null,
    driftCount: null,
    checkedMaterials: null,
    checkedPairs: null,
    driftVersion: null,
    items: [],
    nextOffset: null,
  };
}

export function projectionCheckAnnouncement(status: ProjectionPanelStatus): string {
  if (status.state === "in_sync") {
    return "Projection check complete: in sync. Projected balances match the ledger.";
  }
  if (status.state === "stale") {
    return `Projection check complete: drift detected on ${
      status.driftCount ?? status.items.length
    } material-location item${
      (status.driftCount ?? status.items.length) === 1 ? "" : "s"
    }. Review the differences before repairing.`;
  }
  return "Projection check complete: status unknown.";
}

export function projectionRepairedAnnouncement(
  repair: Pick<ProjectionRepair, "corrected_balances">,
): string {
  return `Projection repaired — ledger unchanged; ${repair.corrected_balances} balance${
    repair.corrected_balances === 1 ? "" : "s"
  } corrected.`;
}

export interface ProjectionErrorMapping {
  message: string;
  code: string;
}

export function projectionErrorMapping(input: {
  code: string;
  message: string;
  fields?: { field: string; message: string }[];
}): ProjectionErrorMapping {
  switch (input.code) {
    case "DRIFT_CHANGED":
      return {
        code: "DRIFT_CHANGED",
        message:
          "The projection drift changed since it was checked. The panel refreshed — review the current differences before repairing.",
      };
    case "NO_DRIFT_DETECTED":
      return {
        code: "NO_DRIFT_DETECTED",
        message:
          "The projection already matches the ledger. No repair was needed.",
      };
    case "PROJECTION_REPAIR_FAILED":
      return {
        code: "PROJECTION_REPAIR_FAILED",
        message:
          "The projection could not be rebuilt from the ledger. No changes were saved; run a check and try again.",
      };
    case "VALIDATION_FAILED": {
      const reasonField = input.fields?.find((field) => field.field === "reason");
      return {
        code: "VALIDATION_FAILED",
        message:
          reasonField?.message ??
          "Add a repair reason of 10–500 characters.",
      };
    }
    case "FORBIDDEN":
      return {
        code: "FORBIDDEN",
        message: "Only a system admin can check or repair the projection.",
      };
    case "ACTOR_REQUIRED":
      return {
        code: "ACTOR_REQUIRED",
        message:
          "Your session actor could not be resolved. Sign in again to continue.",
      };
    default:
      return {
        code: input.code || "UNKNOWN",
        message:
          input.message ||
          "The projection request could not be completed. Try again.",
      };
  }
}
