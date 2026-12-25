"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { ReportFilterOptions } from "@/domain/types";
import {
  APPROVAL_STATE_OPTIONS,
  REPORT_TAB_FIELDS,
  TXN_STATUS_OPTIONS,
  TXN_TYPE_OPTIONS,
  VISIT_STATUS_OPTIONS,
  centreOptionLabel,
  districtOptionsFromCentres,
  engineerOptionLabel,
  materialOptionLabel,
  modelOptionLabel,
  parseReportSearchParams,
  reportHref,
  serviceTypeOptionLabel,
  validateReportFilterOptions,
  withCurrentOption,
  type ReportActiveChip,
  type ReportDatePreset,
  type ReportTab,
} from "@/lib/reports";

interface PickerDefinition {
  key: string;
  label: string;
  placeholder: string;
  options: { value: string; label: string }[];
}

export interface ReportFiltersProps {
  tab: ReportTab;
  initialValues: Record<string, string>;
  options: ReportFilterOptions | null;
  fieldErrors: Record<string, string>;
  dateRangeError: string | null;
  activeChips: ReportActiveChip[];
  presets: ReportDatePreset[];
  clearAllHref: string;
  exportHrefs: { csv: string; json: string } | null;
}

function pickerDefinitions(
  tab: ReportTab,
  options: ReportFilterOptions | null,
): PickerDefinition[] {
  const centres = (options?.centres ?? []).map((option) => ({
    value: option.id,
    label: centreOptionLabel(option),
  }));
  const engineers = (options?.engineers ?? []).map((option) => ({
    value: option.id,
    label: engineerOptionLabel(option),
  }));
  if (tab === "materials") {
    return [
      {
        key: "centre_id",
        label: "Centre",
        placeholder: "Search centre by name or code",
        options: centres,
      },
      {
        key: "engineer_id",
        label: "Recorded by",
        placeholder: "Search user by name or employee code",
        options: engineers,
      },
      {
        key: "material_id",
        label: "Material",
        placeholder: "Search material by name or code",
        options: (options?.materials ?? []).map((option) => ({
          value: option.id,
          label: materialOptionLabel(option),
        })),
      },
    ];
  }
  return [
    {
      key: "centre_id",
      label: "Centre",
      placeholder: "Search centre by name or code",
      options: centres,
    },
    {
      key: "engineer_id",
      label: "Engineer",
      placeholder: "Search engineer by name or employee code",
      options: engineers,
    },
    {
      key: "service_type_id",
      label: "Service type",
      placeholder: "Search service type",
      options: (options?.service_types ?? []).map((option) => ({
        value: option.id,
        label: serviceTypeOptionLabel(option),
      })),
    },
    {
      key: "model_id",
      label: "Model",
      placeholder: "Search model by name or product code",
      options: (options?.models ?? []).map((option) => ({
        value: option.id,
        label: modelOptionLabel(option),
      })),
    },
  ];
}

function initialQueries(
  pickers: PickerDefinition[],
  values: Record<string, string>,
): Record<string, string> {
  const queries: Record<string, string> = {};
  for (const picker of pickers) {
    const selected = values[picker.key];
    const match = picker.options.find((option) => option.value === selected);
    queries[picker.key] = match?.label ?? "";
  }
  return queries;
}

export function ReportFilters({
  tab,
  initialValues,
  options,
  fieldErrors,
  dateRangeError,
  activeChips,
  presets,
  clearAllHref,
  exportHrefs,
}: ReportFiltersProps) {
  const router = useRouter();
  const pickers = pickerDefinitions(tab, options);
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [pickerQueries, setPickerQueries] = useState<Record<string, string>>(
    () => initialQueries(pickers, initialValues),
  );
  const [errors, setErrors] = useState<Record<string, string>>(fieldErrors);
  const [rangeError, setRangeError] = useState<string | null>(dateRangeError);

  function clearFieldError(key: string) {
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateValue(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    clearFieldError(key);
    if (key === "date_from" || key === "date_to") setRangeError(null);
  }

  function handlePickerChange(picker: PickerDefinition, query: string) {
    setPickerQueries((current) => ({ ...current, [picker.key]: query }));
    const normalized = query.trim().toLowerCase();
    const match = normalized
      ? picker.options.find(
          (option) => option.label.trim().toLowerCase() === normalized,
        )
      : undefined;
    setValues((current) => ({
      ...current,
      [picker.key]: match ? match.value : "",
    }));
    clearFieldError(picker.key);
  }

  function clearField(key: string) {
    const nextValues = { ...values, [key]: "" };
    if (pickers.some((picker) => picker.key === key)) {
      setPickerQueries((current) => ({ ...current, [key]: "" }));
    }
    setValues(nextValues);
    clearFieldError(key);
    if (key === "date_from" || key === "date_to") setRangeError(null);
    router.push(reportHref(tab, nextValues));
  }

  function clearDates() {
    const nextValues = { ...values, date_from: "", date_to: "" };
    setValues(nextValues);
    clearFieldError("date_from");
    clearFieldError("date_to");
    setRangeError(null);
    router.push(reportHref(tab, nextValues));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseReportSearchParams(tab, values);
    const nextErrors: Record<string, string> = { ...parsed.errors };
    for (const picker of pickers) {
      const query = (pickerQueries[picker.key] ?? "").trim();
      if (query && !values[picker.key]) {
        nextErrors[picker.key] =
          "Choose an option from the search list or clear the search.";
      }
    }
    if (options) {
      const optionErrors = validateReportFilterOptions(tab, values, options);
      for (const [key, message] of Object.entries(optionErrors)) {
        if (!(key in nextErrors)) nextErrors[key] = message;
      }
    }
    if (Object.keys(nextErrors).length > 0 || parsed.dateRangeError) {
      setErrors(nextErrors);
      setRangeError(parsed.dateRangeError);
      return;
    }
    const sanitized: Record<string, string> = {};
    for (const key of REPORT_TAB_FIELDS[tab]) {
      const value = values[key]?.trim();
      if (value) sanitized[key] = value;
    }
    setErrors({});
    setRangeError(null);
    router.push(reportHref(tab, sanitized));
  }

  function errorMessage(key: string): string | null {
    return errors[key] ?? null;
  }

  function describedBy(key: string, extraIds: string[] = []): string | undefined {
    const ids = [...extraIds];
    if (errors[key]) ids.push(`report-${key}-error`);
    return ids.length ? ids.join(" ") : undefined;
  }

  function renderError(key: string) {
    const message = errorMessage(key);
    if (!message) return null;
    return (
      <p id={`report-${key}-error`} className="field-error" role="alert">
        {message}{" "}
        <button
          type="button"
          className="inline-link report-clear-field"
          onClick={() => clearField(key)}
        >
          Clear filter
        </button>
      </p>
    );
  }

  function renderPicker(picker: PickerDefinition) {
    const datalistId = `report-${picker.key}-options`;
    const error = errorMessage(picker.key);
    return (
      <div className="field report-picker" key={picker.key}>
        <label htmlFor={`report-${picker.key}`}>{picker.label}</label>
        <input
          id={`report-${picker.key}`}
          type="search"
          list={datalistId}
          value={pickerQueries[picker.key] ?? ""}
          placeholder={picker.placeholder}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(picker.key)}
          onChange={(event) =>
            handlePickerChange(picker, event.target.value)
          }
        />
        <input type="hidden" name={picker.key} value={values[picker.key] ?? ""} />
        <datalist id={datalistId}>
          {picker.options.map((option) => (
            <option key={option.value} value={option.label} />
          ))}
        </datalist>
        {renderError(picker.key)}
      </div>
    );
  }

  function renderSelect(
    key: string,
    label: string,
    allLabel: string,
    rawOptions: { value: string; label: string }[],
  ) {
    const error = errorMessage(key);
    const options = withCurrentOption(rawOptions, values[key] ?? "");
    return (
      <div className="field" key={key}>
        <label htmlFor={`report-${key}`}>{label}</label>
        <select
          id={`report-${key}`}
          name={key}
          value={values[key] ?? ""}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(key)}
          onChange={(event) => updateValue(key, event.target.value)}
        >
          <option value="">{allLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {renderError(key)}
      </div>
    );
  }

  const pickerByKey = Object.fromEntries(
    pickers.map((picker) => [picker.key, picker]),
  );
  const districtOptions = withCurrentOption(
    districtOptionsFromCentres(options),
    values.district ?? "",
    "(not in centre list)",
  );
  const dateDescribedBy = [
    errors.date_from ? "report-date_from-error" : null,
    errors.date_to ? "report-date_to-error" : null,
    rangeError ? "report-date-range-error" : null,
  ]
    .filter(Boolean)
    .join(" ");
  const hasDateError = Boolean(
    errors.date_from || errors.date_to || rangeError,
  );

  return (
    <div className="report-filters">
      <form
        className="report-filter-form"
        action="/reports"
        method="get"
        onSubmit={handleSubmit}
        noValidate
        aria-label="Filter report"
      >
        <input type="hidden" name="tab" value={tab} />
        <div className="report-filter-grid">
          <fieldset className="field report-date-group">
            <legend>Date range (UTC calendar days)</legend>
            <div className="report-date-inputs">
              <div className="field">
                <label htmlFor="date_from">From</label>
                <input
                  id="date_from"
                  name="date_from"
                  type="date"
                  value={values.date_from ?? ""}
                  aria-invalid={hasDateError ? true : undefined}
                  aria-describedby={dateDescribedBy || undefined}
                  onChange={(event) =>
                    updateValue("date_from", event.target.value)
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="date_to">To</label>
                <input
                  id="date_to"
                  name="date_to"
                  type="date"
                  value={values.date_to ?? ""}
                  aria-invalid={hasDateError ? true : undefined}
                  aria-describedby={dateDescribedBy || undefined}
                  onChange={(event) =>
                    updateValue("date_to", event.target.value)
                  }
                />
              </div>
            </div>
            {renderError("date_from")}
            {renderError("date_to")}
            {rangeError ? (
              <p id="report-date-range-error" className="field-error" role="alert">
                {rangeError}{" "}
                <button
                  type="button"
                  className="inline-link report-clear-field"
                  onClick={clearDates}
                >
                  Clear dates
                </button>
              </p>
            ) : null}
          </fieldset>

          {tab === "visits" ? (
            <>
              {renderSelect("district", "District", "All districts", districtOptions)}
              {renderSelect(
                "status",
                "Status",
                "Any status",
                VISIT_STATUS_OPTIONS,
              )}
              {renderSelect(
                "approval_state",
                "Approval state",
                "Any approval state",
                APPROVAL_STATE_OPTIONS,
              )}
              {renderPicker(pickerByKey.centre_id)}
              {renderPicker(pickerByKey.engineer_id)}
              {renderPicker(pickerByKey.service_type_id)}
              {renderPicker(pickerByKey.model_id)}
            </>
          ) : (
            <>
              {renderPicker(pickerByKey.centre_id)}
              {renderPicker(pickerByKey.engineer_id)}
              {renderPicker(pickerByKey.material_id)}
              {renderSelect(
                "transaction_type",
                "Transaction",
                "Any type",
                TXN_TYPE_OPTIONS,
              )}
              {renderSelect("status", "Status", "Any status", TXN_STATUS_OPTIONS)}
            </>
          )}
        </div>

        {options === null ? (
          <p className="field-hint report-options-warning" role="status">
            Filter options could not be loaded. Existing selections are kept;
            reload to search centres, engineers, materials, models or service
            types.
          </p>
        ) : null}

        <div className="report-presets" aria-label="Date presets">
          <span className="field-hint">Quick dates:</span>
          {presets.map((preset) => (
            <Link
              key={preset.key}
              className={`chip${preset.active ? " chip-active" : ""}`}
              href={preset.href}
              aria-current={preset.active ? "true" : undefined}
            >
              {preset.label}
            </Link>
          ))}
        </div>

        <div className="report-filter-actions">
          <button type="submit" className="btn btn-primary">
            Apply filters
          </button>
          <Link className="btn" href={clearAllHref}>
            Clear all filters
          </Link>
        </div>
      </form>

      {activeChips.length > 0 ? (
        <div
          className="commercial-active-filters report-active-filters"
          aria-label="Applied filters"
        >
          <span className="field-hint">Applied:</span>
          {activeChips.map((chip) => (
            <Link
              key={chip.key}
              className="filter-chip"
              href={chip.href}
              aria-label={`Remove filter ${chip.label}: ${chip.value}`}
            >
              {chip.label}: {chip.value}{" "}
              <span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link className="inline-link" href={clearAllHref}>
            Clear all
          </Link>
        </div>
      ) : null}

      <div className="report-export-bar">
        <div className="decision-actions">
          {exportHrefs ? (
            <>
              <Link className="btn" href={exportHrefs.csv}>
                Download CSV
              </Link>
              <Link className="btn" href={exportHrefs.json}>
                Download JSON
              </Link>
            </>
          ) : (
            <>
              <button type="button" className="btn" disabled>
                Download CSV
              </button>
              <button type="button" className="btn" disabled>
                Download JSON
              </button>
            </>
          )}
        </div>
        <p className="field-hint report-export-note">
          Export all rows matching filters (max 10,000). CSV and JSON
          downloads include dated filenames and{" "}
          <code>X-Export-Truncated</code>, <code>X-Export-Row-Count</code>,{" "}
          <code>X-Export-Row-Cap</code>, <code>X-Export-Scope</code> and{" "}
          <code>X-Export-Scope-Label</code> headers; the JSON download also
          includes <code>row_count</code>, <code>row_cap</code>,{" "}
          <code>truncated</code> and <code>scope</code>. When truncated, narrow
          the filters.{" "}
          {tab === "visits"
            ? "Export includes additional columns not shown on screen: Approval state, Completed at."
            : "Export includes an additional column not shown on screen: Approved at."}
        </p>
      </div>
    </div>
  );
}
