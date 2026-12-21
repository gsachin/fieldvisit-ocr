// MW-02 / DEC-04: client-side labels and derived S6 commercial-release context.
// All gating decisions are made by the backend; this only explains the
// server-derived `release_required` / billing context to the user.

export const BILLING_MODE_OPTIONS = [
  { value: "customer_billable", label: "Customer billable" },
  { value: "warranty", label: "Warranty" },
  { value: "contract", label: "Contract" },
  { value: "internal", label: "Internal" },
] as const;

export type BillingMode = (typeof BILLING_MODE_OPTIONS)[number]["value"];

export function isBillingMode(value: string | null | undefined): value is BillingMode {
  return BILLING_MODE_OPTIONS.some((option) => option.value === value);
}

export function billingModeLabel(mode: string | null | undefined): string {
  return (
    BILLING_MODE_OPTIONS.find((option) => option.value === mode)?.label ??
    "Customer billable"
  );
}

export interface ReleaseContextItem {
  transaction_type: string;
  ticket_id?: string | null;
  status?: string;
  release_required?: boolean;
  material_chargeable?: boolean;
  ticket_billing_mode?: string | null;
  parts_release_id?: string | null;
  original_transaction_id?: string | null;
}

export interface CommercialReleaseInfo {
  required: boolean;
  title: string;
  detail: string;
}

const MOVEMENT_NO_RELEASE: Record<string, string> = {
  returned: "Returned stock never needs a customer release.",
  damaged: "Damaged stock never needs a customer release.",
  adjustment: "Adjustments never need a customer release.",
  opening: "Opening stock never needs a customer release.",
  received: "Supplier receipts never need a customer release.",
  transfer_out: "Stock transfers never need a customer release.",
  transfer_in: "Stock transfers never need a customer release.",
};

export function commercialReleaseInfo(
  item: ReleaseContextItem,
): CommercialReleaseInfo {
  if (!item.ticket_id) {
    return {
      required: false,
      title: "No customer release required",
      detail: "Stock movements outside a ticket never need a customer release.",
    };
  }
  if (item.release_required) {
    return {
      required: true,
      title: "Customer release required",
      detail:
        "This is a chargeable part on a customer-billable ticket. Consumption needs an approved quotation/PO release for this ticket.",
    };
  }
  const movementMessage = MOVEMENT_NO_RELEASE[item.transaction_type];
  if (movementMessage) {
    return {
      required: false,
      title: "No customer release required",
      detail: movementMessage,
    };
  }
  if (item.material_chargeable === false) {
    return {
      required: false,
      title: "No customer release required",
      detail: "This material is not chargeable.",
    };
  }
  if (
    item.ticket_billing_mode &&
    item.ticket_billing_mode !== "customer_billable"
  ) {
    return {
      required: false,
      title: "No customer release required",
      detail: `Ticket billing mode is ${billingModeLabel(
        item.ticket_billing_mode,
      )} — this ticket is non-billable for the customer release gate.`,
    };
  }
  return {
    required: false,
    title: "No customer release required",
    detail: "No customer release is required for this movement.",
  };
}
