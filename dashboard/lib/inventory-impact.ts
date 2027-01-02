// Flow 01 rows 103/112/115/117/138: pure stock-impact projection helpers.

import { projectedStockOnHand } from "./stock-movement";

export interface ImpactStockData {
  onHand: number;
  proposed: number;
  held: number;
  available: number;
  unit: string;
  effectiveMinimum: number | null;
  minimumSource: string;
  locationCode: string;
  locationName: string;
  negativeException: boolean;
  incomingPending?: number;
  incomingInTransit?: number;
  outgoingInTransit?: number;
}

export function signedQuantityLabel(signedQuantity: number, unit: string): string {
  const prefix = signedQuantity > 0 ? "+" : "";
  return `${prefix}${signedQuantity} ${unit}`;
}

export function beforeApprovalOnHand(
  onHandAfter: number,
  signedQuantity: number,
): number {
  return Number((onHandAfter - signedQuantity).toFixed(3));
}

export function proposedProjection(
  onHand: number,
  signedQuantity: number,
): number {
  return projectedStockOnHand(onHand, signedQuantity);
}

export function negativeProjectionAria(projected: number, unit: string): string {
  return `Projected after approval ${projected} ${unit} — negative stock`;
}

export function minimumLevelLabel(
  effectiveMinimum: number | null | undefined,
  unit: string,
  minimumSource: string | null | undefined,
): string {
  if (effectiveMinimum === null || effectiveMinimum === undefined) {
    return minimumSource === "none" ? "No minimum set" : "No minimum set";
  }
  const source =
    minimumSource === "location"
      ? "location override"
      : minimumSource === "material"
        ? "global minimum"
        : minimumSource;
  return source
    ? `${effectiveMinimum} ${unit} (${source})`
    : `${effectiveMinimum} ${unit}`;
}
