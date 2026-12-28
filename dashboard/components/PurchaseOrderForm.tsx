"use client";

import { startTransition, useActionState, useState } from "react";

import { savePurchaseOrderAction } from "@/app/(app)/commercial/quotations/[id]/actions";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  emptyPurchaseOrderLine,
  rupeesToPaise,
  type CommercialActionState,
  type PurchaseOrderFormLine,
  type PurchaseOrderFormValues,
} from "@/lib/commercial-actions";
import { gstinValidationError, panValidationError } from "@/lib/indian-identifiers";

function parsePercentToBp(raw: string): number | null {
  const trimmed = raw.trim() || "0";
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 100);
}

export function PurchaseOrderForm({
  mode,
  quotationId,
  poId,
  initial,
}: {
  mode: "create" | "edit";
  quotationId: string;
  poId?: string;
  initial: PurchaseOrderFormValues;
}) {
  const [state, formAction, pending] = useActionState<
    CommercialActionState,
    FormData
  >(savePurchaseOrderAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [values, setValues] = useState<PurchaseOrderFormValues>(initial);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localFieldErrors, setLocalFieldErrors] = useState<Record<string, string>>({});
  const [idempotencyKey] = useState(() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `po-${Date.now()}`;
    }
  });
  const prefix = `po-form-${poId ?? "new"}`;

  function setField<K extends keyof PurchaseOrderFormValues>(
    key: K,
    value: PurchaseOrderFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setLine(index: number, key: keyof PurchaseOrderFormLine, value: string) {
    setValues((current) => ({
      ...current,
      lines: current.lines.map((line, lineIndex) =>
        lineIndex === index ? { ...line, [key]: value } : line,
      ),
    }));
  }

  function addLine() {
    setValues((current) => ({
      ...current,
      lines: [...current.lines, emptyPurchaseOrderLine()],
    }));
  }

  function removeLine(index: number) {
    setValues((current) => ({
      ...current,
      lines: current.lines.filter((_, lineIndex) => lineIndex !== index),
    }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    setLocalFieldErrors({});
    const taxErrors: Record<string, string> = {};
    const gstinError = gstinValidationError(values.gstin);
    if (gstinError) taxErrors.gstin = gstinError;
    const panError = panValidationError(values.pan);
    if (panError) taxErrors.pan = panError;
    if (Object.keys(taxErrors).length > 0) {
      setLocalFieldErrors(taxErrors);
      setLocalError(Object.values(taxErrors)[0]);
      return;
    }
    if (!values.poNumber.trim()) {
      setLocalError("Enter the customer PO number.");
      return;
    }
    if (values.lines.length === 0) {
      setLocalError("Add at least one purchase-order line.");
      return;
    }
    const lines = [];
    for (const [index, line] of values.lines.entries()) {
      const label = `Line ${index + 1}`;
      if (!line.description.trim()) {
        setLocalError(`${label} needs a description.`);
        return;
      }
      const quantity = Number(line.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setLocalError(`${label} needs a quantity greater than 0.`);
        return;
      }
      const ratePaise = rupeesToPaise(line.rate);
      if (ratePaise === null) {
        setLocalError(`${label} needs a valid rate in rupees (up to 2 decimals).`);
        return;
      }
      const discountPaise = rupeesToPaise(line.discount);
      if (discountPaise === null) {
        setLocalError(`${label} needs a valid discount in rupees.`);
        return;
      }
      const gstBp = parsePercentToBp(line.gst);
      if (gstBp === null) {
        setLocalError(`${label} needs a valid GST percentage between 0 and 100.`);
        return;
      }
      lines.push({
        description: line.description.trim(),
        hsn_sac: line.hsn_sac.trim() || null,
        quantity,
        rate_paise: ratePaise,
        discount_paise: discountPaise,
        gst_rate_bp: gstBp,
      });
    }

    const data = new FormData();
    data.set("quotationId", quotationId);
    data.set("poId", poId ?? "");
    data.set("poNumber", values.poNumber);
    data.set("poDate", values.poDate);
    data.set("billingAddress", values.billingAddress);
    data.set("deliveryAddress", values.deliveryAddress);
    data.set("pan", values.pan);
    data.set("gstin", values.gstin);
    data.set("contact", values.contact);
    data.set("terms", values.terms);
    data.set("documentAttachmentId", values.documentAttachmentId);
    data.set("linesJson", JSON.stringify(lines));
    data.set("idempotencyKey", idempotencyKey);
    startTransition(() => formAction(data));
  }

  const fieldError = (key: string) => localFieldErrors[key] ?? state.fieldErrors[key];

  return (
    <form className="decision-form" onSubmit={handleSubmit} noValidate>
      {localError || state.error ? (
        <div className="banner banner-error" role="alert">
          <span>{localError ?? state.error}</span>
          {state.requestId ? (
            <span className="field-hint queue-error-ref">
              Reference: <code>{state.requestId}</code>
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor={`${prefix}-number`}>PO number (required)</label>
        <input
          id={`${prefix}-number`}
          value={values.poNumber}
          maxLength={80}
          disabled={pending}
          aria-invalid={Boolean(fieldError("po_number"))}
          onChange={(event) => setField("poNumber", event.target.value)}
        />
        {fieldError("po_number") ? (
          <span className="field-error">{fieldError("po_number")}</span>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-date`}>PO date</label>
        <input
          id={`${prefix}-date`}
          type="date"
          value={values.poDate}
          disabled={pending}
          onChange={(event) => setField("poDate", event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-gstin`}>Customer GSTIN</label>
        <input
          id={`${prefix}-gstin`}
          value={values.gstin}
          disabled={pending}
          aria-invalid={Boolean(fieldError("gstin"))}
          onChange={(event) => setField("gstin", event.target.value.toUpperCase())}
        />
        {fieldError("gstin") ? (
          <span className="field-error">{fieldError("gstin")}</span>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-pan`}>
          PAN{" "}
          <span className="muted">
            (leave blank to keep existing PAN when editing)
          </span>
        </label>
        <input
          id={`${prefix}-pan`}
          value={values.pan}
          disabled={pending}
          aria-invalid={Boolean(fieldError("pan"))}
          onChange={(event) => setField("pan", event.target.value.toUpperCase())}
        />
        {fieldError("pan") ? (
          <span className="field-error">{fieldError("pan")}</span>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-contact`}>Contact</label>
        <input
          id={`${prefix}-contact`}
          value={values.contact}
          maxLength={200}
          disabled={pending}
          onChange={(event) => setField("contact", event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-billing`}>Billing address</label>
        <textarea
          id={`${prefix}-billing`}
          rows={2}
          value={values.billingAddress}
          maxLength={2000}
          disabled={pending}
          onChange={(event) => setField("billingAddress", event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-delivery`}>Delivery address</label>
        <textarea
          id={`${prefix}-delivery`}
          rows={2}
          value={values.deliveryAddress}
          maxLength={2000}
          disabled={pending}
          onChange={(event) => setField("deliveryAddress", event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-terms`}>Terms</label>
        <textarea
          id={`${prefix}-terms`}
          rows={2}
          value={values.terms}
          maxLength={2000}
          disabled={pending}
          onChange={(event) => setField("terms", event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-document`}>PO document attachment ID</label>
        <input
          id={`${prefix}-document`}
          value={values.documentAttachmentId}
          disabled={pending}
          placeholder="Attachment UUID (optional)"
          onChange={(event) =>
            setField("documentAttachmentId", event.target.value)
          }
        />
        {fieldError("document_attachment_id") ? (
          <span className="field-error">
            {fieldError("document_attachment_id")}
          </span>
        ) : null}
      </div>

      <fieldset className="po-lines-fieldset">
        <legend>PO lines</legend>
        {values.lines.map((line, index) => (
          <div className="po-line-row" key={index}>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-desc`}>
                Description (required)
              </label>
              <input
                id={`${prefix}-line-${index}-desc`}
                value={line.description}
                disabled={pending}
                onChange={(event) =>
                  setLine(index, "description", event.target.value)
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-hsn`}>HSN / SAC</label>
              <input
                id={`${prefix}-line-${index}-hsn`}
                value={line.hsn_sac}
                disabled={pending}
                onChange={(event) =>
                  setLine(index, "hsn_sac", event.target.value)
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-qty`}>Qty</label>
              <input
                id={`${prefix}-line-${index}-qty`}
                value={line.quantity}
                inputMode="decimal"
                disabled={pending}
                onChange={(event) =>
                  setLine(index, "quantity", event.target.value)
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-rate`}>Rate (₹)</label>
              <input
                id={`${prefix}-line-${index}-rate`}
                value={line.rate}
                inputMode="decimal"
                disabled={pending}
                onChange={(event) => setLine(index, "rate", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-discount`}>
                Discount (₹)
              </label>
              <input
                id={`${prefix}-line-${index}-discount`}
                value={line.discount}
                inputMode="decimal"
                disabled={pending}
                onChange={(event) =>
                  setLine(index, "discount", event.target.value)
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-gst`}>GST %</label>
              <input
                id={`${prefix}-line-${index}-gst`}
                value={line.gst}
                inputMode="decimal"
                disabled={pending}
                onChange={(event) => setLine(index, "gst", event.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => removeLine(index)}
              disabled={pending || values.lines.length <= 1}
              aria-label={`Remove PO line ${index + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
        {fieldError("lines") || fieldError("hsn_sac") || fieldError("quantity") ? (
          <p className="field-error" role="alert">
            {fieldError("lines") ?? fieldError("hsn_sac") ?? fieldError("quantity")}
          </p>
        ) : null}
        <button
          type="button"
          className="btn"
          onClick={addLine}
          disabled={pending}
        >
          Add line
        </button>
      </fieldset>

      <div className="decision-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending
            ? "Saving purchase order…"
            : mode === "create"
              ? "Capture purchase order"
              : "Save PO changes"}
        </button>
      </div>
    </form>
  );
}
