/**
 * MDA-177: trusted saved-receipt confirmation.
 *
 * The receipts page must not render a success banner from arbitrary URL
 * state. A `?saved=1&saved_id=<uuid>` confirmation is only trusted after the
 * transaction is fetched and verified as an approved `received` movement
 * submitted by the signed-in actor. Mismatched rows are ignored; a fetch
 * failure renders a neutral notice, never success copy.
 */

export interface ReceiptConfirmationRow {
  id: string;
  transaction_type: string;
  status: string;
  submitted_by: string;
  supplier_name?: string | null;
  grn_reference?: string | null;
  invoice_reference?: string | null;
  material_code?: string | null;
  quantity: number;
  unit: string;
  stock_location?: string | null;
}

export const RECEIPT_CONFIRMATION_UNVERIFIED_MESSAGE =
  "Receipt confirmation could not be verified. Check the recorded receipts list below.";

export function isVerifiedReceiptConfirmation(
  row: ReceiptConfirmationRow | null | undefined,
  actorUserId: string,
): boolean {
  return Boolean(
    row &&
      actorUserId &&
      row.transaction_type === "received" &&
      row.status === "approved" &&
      row.submitted_by === actorUserId,
  );
}

export function receiptSavedBanner(
  row: ReceiptConfirmationRow,
  balanceText = "",
): string {
  return `Receipt recorded — ${row.supplier_name ?? "supplier"} ${
    row.grn_reference ?? row.invoice_reference ?? ""
  }: ${row.material_code ?? "material"} ${row.quantity} ${
    row.unit
  } at ${row.stock_location ?? "location"}.${balanceText}`;
}
