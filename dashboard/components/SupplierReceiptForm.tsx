"use client";

import Link from "next/link";
import {
  useActionState,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type Ref,
} from "react";
import { useFormStatus } from "react-dom";

import { createSupplierReceiptAction } from "@/app/(app)/inventory/receipts/actions";
import type {
  Availability,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import {
  INITIAL_SUPPLIER_RECEIPT_STATE,
  RECEIPT_NOTE_MAX,
  receiptPickerHref,
  resolveReceiptStockPreview,
  validateSupplierReceipt,
  type ReceiptFieldErrors,
} from "@/lib/supplier-receipts";

function PendingButton({
  value,
  label,
  className,
  buttonRef,
}: {
  value: string;
  label: string;
  className: string;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      ref={buttonRef}
      type="submit"
      name="intent"
      value={value}
      className={className}
      disabled={pending}
    >
      {pending ? "Saving…" : label}
    </button>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span className="field-error" id={id} role="alert">
      {message}
    </span>
  );
}

export function SupplierReceiptForm({
  material,
  locations,
  availability,
  canViewCost,
  defaults,
  previewAsOf,
}: {
  material: MaterialMaster;
  locations: StockLocation[];
  availability: Availability[];
  canViewCost: boolean;
  defaults: {
    supplier: string;
    grn: string;
    invoice: string;
    invoiceDate: string;
    grnLineNo: string;
    locationId: string;
  };
  previewAsOf: string;
}) {
  const [state, formAction] = useActionState(
    createSupplierReceiptAction,
    INITIAL_SUPPLIER_RECEIPT_STATE,
  );
  const [locationId, setLocationId] = useState(defaults.locationId);
  const [quantity, setQuantity] = useState("");
  const [supplierName, setSupplierName] = useState(defaults.supplier);
  const [grnReference, setGrnReference] = useState(defaults.grn);
  const [invoiceReference, setInvoiceReference] = useState(
    defaults.invoice,
  );
  const [invoiceDate, setInvoiceDate] = useState(defaults.invoiceDate);
  const [grnLineNo, setGrnLineNo] = useState(defaults.grnLineNo);
  const [partSerial, setPartSerial] = useState("");
  const [reason, setReason] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<ReceiptFieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const addAnotherButtonRef = useRef<HTMLButtonElement>(null);

  const selectedLocation = locations.find(
    (location) => location.id === locationId,
  );
  // Preview only the selected location; never fall back to the default
  // location or another availability row (IU-055/IU-059/MDA-151/MDA-182).
  const preview = resolveReceiptStockPreview({
    availability,
    locationId,
    selectedLocationCode: selectedLocation?.code ?? null,
    quantity,
  });
  const chooseAnotherHref = receiptPickerHref({
    supplier: supplierName,
    grn: grnReference,
    invoiceReference,
    invoiceDate,
    grnLineNo,
    locationId,
  });
  const effectiveErrors: ReceiptFieldErrors = {
    ...state.fieldErrors,
    ...errors,
  };

  const fieldIds: Record<keyof ReceiptFieldErrors, string> = {
    material_id: "receipt-material",
    location_id: "receipt-location",
    quantity: "receipt-quantity",
    supplier_name: "receipt-supplier",
    grn_reference: "receipt-grn",
    invoice_reference: "receipt-invoice",
    invoice_date: "receipt-invoice-date",
    grn_line_no: "receipt-line-no",
    part_serial: "receipt-serial",
    reason: "receipt-note",
    received_cost_price_minor: "receipt-cost",
  };

  function formControls(
    form: HTMLFormElement,
  ): Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement> {
    return Array.from(form.elements).filter(
      (
        element,
      ): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => {
        if (element instanceof HTMLInputElement) {
          if (
            ["hidden", "submit", "button", "reset", "checkbox", "radio"].includes(
              element.type,
            )
          ) {
            return false;
          }
          return !element.disabled;
        }
        if (
          element instanceof HTMLSelectElement ||
          element instanceof HTMLTextAreaElement
        ) {
          return !element.disabled;
        }
        return false;
      },
    );
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter") return;
    const form = event.currentTarget;
    if (event.ctrlKey || event.metaKey) {
      // Ctrl/Cmd+Enter saves and starts another receipt (S10 scanner flow).
      event.preventDefault();
      const addAnother =
        addAnotherButtonRef.current ??
        form.querySelector<HTMLButtonElement>(
          'button[name="intent"][value="add_another"]',
        );
      if (addAnother) {
        if (typeof form.requestSubmit === "function") {
          form.requestSubmit(addAnother);
        } else {
          addAnother.click();
        }
      }
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.tagName === "TEXTAREA" || target.tagName === "BUTTON") return;
    if (target.tagName !== "INPUT" && target.tagName !== "SELECT") return;
    event.preventDefault();
    const controls = formControls(form);
    const index = controls.indexOf(
      target as HTMLInputElement | HTMLSelectElement,
    );
    const next = index >= 0 ? controls[index + 1] : undefined;
    if (next) {
      next.focus();
    } else {
      saveButtonRef.current?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateSupplierReceipt({
      materialId: material.id,
      locationId,
      quantity,
      supplierName,
      grnReference,
      invoiceReference,
      invoiceDate,
      grnLineNo,
      partSerial,
      reason,
      costPrice,
      materialSerialised: material.serialised,
      includeCost: canViewCost,
    });
    if (validation.values === null) {
      event.preventDefault();
      setErrors(validation.errors);
      const first = Object.keys(validation.errors)[0] as
        | keyof ReceiptFieldErrors
        | undefined;
      if (first) document.getElementById(fieldIds[first])?.focus();
      return;
    }
    setErrors({});
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      className="receipt-form"
      onSubmit={handleSubmit}
      onKeyDown={handleFormKeyDown}
    >
      <input type="hidden" name="materialId" value={material.id} />
      <input
        type="hidden"
        name="materialSerialised"
        value={material.serialised ? "true" : "false"}
      />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="includeCost" value={canViewCost ? "1" : "0"} />

      {state.error ? (
        <div className="banner banner-error" role="alert">
          {state.error}
          {state.existingReceiptId ? (
            <>
              {" "}
              <Link
                className="inline-link"
                href={`/inventory/${state.existingReceiptId}`}
              >
                View existing receipt
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="callout">
        <strong>
          {material.code} · {material.name}
        </strong>
        <p>
          Unit {material.unit}
          {material.serialised ? " · serialised (one serial per receipt)" : ""}.{" "}
          <Link className="inline-link" href={chooseAnotherHref}>
            Choose another material
          </Link>
        </p>
      </div>

      <div className="receipt-form-grid">
        <div className="field">
          <label htmlFor="receipt-location">Stock location</label>
          <select
            id="receipt-location"
            name="locationId"
            required
            value={locationId}
            onChange={(event) => {
              setLocationId(event.target.value);
              setErrors((prev) => ({ ...prev, location_id: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.location_id)}
            aria-describedby={
              effectiveErrors.location_id ? "receipt-location-error" : undefined
            }
          >
            <option value="" disabled>
              Choose an active location
            </option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code} · {location.name}
              </option>
            ))}
          </select>
          <FieldError
            id="receipt-location-error"
            message={effectiveErrors.location_id}
          />
        </div>

        <div className="field">
          <label htmlFor="receipt-quantity">
            Quantity received ({material.unit})
          </label>
          <input
            id="receipt-quantity"
            name="quantity"
            inputMode="decimal"
            required
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value);
              setErrors((prev) => ({ ...prev, quantity: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.quantity)}
            aria-describedby={
              effectiveErrors.quantity ? "receipt-quantity-error" : undefined
            }
          />
          <FieldError
            id="receipt-quantity-error"
            message={effectiveErrors.quantity}
          />
        </div>

        <div className="field">
          <label htmlFor="receipt-supplier">Supplier name</label>
          <input
            id="receipt-supplier"
            name="supplierName"
            required
            maxLength={120}
            value={supplierName}
            onChange={(event) => {
              setSupplierName(event.target.value);
              setErrors((prev) => ({ ...prev, supplier_name: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.supplier_name)}
            aria-describedby={
              effectiveErrors.supplier_name ? "receipt-supplier-error" : undefined
            }
          />
          <FieldError
            id="receipt-supplier-error"
            message={effectiveErrors.supplier_name}
          />
        </div>

        <div className="field">
          <label htmlFor="receipt-grn">GRN reference</label>
          <input
            id="receipt-grn"
            name="grnReference"
            maxLength={80}
            value={grnReference}
            onChange={(event) => {
              setGrnReference(event.target.value);
              setErrors((prev) => ({ ...prev, grn_reference: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.grn_reference)}
            aria-describedby={
              effectiveErrors.grn_reference ? "receipt-grn-error" : "receipt-ref-hint"
            }
          />
          <FieldError
            id="receipt-grn-error"
            message={effectiveErrors.grn_reference}
          />
        </div>

        <div className="field">
          <label htmlFor="receipt-invoice">Invoice reference (optional)</label>
          <input
            id="receipt-invoice"
            name="invoiceReference"
            maxLength={80}
            value={invoiceReference}
            onChange={(event) => {
              setInvoiceReference(event.target.value);
              setErrors((prev) => ({ ...prev, invoice_reference: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.invoice_reference)}
          />
          <FieldError
            id="receipt-invoice-error"
            message={effectiveErrors.invoice_reference}
          />
        </div>

        <div className="field">
          <label htmlFor="receipt-invoice-date">Invoice date (optional)</label>
          <input
            id="receipt-invoice-date"
            name="invoiceDate"
            type="date"
            value={invoiceDate}
            onChange={(event) => {
              setInvoiceDate(event.target.value);
              setErrors((prev) => ({ ...prev, invoice_date: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.invoice_date)}
          />
          <FieldError
            id="receipt-invoice-date-error"
            message={effectiveErrors.invoice_date}
          />
        </div>

        <div className="field">
          <label htmlFor="receipt-line-no">GRN line no. (optional)</label>
          <input
            id="receipt-line-no"
            name="grnLineNo"
            maxLength={40}
            value={grnLineNo}
            onChange={(event) => {
              setGrnLineNo(event.target.value);
              setErrors((prev) => ({ ...prev, grn_line_no: undefined }));
            }}
          />
          <FieldError
            id="receipt-line-no-error"
            message={effectiveErrors.grn_line_no}
          />
          <span className="field-hint" id="receipt-ref-hint">
            Enter a GRN or invoice reference. Use a line no. only for multiple
            lines on one GRN.
          </span>
        </div>

        {material.serialised ? (
          <div className="field">
            <label htmlFor="receipt-serial">Part serial</label>
            <input
              id="receipt-serial"
              name="partSerial"
              required
              maxLength={120}
              value={partSerial}
              onChange={(event) => {
                setPartSerial(event.target.value);
                setErrors((prev) => ({ ...prev, part_serial: undefined }));
              }}
              aria-invalid={Boolean(effectiveErrors.part_serial)}
              aria-describedby={
                effectiveErrors.part_serial ? "receipt-serial-error" : undefined
              }
            />
            <FieldError
              id="receipt-serial-error"
              message={effectiveErrors.part_serial}
            />
          </div>
        ) : null}

        {canViewCost ? (
          <div className="field">
            <label htmlFor="receipt-cost">
              Received cost price (₹, optional)
            </label>
            <input
              id="receipt-cost"
              name="costPrice"
              inputMode="decimal"
              value={costPrice}
              onChange={(event) => {
                setCostPrice(event.target.value);
                setErrors((prev) => ({
                  ...prev,
                  received_cost_price_minor: undefined,
                }));
              }}
              aria-invalid={Boolean(effectiveErrors.received_cost_price_minor)}
            />
            <FieldError
              id="receipt-cost-error"
              message={effectiveErrors.received_cost_price_minor}
            />
            <span className="field-hint">
              Leave blank to snapshot the material standard cost for valuation.
            </span>
          </div>
        ) : (
          <input type="hidden" name="costPrice" value="" />
        )}
      </div>

      {!canViewCost ? (
        <p className="field-hint">
          Received cost is hidden for your role; valuation uses the material
          standard cost unless an authorised cost role enters a receipt cost.
        </p>
      ) : null}

      <div className="field">
        <label htmlFor="receipt-note">Note (optional)</label>
        <textarea
          id="receipt-note"
          name="reason"
          rows={2}
          maxLength={RECEIPT_NOTE_MAX}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setErrors((prev) => ({ ...prev, reason: undefined }));
          }}
        />
        <FieldError id="receipt-note-error" message={effectiveErrors.reason} />
      </div>

      <div className="callout" role="status">
        <strong>Stock impact preview</strong>
        <p className="field-hint">As of {previewAsOf}</p>
        {!preview.locationSelected ? (
          <p>Choose a stock location to preview the stock impact.</p>
        ) : preview.hasStockRow ? (
          <p>
            {preview.locationCode}: on hand {preview.onHand} {material.unit}
            {preview.available !== null
              ? `, available ${preview.available} ${material.unit}`
              : ""}
            {preview.projected !== null
              ? ` → projected on hand ${preview.projected} ${material.unit} after this receipt`
              : ". Enter a quantity to preview the projected on hand."}
          </p>
        ) : (
          <p>
            {preview.locationCode}: on hand 0 {material.unit} (no stock record
            at this location yet)
            {preview.projected !== null
              ? ` → projected on hand ${preview.projected} ${material.unit} after this receipt`
              : ". Enter a quantity to preview the projected on hand."}
          </p>
        )}
        <p className="field-hint">
          Supplier receipts post immediately as{" "}
          <strong>received</strong> movements and never need a customer
          release.
        </p>
      </div>

      <div className="decision-actions">
        <PendingButton
          value="save"
          label="Save receipt"
          className="btn btn-primary"
          buttonRef={saveButtonRef}
        />
        <PendingButton
          value="add_another"
          label="Save & add another"
          className="btn"
          buttonRef={addAnotherButtonRef}
        />
      </div>
      <p className="field-hint">
        Press Enter to move to the next field. Press Ctrl+Enter (or Cmd+Enter)
        to save and add another receipt.
      </p>
    </form>
  );
}
