// MW-09 / DEC-05: pure lifecycle helpers for material edit locks and
// deactivation/reactivation blockers. Mirrors the backend guards so the UI
// explains why a field is locked or which items block a status change; the
// backend remains authoritative.

import { movementQuantitySummary } from "./stock-movement";

export interface LifecycleTransaction {
  id: string;
  status: string;
  transaction_type: string;
  quantity: number;
  unit: string;
  stock_location?: string | null;
  created_at: string;
}

export interface LifecycleBalance {
  stock_location: string;
  on_hand: number;
  proposed?: number;
}

export interface LifecycleHold {
  id: string;
  quantity: number;
  location_code?: string | null;
  status?: string;
  expires_at?: string | null;
}

export type LifecycleBlockerCode =
  | "MATERIAL_HAS_STOCK"
  | "MATERIAL_HAS_HOLDS"
  | "MATERIAL_HAS_PENDING_TXNS";

export interface DeactivationBlockers {
  stockBlockers: { location: string; quantity: number }[];
  holdBlockers: { id: string; quantity: number; location: string }[];
  pendingBlockers: { id: string; label: string }[];
  blockerCode: LifecycleBlockerCode | null;
  canChangeActive: boolean;
}

function isActiveHold(hold: LifecycleHold, nowMs: number): boolean {
  if ((hold.status ?? "active") !== "active") return false;
  if (!hold.expires_at) return true;
  const expires = Date.parse(hold.expires_at);
  return Number.isNaN(expires) || expires > nowMs;
}

export function computeDeactivationBlockers({
  balances,
  holds,
  pendingTransactions,
  nowMs = Date.now(),
}: {
  balances: LifecycleBalance[];
  holds: LifecycleHold[];
  pendingTransactions: LifecycleTransaction[];
  nowMs?: number;
}): DeactivationBlockers {
  const stockBlockers = balances
    .filter((balance) => balance.on_hand !== 0)
    .map((balance) => ({
      location: balance.stock_location || "Unassigned",
      quantity: balance.on_hand,
    }));
  const holdBlockers = holds
    .filter((hold) => isActiveHold(hold, nowMs))
    .map((hold) => ({
      id: hold.id,
      quantity: hold.quantity,
      location: hold.location_code || "Unknown location",
    }));
  const pendingBlockers = pendingTransactions
    .filter((txn) => txn.status === "proposed")
    .map((txn) => ({
      id: txn.id,
      label: `${movementQuantitySummary(
        txn.transaction_type,
        txn.quantity,
        txn.unit,
      )}${txn.stock_location ? ` at ${txn.stock_location}` : ""}`,
    }));

  let blockerCode: LifecycleBlockerCode | null = null;
  if (stockBlockers.length > 0) blockerCode = "MATERIAL_HAS_STOCK";
  else if (holdBlockers.length > 0) blockerCode = "MATERIAL_HAS_HOLDS";
  else if (pendingBlockers.length > 0) blockerCode = "MATERIAL_HAS_PENDING_TXNS";
  return {
    stockBlockers,
    holdBlockers,
    pendingBlockers,
    blockerCode,
    canChangeActive: blockerCode === null,
  };
}

export interface MaterialLocks {
  unitLocked: boolean;
  serialisedLocked: boolean;
}

export function computeMaterialLocks({
  transactions,
  materialisedBalances,
  activeHolds,
  nowMs = Date.now(),
}: {
  transactions: LifecycleTransaction[];
  materialisedBalances: LifecycleBalance[];
  activeHolds: LifecycleHold[];
  nowMs?: number;
}): MaterialLocks {
  const unitLocked =
    transactions.some((txn) => txn.status !== "rejected") ||
    materialisedBalances.length > 0;
  const serialisedLocked =
    transactions.some(
      (txn) => txn.status === "approved" || txn.status === "proposed",
    ) ||
    materialisedBalances.some(
      (balance) =>
        balance.on_hand !== 0 ||
        (balance.proposed !== undefined && balance.proposed !== 0),
    ) ||
    activeHolds.some((hold) => isActiveHold(hold, nowMs));
  return { unitLocked, serialisedLocked };
}

export interface MaterialLifecycleSummary {
  onHandTotal: number;
  pendingCount: number;
  activeHoldCount: number;
  lastMovementAt: string | null;
}

export function computeLifecycleSummary({
  transactions,
  balances,
  holds,
  nowMs = Date.now(),
}: {
  transactions: LifecycleTransaction[];
  balances: LifecycleBalance[];
  holds: LifecycleHold[];
  nowMs?: number;
}): MaterialLifecycleSummary {
  const timestamps = transactions
    .map((txn) => txn.created_at)
    .filter((value) => !Number.isNaN(Date.parse(value)))
    .sort((a, b) => Date.parse(b) - Date.parse(a));
  return {
    onHandTotal: balances.reduce((sum, balance) => sum + balance.on_hand, 0),
    pendingCount: transactions.filter((txn) => txn.status === "proposed").length,
    activeHoldCount: holds.filter((hold) => isActiveHold(hold, nowMs)).length,
    lastMovementAt: timestamps[0] ?? null,
  };
}
