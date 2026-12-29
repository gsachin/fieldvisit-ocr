"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import {
  searchQuotationMaterialsAction,
  searchQuotationServicesAction,
} from "@/app/(app)/commercial/quotations/actions";

export interface QuotationMaterialChoice {
  id: string;
  label: string;
  code?: string;
  name?: string | null;
  description?: string | null;
  unit?: string | null;
  hsn_sac?: string | null;
  gst_rate_bp?: number | null;
  unit_price_minor?: number | null;
  price_visible?: boolean;
}

export interface QuotationServiceChoice {
  id: string;
  label: string;
  code?: string;
  name?: string | null;
  description?: string | null;
  sac_code?: string | null;
  hsn_sac?: string | null;
  gst_rate_bp?: number | null;
  standard_charge_paise?: number | null;
  price_visible?: boolean;
}

export type QuotationPickerKind = "material" | "service";
type PickerChoice = QuotationMaterialChoice | QuotationServiceChoice;

export interface QuotationPickerPatch {
  material_id?: string;
  service_id?: string;
  description?: string;
  hsn_sac?: string;
  unit?: string;
  rate?: string;
  gst?: string;
}

const DEBOUNCE_MS = 300;
const LEGACY_ECHO_SUFFIX = " (not in current master search)";
const FREE_TEXT_LABEL = "Free-text line (no service master)";

function rupeesFromMinor(minor: number | null | undefined): string {
  if (minor === null || minor === undefined || !Number.isFinite(minor)) {
    return "";
  }
  return (minor / 100).toFixed(2);
}

function percentFromBp(bp: number | null | undefined): string {
  if (bp === null || bp === undefined || !Number.isFinite(bp)) {
    return "";
  }
  const percent = bp / 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(2);
}

function choiceKindLabel(kind: QuotationPickerKind): string {
  return kind === "material" ? "material" : "service";
}

function searchFailureCopy(kind: QuotationPickerKind): string {
  return kind === "material"
    ? "Material search failed. Check your connection and try again."
    : "Service search failed. Check your connection and try again.";
}

function choiceDescription(
  kind: QuotationPickerKind,
  choice: PickerChoice,
): string {
  if (kind === "material") {
    const material = choice as QuotationMaterialChoice;
    return (material.description ?? material.name ?? "").trim();
  }
  const service = choice as QuotationServiceChoice;
  return (service.name ?? service.description ?? "").trim();
}

function choiceHsn(kind: QuotationPickerKind, choice: PickerChoice): string {
  if (kind === "material") {
    return (choice as QuotationMaterialChoice).hsn_sac ?? "";
  }
  const service = choice as QuotationServiceChoice;
  return (service.sac_code ?? service.hsn_sac ?? "").trim();
}

function choiceMoney(
  kind: QuotationPickerKind,
  choice: PickerChoice,
): { rate: string; gst: string; masked: boolean } {
  if (choice.price_visible === false) {
    return { rate: "", gst: "", masked: true };
  }
  if (kind === "material") {
    const material = choice as QuotationMaterialChoice;
    const rate = rupeesFromMinor(material.unit_price_minor);
    const gst = percentFromBp(material.gst_rate_bp);
    return { rate, gst, masked: rate === "" && gst === "" };
  }
  const service = choice as QuotationServiceChoice;
  const rate = rupeesFromMinor(service.standard_charge_paise);
  const gst = percentFromBp(service.gst_rate_bp);
  return { rate, gst, masked: rate === "" && gst === "" };
}

export function QuotationPickerField({
  kind,
  id,
  label,
  placeholder,
  disabled,
  selectedId,
  onClear,
  onChoose,
}: {
  kind: QuotationPickerKind;
  id: string;
  label: string;
  placeholder: string;
  disabled: boolean;
  selectedId: string;
  onClear: () => void;
  onChoose: (patch: QuotationPickerPatch) => void;
}) {
  const [query, setQuery] = useState(() =>
    selectedId ? `${selectedId}${LEGACY_ECHO_SUFFIX}` : "",
  );
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PickerChoice[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<
    { tone: "selected"; label: string } | { tone: "masked" } | null
  >(null);
  const [lastTerm, setLastTerm] = useState("");

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);
  const listboxId = `${id}-listbox`;
  const hintId = `${id}-hint`;
  const statusId = `${id}-status`;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      seqRef.current += 1;
    };
  }, []);

  function clearTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function runSearch(rawTerm: string) {
    clearTimer();
    const term = rawTerm.trim();
    if (!term) return;
    const seq = ++seqRef.current;
    setLastTerm(term);
    setLoading(true);
    setError(null);
    const request =
      kind === "material"
        ? searchQuotationMaterialsAction(term)
        : searchQuotationServicesAction(term);
    Promise.resolve(request)
      .then((result) => {
        if (seq !== seqRef.current) return;
        setLoading(false);
        if (result.error) {
          setError(result.error);
          setOptions([]);
          return;
        }
        const items = (result.items ?? []) as PickerChoice[];
        setOptions(items);
        setOpen(true);
        setActiveIndex(kind === "service" && items.length > 0 ? 1 : 0);
      })
      .catch((caught: unknown) => {
        if (seq !== seqRef.current) return;
        setLoading(false);
        setOptions([]);
        setError(
          caught instanceof Error && caught.message
            ? caught.message
            : searchFailureCopy(kind),
        );
      });
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    setOpen(true);
    setActiveIndex(0);
    setNotice(null);
    setError(null);
    setLoading(false);
    setOptions([]);
    onClear();
    clearTimer();
    seqRef.current += 1;
    const term = value.trim();
    if (!term) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      runSearch(term);
    }, DEBOUNCE_MS);
  }

  function choose(choice: PickerChoice) {
    setOpen(false);
    setError(null);
    setOptions([]);
    const description = choiceDescription(kind, choice);
    const hsn = choiceHsn(kind, choice);
    const money = choiceMoney(kind, choice);
    if (kind === "material") {
      const material = choice as QuotationMaterialChoice;
      setQuery(material.label);
      onChoose({
        material_id: material.id,
        description,
        hsn_sac: hsn,
        unit: material.unit ?? "",
        rate: money.rate,
        gst: money.gst,
      });
    } else {
      const service = choice as QuotationServiceChoice;
      setQuery(service.label);
      onChoose({
        service_id: service.id,
        description,
        hsn_sac: hsn,
        rate: money.rate,
        gst: money.gst,
      });
    }
    setNotice(
      money.masked ? { tone: "masked" } : { tone: "selected", label: choice.label },
    );
  }

  function chooseFreeText() {
    setOpen(false);
    setError(null);
    setOptions([]);
    setQuery("");
    setNotice(null);
    onChoose({ service_id: "" });
  }

  interface OptionEntry {
    ariaId: string;
    label: string;
    hint?: string | null;
    entryKey: string;
    freeText?: boolean;
    choice?: PickerChoice;
  }

  const entries: OptionEntry[] = [];
  if (kind === "service") {
    entries.push({
      ariaId: `${id}-option-free-text`,
      label: FREE_TEXT_LABEL,
      entryKey: "free-text",
      freeText: true,
    });
  }
  for (const choice of options) {
    entries.push({
      ariaId: `${id}-option-${choice.id}`,
      label: choice.label,
      hint: choice.description ?? null,
      entryKey: choice.id,
      choice,
    });
  }
  const activeEntry = entries[activeIndex] ?? null;

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) =>
        entries.length === 0 ? 0 : Math.min(entries.length - 1, index + 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter" && open && activeEntry) {
      event.preventDefault();
      if (activeEntry.freeText) chooseFreeText();
      else if (activeEntry.choice) choose(activeEntry.choice);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const noun = choiceKindLabel(kind);
  const emptyCopy =
    kind === "material"
      ? `No materials match “${lastTerm || query.trim()}”.`
      : `No services match “${lastTerm || query.trim()}”.`;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="model-combobox">
        <input
          id={id}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeEntry ? activeEntry.ariaId : undefined}
          aria-describedby={`${hintId}${statusId ? ` ${statusId}` : ""}`}
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          onChange={(event) => handleQueryChange(event.target.value)}
        />
        {open ? (
          <ul
            id={listboxId}
            role="listbox"
            className="model-listbox"
            aria-label={kind === "material" ? "Materials" : "Services"}
          >
            {entries.length === 0 ? (
              <li role="presentation" className="model-listbox-empty">
                {error ? error : emptyCopy}
              </li>
            ) : (
              <>
                {entries.map((entry, index) => {
                  const active = index === activeIndex;
                  return (
                    <li
                      key={entry.entryKey}
                      id={entry.ariaId}
                      role="option"
                      aria-selected={false}
                      className={`model-listbox-option${active ? " is-active" : ""}`}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => {
                        if (entry.freeText) chooseFreeText();
                        else if (entry.choice) choose(entry.choice);
                      }}
                    >
                      <span>{entry.label}</span>
                      {entry.hint ? (
                        <span className="field-hint">{entry.hint}</span>
                      ) : null}
                    </li>
                  );
                })}
                {kind === "service" &&
                !loading &&
                !error &&
                lastTerm &&
                options.length === 0 ? (
                  <li role="presentation" className="model-listbox-empty">
                    {emptyCopy}
                  </li>
                ) : null}
              </>
            )}
          </ul>
        ) : null}
      </div>
      {error ? (
        <div className="banner banner-error" role="alert">
          <span>{error}</span>{" "}
          <button
            type="button"
            className="inline-link"
            onClick={() => runSearch(query)}
          >
            Retry
          </button>
        </div>
      ) : null}
      {notice?.tone === "selected" ? (
        <p className="field-hint model-selected">
          Selected: <strong>{notice.label}</strong> — rate, HSN and GST filled
          from master. Edit them before saving.
        </p>
      ) : notice?.tone === "masked" ? (
        <p className="field-hint">Price not visible in master — enter the rate.</p>
      ) : null}
      <p className="field-hint" id={hintId}>
        Type to search; use arrow keys and Enter to choose.
      </p>
      <span className="field-hint" id={statusId} role="status">
        {loading
          ? `Searching ${noun}s…`
          : lastTerm && !error && options.length > 0
            ? `${options.length} ${noun}${options.length === 1 ? "" : "s"} match “${lastTerm}”.`
            : ""}
      </span>
    </div>
  );
}
