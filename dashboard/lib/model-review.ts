// G10 / MDA-016..027, MDA-292/293/295/296: pure helpers for the equipment
// model review queue (tabs/order/cursor trail, returnTo, trusted outcome
// validation, staleness, searchable model-picker helpers and card formatting).

import type { Equipment, Model } from "../domain/types";
import { isLedgerCursor } from "./inventory-ledger";

export type ModelReviewDecision = "link" | "approve_text" | "reject";

export interface ModelReviewOption {
  value: ModelReviewDecision;
  label: string;
  shortLabel: string;
  consequence: string;
  banner: string;
}

export const MODEL_REVIEW_OPTIONS: ModelReviewOption[] = [
  {
    value: "link",
    label: "Link to catalogue model — replace printed text",
    shortLabel: "Link to catalogue model",
    consequence:
      "Replaces the printed model text with the selected catalogue model name and marks the review approved.",
    banner: "linked to a catalogue model",
  },
  {
    value: "approve_text",
    label: "Approve printed text — keep free text, no catalogue link",
    shortLabel: "Approve printed text",
    consequence:
      "Keeps the free-text model printed on the nameplate and marks the review approved; no catalogue model is linked.",
    banner: "approved as printed",
  },
  {
    value: "reject",
    label: "Reject printed text — flag for correction",
    shortLabel: "Reject printed text",
    consequence:
      "Flags the printed model text as rejected so the field team must correct it; a reason is required.",
    banner: "rejected",
  },
];

export function isModelReviewDecision(
  value: string,
): value is ModelReviewDecision {
  return MODEL_REVIEW_OPTIONS.some((option) => option.value === value);
}

export function modelReviewOption(
  decision: string,
): ModelReviewOption | null {
  return MODEL_REVIEW_OPTIONS.find((option) => option.value === decision) ?? null;
}

export function modelReviewDecisionLabel(decision: string): string {
  return modelReviewOption(decision)?.shortLabel ?? decision;
}

export function modelReviewDecisionConsequence(decision: string): string {
  return modelReviewOption(decision)?.consequence ?? "";
}

export function modelReviewBannerText(decision: string): string | null {
  return modelReviewOption(decision)?.banner ?? null;
}

export function modelReviewStateLabel(state: string): string {
  const labels: Record<string, string> = {
    not_required: "Not required",
    pending: "Pending review",
    approved: "Approved",
    rejected: "Rejected",
  };
  return labels[state] ?? state;
}

export function reviewStatusTone(state: string): string {
  if (state === "approved") return "approved";
  if (state === "rejected") return "rejected";
  if (state === "pending") return "pending";
  return "neutral";
}

export interface ModelReviewFieldErrors {
  decision?: string;
  modelId?: string;
  note?: string;
  form?: string;
}

export interface ModelReviewState {
  error: string | null;
  fieldErrors: ModelReviewFieldErrors;
}

export const INITIAL_MODEL_REVIEW_STATE: ModelReviewState = {
  error: null,
  fieldErrors: {},
};

export function validateModelReviewInput(input: {
  decision: string;
  modelId?: string | null;
  note?: string | null;
}): ModelReviewFieldErrors {
  const errors: ModelReviewFieldErrors = {};
  if (!input.decision) {
    errors.decision = "Choose a review decision before submitting.";
    return errors;
  }
  if (!isModelReviewDecision(input.decision)) {
    errors.decision = "Choose a valid review decision.";
    return errors;
  }
  const modelId = (input.modelId ?? "").trim();
  const note = (input.note ?? "").trim();
  if (input.decision === "link" && !modelId) {
    errors.modelId = "Choose a catalogue model to link.";
  }
  if (input.decision === "reject" && !note) {
    errors.note =
      "Add a note explaining why the printed model text is rejected.";
  }
  if (note.length > 500) {
    errors.note = "Review note must be 500 characters or fewer.";
  }
  return errors;
}

export function modelReviewErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): ModelReviewState {
  const fieldErrors: ModelReviewFieldErrors = {};
  for (const field of input.fields ?? []) {
    const message = (field.message ?? "").trim();
    if (!message) continue;
    if (field.field === "decision") {
      fieldErrors.decision = fieldErrors.decision ?? message;
    } else if (field.field === "model_id" || field.field === "modelId") {
      fieldErrors.modelId = fieldErrors.modelId ?? message;
    } else if (field.field === "note") {
      fieldErrors.note = fieldErrors.note ?? message;
    } else {
      fieldErrors.form = fieldErrors.form ?? message;
    }
  }
  const code = input.code ?? "";
  if (code === "FORBIDDEN") {
    return {
      error: "Your role cannot review equipment models.",
      fieldErrors,
    };
  }
  if (code === "EQUIPMENT_REVIEW_ALREADY_DECIDED") {
    return {
      error:
        "This equipment is no longer pending review — it was already decided. Reload the queue.",
      fieldErrors,
    };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: fieldErrors.form ?? null,
      fieldErrors,
    };
  }
  return {
    error:
      (input.message ?? "").trim() ||
      "The review could not be saved. Check the fields and try again.",
    fieldErrors,
  };
}

// --- Queue tabs / order / cursor trail / returnTo ---------------------------

export const REVIEW_QUEUE_LIMIT = 50;
export const MAX_REVIEW_TRAIL_LENGTH = 100;
export const REVIEW_STALE_HOURS = 48;

export const REVIEW_TAB_OPTIONS: { value: ReviewTab; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export type ReviewTab = "pending" | "approved" | "rejected" | "all";
export type ReviewOrder = "oldest" | "newest";

export const REVIEW_ORDER_OPTIONS: { value: ReviewOrder; label: string }[] = [
  { value: "oldest", label: "Oldest first" },
  { value: "newest", label: "Newest first" },
];

export function isReviewTab(value: string): value is ReviewTab {
  return REVIEW_TAB_OPTIONS.some((option) => option.value === value);
}

export function reviewTabLabel(tab: ReviewTab): string {
  return REVIEW_TAB_OPTIONS.find((option) => option.value === tab)?.label ?? tab;
}

export function defaultReviewOrder(tab: ReviewTab): ReviewOrder {
  return tab === "pending" ? "oldest" : "newest";
}

export function reviewTabCounts(
  stateCounts?: Record<string, number> | null,
): Record<ReviewTab, number | null> {
  if (!stateCounts || Object.keys(stateCounts).length === 0) {
    return { pending: null, approved: null, rejected: null, all: null };
  }
  const total = Object.values(stateCounts).reduce(
    (sum, value) => sum + (Number.isFinite(value) ? value : 0),
    0,
  );
  return {
    pending: stateCounts.pending ?? 0,
    approved: stateCounts.approved ?? 0,
    rejected: stateCounts.rejected ?? 0,
    all: total,
  };
}

function encodeReviewTrail(cursors: string[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursors));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function decodeReviewTrail(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const normalized = raw.replaceAll("-", "+").replaceAll("_", "/");
    const padded =
      normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is string =>
          typeof item === "string" && item.length > 0 && item.length <= 2048,
      )
      .slice(0, MAX_REVIEW_TRAIL_LENGTH);
  } catch {
    return [];
  }
}

const REVIEW_EQUIPMENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export interface ReviewQueueFilters {
  q: string;
  tab: ReviewTab;
  order: ReviewOrder;
  trail: string[];
  cursor: string;
  selected: string;
}

export interface ParsedReviewQueue {
  filters: ReviewQueueFilters;
  query: string;
  returnTo: string;
  page: number;
  error: string | null;
}

export function parseReviewQueueParams(input: {
  q?: string;
  tab?: string;
  order?: string;
  cursor?: string;
  trail?: string;
  equipment?: string;
}): ParsedReviewQueue {
  const q = (input.q ?? "").trim().slice(0, 200);
  const tab: ReviewTab = isReviewTab((input.tab ?? "").trim())
    ? ((input.tab ?? "").trim() as ReviewTab)
    : "pending";
  let error: string | null = null;

  let order = defaultReviewOrder(tab);
  const rawOrder = (input.order ?? "").trim().toLowerCase();
  if (rawOrder) {
    if (rawOrder === "oldest" || rawOrder === "newest") {
      order = rawOrder;
    } else {
      error = "The sort order is not valid. Showing the default order.";
    }
  }

  let trail: string[] = [];
  const rawTrail = (input.trail ?? "").trim();
  if (rawTrail) {
    const decoded = decodeReviewTrail(rawTrail);
    const valid = decoded.filter(isLedgerCursor);
    if (decoded.length > 0 && valid.length === decoded.length) {
      trail = valid;
    } else {
      error = "The page cursor is not valid. Start from the first page.";
    }
  } else {
    const rawCursor = (input.cursor ?? "").trim();
    if (rawCursor) {
      if (isLedgerCursor(rawCursor)) {
        trail = [rawCursor];
      } else {
        error = "The page cursor is not valid. Start from the first page.";
      }
    }
  }
  const cursor = trail.length > 0 ? trail[trail.length - 1] : "";

  const rawSelected = (input.equipment ?? "").trim();
  const selected = REVIEW_EQUIPMENT_ID.test(rawSelected) ? rawSelected : "";

  const api = new URLSearchParams();
  api.set("limit", String(REVIEW_QUEUE_LIMIT));
  if (q) api.set("q", q);
  if (tab !== "all") api.set("model_review_state", tab);
  api.set("order", order);
  if (cursor) api.set("cursor", cursor);

  const filters: ReviewQueueFilters = {
    q,
    tab,
    order,
    trail,
    cursor,
    selected,
  };
  return {
    filters,
    query: api.toString(),
    returnTo: buildReviewQueueHref({ q, tab, order, trail }),
    page: trail.length + 1,
    error,
  };
}

export function buildReviewQueueHref(input: {
  q?: string;
  tab?: ReviewTab;
  order?: ReviewOrder;
  trail?: string[];
  cursor?: string | null;
  equipment?: string | null;
}): string {
  const params = new URLSearchParams();
  const tab = input.tab ?? "pending";
  const q = (input.q ?? "").trim();
  if (q) params.set("q", q);
  if (tab !== "pending") params.set("tab", tab);
  if (input.order && input.order !== defaultReviewOrder(tab)) {
    params.set("order", input.order);
  }
  const trail = (input.trail ?? [])
    .filter(isLedgerCursor)
    .slice(0, MAX_REVIEW_TRAIL_LENGTH);
  if (trail.length > 0) {
    params.set("trail", encodeReviewTrail(trail));
  } else if (input.cursor && isLedgerCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  const equipment = (input.equipment ?? "").trim();
  if (equipment && REVIEW_EQUIPMENT_ID.test(equipment)) {
    params.set("equipment", equipment);
  }
  const query = params.toString();
  return query ? `/equipment/review?${query}` : "/equipment/review";
}

/** Only same-page /equipment/review context is accepted (no flash tokens). */
export function sanitizeReviewReturnTo(
  raw: string | null | undefined,
): string {
  if (!raw || raw.length > 4000) return "/equipment/review";
  const withoutHash = raw.split("#")[0] ?? "";
  const [path, query = ""] = withoutHash.split("?", 2);
  if (path !== "/equipment/review") return "/equipment/review";
  const params = new URLSearchParams(query);
  const parsed = parseReviewQueueParams({
    q: params.get("q") ?? undefined,
    tab: params.get("tab") ?? undefined,
    order: params.get("order") ?? undefined,
    cursor: params.get("cursor") ?? undefined,
    trail: params.get("trail") ?? undefined,
  });
  return buildReviewQueueHref({
    q: parsed.filters.q,
    tab: parsed.filters.tab,
    order: parsed.filters.order,
    trail: parsed.filters.trail,
  });
}

export function buildReviewSuccessRedirect(input: {
  returnTo?: string | null;
  token: string;
}): string {
  const base = sanitizeReviewReturnTo(input.returnTo);
  const url = new URL(base, "http://review.local");
  const token = (input.token ?? "").trim();
  if (token) url.searchParams.set("reviewed_token", token);
  return `${url.pathname}${url.search}#review-queue`;
}

export function reviewPageSummary(
  page: number,
  itemCount: number,
  totalCount: number | null | undefined,
): string {
  if (typeof totalCount === "number" && totalCount === 0) return "0 equipment records";
  const start = (page - 1) * REVIEW_QUEUE_LIMIT + 1;
  if (itemCount === 0) return `Page ${page} · no rows on this page`;
  const end =
    typeof totalCount === "number"
      ? Math.min(start + itemCount - 1, totalCount)
      : start + itemCount - 1;
  if (typeof totalCount !== "number") {
    return `Page ${page} · showing ${start}–${end}`;
  }
  const totalPages = Math.max(1, Math.ceil(totalCount / REVIEW_QUEUE_LIMIT));
  return `Page ${page} of ${totalPages} · showing ${start}–${end} of ${totalCount} equipment records`;
}

// --- Staleness --------------------------------------------------------------

export function reviewPendingAgeHours(
  createdAt: string,
  now: number = Date.now(),
): number {
  const timestamp = new Date(createdAt).getTime();
  if (Number.isNaN(timestamp)) return 0;
  return Math.max(0, (now - timestamp) / 3_600_000);
}

export function isReviewStale(
  equipment: Pick<Equipment, "model_review_state" | "created_at">,
  now: number = Date.now(),
): boolean {
  return (
    equipment.model_review_state === "pending" &&
    reviewPendingAgeHours(equipment.created_at, now) >= REVIEW_STALE_HOURS
  );
}

export function reviewPendingCue(
  equipment: Pick<Equipment, "model_review_state" | "created_at">,
  now: number = Date.now(),
): string | null {
  if (equipment.model_review_state !== "pending") return null;
  const hours = reviewPendingAgeHours(equipment.created_at, now);
  if (hours >= REVIEW_STALE_HOURS) {
    return `Pending ${Math.floor(hours / 24)}d (over 48h)`;
  }
  return `Pending ${Math.max(0, Math.floor(hours))}h`;
}

// --- Model picker helpers ---------------------------------------------------

export function modelOptionLabel(
  model: Pick<Model, "name" | "product_code">,
): string {
  return `${model.name} (${model.product_code})`;
}

function normalizeLoose(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export interface FilteredModelOptions {
  models: Model[];
  brandFiltered: boolean;
  brandLabel: string;
  poolCount: number;
}

export function filterModelOptions(
  models: Model[],
  input: { make?: string | null; query?: string; showAllBrands?: boolean },
): FilteredModelOptions {
  const active = models.filter((model) => model.active !== false);
  const make = normalizeLoose(input.make);
  const brandMatches = make
    ? active.filter((model) => normalizeLoose(model.brand) === make)
    : [];
  const brandFiltered =
    Boolean(make) && !input.showAllBrands && brandMatches.length > 0;
  const pool = brandFiltered ? brandMatches : active;
  const query = normalizeLoose(input.query);
  const filtered = query
    ? pool.filter(
        (model) =>
          normalizeLoose(model.name).includes(query) ||
          normalizeLoose(model.product_code).includes(query) ||
          normalizeLoose(model.brand).includes(query),
      )
    : pool;
  const sorted = [...filtered].sort((a, b) => {
    const brandCompare = (normalizeLoose(a.brand) || "~").localeCompare(
      normalizeLoose(b.brand) || "~",
    );
    if (brandCompare !== 0) return brandCompare;
    return a.name.localeCompare(b.name);
  });
  return {
    models: sorted,
    brandFiltered,
    brandLabel: brandFiltered ? brandMatches[0]?.brand ?? input.make ?? "" : "",
    poolCount: pool.length,
  };
}

export function groupModelsByBrand(
  models: Model[],
): { brand: string; models: Model[] }[] {
  const groups = new Map<string, Model[]>();
  for (const model of models) {
    const brand = model.brand?.trim() || "No brand";
    const list = groups.get(brand) ?? [];
    list.push(model);
    groups.set(brand, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([brand, list]) => ({ brand, models: list }));
}

export function obviousModelMatch(
  models: Model[],
  equipment: Pick<Equipment, "make" | "model_text">,
): Model | null {
  const active = models.filter((model) => model.active !== false);
  const text = normalizeLoose(equipment.model_text);
  if (text) {
    const exact = active.filter(
      (model) =>
        normalizeLoose(model.name) === text ||
        normalizeLoose(model.product_code) === text,
    );
    if (exact.length === 1) return exact[0];
  }
  const make = normalizeLoose(equipment.make);
  if (make) {
    const brandMatches = active.filter(
      (model) => normalizeLoose(model.brand) === make,
    );
    if (brandMatches.length === 1) return brandMatches[0];
  }
  return null;
}

// --- Card formatting ---------------------------------------------------------

export function equipmentReviewLabel(
  equipment: Pick<
    Equipment,
    "make" | "model_text" | "model_code" | "model_name" | "serial_number"
  >,
): string {
  const model =
    equipment.model_text?.trim() ||
    equipment.model_code?.trim() ||
    equipment.model_name?.trim() ||
    "";
  const parts = [
    equipment.make?.trim() || "",
    model,
    equipment.serial_number?.trim()
      ? `SN ${equipment.serial_number.trim()}`
      : "",
  ].filter(Boolean);
  return parts.join(" · ") || "Equipment";
}

export function equipmentCentreLabel(
  equipment: Pick<Equipment, "centre_name">,
): string {
  return equipment.centre_name?.trim() || "Centre unavailable";
}

export function formatEquipmentDate(
  value: string | null | undefined,
): string {
  if (!value) return "—";
  const text = value.trim();
  if (!text) return "—";
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text,
  );
  if (Number.isNaN(parsed.getTime())) return text;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(parsed);
}

export function nameplateAttachmentHref(attachmentId: string): string {
  return `/api/attachments/${encodeURIComponent(attachmentId)}`;
}
