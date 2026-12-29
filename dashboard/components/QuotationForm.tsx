"use client";

import { startTransition, useActionState, useState } from "react";

import {
  createQuotationAction,
  updateQuotationAction,
} from "@/app/(app)/commercial/quotations/[id]/actions";
import { QuotationPickerField } from "@/components/QuotationPickerField";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  emptyQuotationLine,
  parseQuotationLinesJson,
  percentToBasisPoints,
  rupeesToPaise,
  type CommercialActionState,
  type QuotationFormLine,
  type QuotationFormValues,
} from "@/lib/commercial-actions";
import { gstinValidationError } from "@/lib/indian-identifiers";

export interface QuotationFormOption {
  id: string;
  label: string;
}

const MAX_DESCRIPTION_LENGTH = 2000;

/**
 * T14/§12 web quotation preparation (create draft / edit draft) for web
 * preparers (reporting_manager, system_admin). Contingency is entered in
 * rupees and sent as integer paise; GST is calculated by the server on the
 * lines only (contingency stays outside the GST base, T14/D6).
 *
 * CQW Phase 5: part/service lines pick from searchable master-data pickers
 * (T5.2/T5.3), line money inputs are presence-conditional (T5.4) and the
 * internal reviewer note rides the same create/update payload (T5.5).
 */
export function QuotationForm({
  mode,
  quotationId,
  initial,
  tickets = [],
}: {
  mode: "create" | "edit";
  quotationId?: string;
  initial: QuotationFormValues;
  tickets?: QuotationFormOption[];
}) {
  const [state, formAction, pending] = useActionState<
    CommercialActionState,
    FormData
  >(
    mode === "create" ? createQuotationAction : updateQuotationAction,
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  const [values, setValues] = useState<QuotationFormValues>(initial);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localFieldErrors, setLocalFieldErrors] = useState<Record<string, string>>({});
  const [idempotencyKey] = useState(() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `quote-form-${Date.now()}`;
    }
  });
  const prefix = `quotation-form-${quotationId ?? "new"}`;

  function setField<K extends keyof QuotationFormValues>(
    key: K,
    value: QuotationFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setLine(index: number, patch: Partial<QuotationFormLine>) {
    setValues((current) => ({
      ...current,
      lines: current.lines.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    }));
  }

  function addLine(kind: "part" | "service") {
    setValues((current) => ({
      ...current,
      lines: [...current.lines, emptyQuotationLine(kind)],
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
    const gstinError = gstinValidationError(values.customerGstin);
    if (gstinError) {
      setLocalFieldErrors({ customer_gstin: gstinError });
      setLocalError(gstinError);
      return;
    }
    if (!values.ticketId.trim() && mode === "create") {
      setLocalError("Choose the ticket this quotation is for.");
      return;
    }
    if (values.description.length > MAX_DESCRIPTION_LENGTH) {
      const message = `Keep the internal note under ${MAX_DESCRIPTION_LENGTH} characters.`;
      setLocalFieldErrors({ description: message });
      setLocalError(message);
      return;
    }
    if (values.lines.length === 0) {
      setLocalError("Add at least one quotation line.");
      return;
    }
    const payloadLines: Record<string, unknown>[] = [];
    for (const [index, line] of values.lines.entries()) {
      const label = `Line ${index + 1}`;
      const quantity = Number(line.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setLocalError(`${label} needs a quantity greater than 0.`);
        return;
      }
      const payloadLine: Record<string, unknown> = {
        kind: line.kind,
        material_id: line.kind === "part" ? line.material_id.trim() : null,
        service_id:
          line.kind === "service" && line.service_id.trim()
            ? line.service_id.trim()
            : null,
        description: line.description.trim(),
        hsn_sac: line.hsn_sac.trim(),
        quantity,
        unit: line.unit.trim(),
      };
      if (line.rate.trim() !== "") {
        const ratePaise = rupeesToPaise(line.rate);
        if (ratePaise === null) {
          setLocalError(
            `${label} needs a valid rate in rupees (up to 2 decimals).`,
          );
          return;
        }
        payloadLine.rate_paise = ratePaise;
      }
      if (line.discount.trim() !== "") {
        const discountPaise = rupeesToPaise(line.discount);
        if (discountPaise === null) {
          setLocalError(`${label} needs a valid discount in rupees.`);
          return;
        }
        payloadLine.discount_paise = discountPaise;
      }
      if (line.gst.trim() !== "") {
        const gstBp = percentToBasisPoints(line.gst);
        if (gstBp === null) {
          setLocalError(
            `${label} needs a valid GST percentage between 0 and 100.`,
          );
          return;
        }
        payloadLine.gst_rate_bp = gstBp;
      }
      payloadLines.push(payloadLine);
    }
    const linesJson = JSON.stringify(payloadLines);
    const parsed = parseQuotationLinesJson(linesJson);
    if ("error" in parsed) {
      setLocalError(parsed.error);
      return;
    }
    const contingency = rupeesToPaise(values.contingency);
    if (contingency === null) {
      setLocalError("Enter the contingency in rupees (up to 2 decimals).");
      return;
    }
    const data = new FormData();
    if (mode === "create") {
      data.set("ticketId", values.ticketId.trim());
    } else {
      data.set("quotationId", quotationId ?? "");
    }
    data.set("customerGstin", values.customerGstin);
    data.set("validUntil", values.validUntil);
    data.set("terms", values.terms);
    data.set("description", values.description);
    data.set("contingency", values.contingency);
    data.set("linesJson", linesJson);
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
      {mode === "create" ? (
        <div className="field">
          <label htmlFor={`${prefix}-ticket`}>Ticket (required)</label>
          {tickets.length > 0 ? (
            <select
              id={`${prefix}-ticket`}
              value={values.ticketId}
              disabled={pending}
              aria-invalid={Boolean(fieldError("ticketId"))}
              onChange={(event) => setField("ticketId", event.target.value)}
            >
              <option value="">Select a ticket</option>
              {tickets.map((ticket) => (
                <option key={ticket.id} value={ticket.id}>
                  {ticket.label}
                </option>
              ))}
              {values.ticketId &&
              !tickets.some((ticket) => ticket.id === values.ticketId) ? (
                <option value={values.ticketId}>{values.ticketId}</option>
              ) : null}
            </select>
          ) : (
            <input
              id={`${prefix}-ticket`}
              value={values.ticketId}
              disabled={pending}
              placeholder="Ticket UUID"
              aria-invalid={Boolean(fieldError("ticketId"))}
              onChange={(event) => setField("ticketId", event.target.value)}
            />
          )}
          {fieldError("ticketId") ? (
            <span className="field-error">{fieldError("ticketId")}</span>
          ) : null}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor={`${prefix}-gstin`}>Customer GSTIN</label>
        <input
          id={`${prefix}-gstin`}
          value={values.customerGstin}
          disabled={pending}
          aria-invalid={Boolean(fieldError("customer_gstin"))}
          onChange={(event) => {
            setLocalFieldErrors((current) => {
              if (!current.customer_gstin) return current;
              const next = { ...current };
              delete next.customer_gstin;
              return next;
            });
            setField("customerGstin", event.target.value.toUpperCase());
          }}
        />
        {fieldError("customer_gstin") ? (
          <span className="field-error">{fieldError("customer_gstin")}</span>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-valid-until`}>Valid until</label>
        <input
          id={`${prefix}-valid-until`}
          type="date"
          value={values.validUntil}
          disabled={pending}
          onChange={(event) => setField("validUntil", event.target.value)}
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
        <label htmlFor={`${prefix}-description`}>
          Internal note for reviewers (optional)
        </label>
        <textarea
          id={`${prefix}-description`}
          rows={3}
          value={values.description}
          maxLength={MAX_DESCRIPTION_LENGTH}
          disabled={pending}
          aria-invalid={Boolean(fieldError("description"))}
          onChange={(event) => setField("description", event.target.value)}
        />
        <span className="field-hint">
          Internal context for the approval team — never printed on the
          customer&apos;s PDF.
        </span>
        {fieldError("description") ? (
          <span className="field-error">{fieldError("description")}</span>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-contingency`}>
          Contingency (₹) — outside GST base
        </label>
        <input
          id={`${prefix}-contingency`}
          value={values.contingency}
          inputMode="decimal"
          disabled={pending}
          aria-invalid={Boolean(fieldError("contingency_paise") || fieldError("contingency"))}
          onChange={(event) => setField("contingency", event.target.value)}
        />
        <span className="field-hint">
          Added after tax to the grand total; never included in the GST base.
        </span>
        {fieldError("contingency_paise") || fieldError("contingency") ? (
          <span className="field-error">
            {fieldError("contingency_paise") ?? fieldError("contingency")}
          </span>
        ) : null}
      </div>

      <fieldset className="po-lines-fieldset">
        <legend>Quotation lines</legend>
        {values.lines.map((line, index) => (
          <div className="po-line-row" key={index}>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-kind`}>Kind</label>
              <select
                id={`${prefix}-line-${index}-kind`}
                value={line.kind}
                disabled={pending}
                onChange={(event) =>
                  setLine(index, {
                    kind: event.target.value === "service" ? "service" : "part",
                    material_id: "",
                    service_id: "",
                  })
                }
              >
                <option value="part">Part</option>
                <option value="service">Service</option>
              </select>
            </div>
            {line.kind === "part" ? (
              <QuotationPickerField
                key={`material-${index}`}
                kind="material"
                id={`${prefix}-line-${index}-material`}
                label="Material (required)"
                placeholder="Search materials by code, name or part number"
                disabled={pending}
                selectedId={line.material_id}
                onClear={() => setLine(index, { material_id: "" })}
                onChoose={(patch) => setLine(index, patch)}
              />
            ) : (
              <QuotationPickerField
                key={`service-${index}`}
                kind="service"
                id={`${prefix}-line-${index}-service`}
                label="Service (optional)"
                placeholder="Search services by name or SAC"
                disabled={pending}
                selectedId={line.service_id}
                onClear={() => setLine(index, { service_id: "" })}
                onChoose={(patch) => setLine(index, patch)}
              />
            )}
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-desc`}>
                Description (required)
              </label>
              <input
                id={`${prefix}-line-${index}-desc`}
                value={line.description}
                disabled={pending}
                onChange={(event) =>
                  setLine(index, { description: event.target.value })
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
                  setLine(index, { hsn_sac: event.target.value })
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
                  setLine(index, { quantity: event.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`${prefix}-line-${index}-unit`}>Unit</label>
              <input
                id={`${prefix}-line-${index}-unit`}
                value={line.unit}
                disabled={pending}
                onChange={(event) =>
                  setLine(index, { unit: event.target.value })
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
                onChange={(event) => setLine(index, { rate: event.target.value })}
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
                  setLine(index, { discount: event.target.value })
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
                onChange={(event) => setLine(index, { gst: event.target.value })}
              />
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => removeLine(index)}
              disabled={pending || values.lines.length <= 1}
              aria-label={`Remove quotation line ${index + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
        {fieldError("lines") ? (
          <p className="field-error" role="alert">
            {fieldError("lines")}
          </p>
        ) : null}
        <button
          type="button"
          className="btn"
          onClick={() => addLine("part")}
          disabled={pending}
        >
          Add part line
        </button>{" "}
        <button
          type="button"
          className="btn"
          onClick={() => addLine("service")}
          disabled={pending}
        >
          Add service line
        </button>
      </fieldset>

      <div className="decision-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending
            ? "Saving quotation…"
            : mode === "create"
              ? "Create draft quotation"
              : "Save draft changes"}
        </button>
      </div>
    </form>
  );
}
