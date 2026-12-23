// G10 / MDA-016..019, MDA-292: pure helpers for the equipment model review
// queue (filters/returnTo, outcome labels, validation, error mapping, card
// formatting).

import type { Equipment } from "../domain/types";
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

// --- Queue filters / returnTo ------------------------------------------------

export const REVIEW_QUEUE_LIMIT = 50;

export interface ReviewQueueFilters {
  q: string;
  cursor: string;
}

export function parseReviewQueueParams(input: {
  q?: string;
  cursor?: string;
}): {
  filters: ReviewQueueFilters;
  query: string;
  returnTo: string;
  error: string | null;
} {
  const q = (input.q ?? "").trim().slice(0, 200);
  const rawCursor = (input.cursor ?? "").trim();
  const cursor = rawCursor && isLedgerCursor(rawCursor) ? rawCursor : "";
  const error =
    rawCursor && !cursor
      ? "The page cursor is not valid. Start from the newest pending equipment."
      : null;
  const api = new URLSearchParams();
  api.set("model_review_state", "pending");
  api.set("limit", String(REVIEW_QUEUE_LIMIT));
  if (q) api.set("q", q);
  if (cursor) api.set("cursor", cursor);
  const page = new URLSearchParams();
  if (q) page.set("q", q);
  if (cursor) page.set("cursor", cursor);
  const returnTo = page.toString()
    ? `/equipment/review?${page.toString()}`
    : "/equipment/review";
  return { filters: { q, cursor }, query: api.toString(), returnTo, error };
}

export function buildReviewQueueHref(input: {
  q?: string;
  cursor?: string | null;
}): string {
  const params = new URLSearchParams();
  const q = (input.q ?? "").trim();
  if (q) params.set("q", q);
  if (input.cursor && isLedgerCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  const query = params.toString();
  return query ? `/equipment/review?${query}` : "/equipment/review";
}

/** Only same-page /equipment/review q/cursor context is accepted. */
export function sanitizeReviewReturnTo(raw: string | null | undefined): string {
  if (!raw || raw.length > 600) return "/equipment/review";
  const withoutHash = raw.split("#")[0] ?? "";
  const [path, query = ""] = withoutHash.split("?", 2);
  if (path !== "/equipment/review") return "/equipment/review";
  const params = new URLSearchParams(query);
  const q = (params.get("q") ?? "").trim().slice(0, 200);
  const rawCursor = (params.get("cursor") ?? "").trim();
  const cursor = rawCursor && isLedgerCursor(rawCursor) ? rawCursor : "";
  const out = new URLSearchParams();
  if (q) out.set("q", q);
  if (cursor) out.set("cursor", cursor);
  const text = out.toString();
  return text ? `/equipment/review?${text}` : "/equipment/review";
}

export function buildReviewSuccessRedirect(input: {
  returnTo?: string | null;
  decision: ModelReviewDecision;
  equipmentLabel?: string | null;
  modelLabel?: string | null;
}): string {
  const base = sanitizeReviewReturnTo(input.returnTo);
  const url = new URL(base, "http://review.local");
  url.searchParams.set("reviewed", input.decision);
  const label = (input.equipmentLabel ?? "").trim().slice(0, 200);
  if (label) url.searchParams.set("equipment_label", label);
  const modelLabel = (input.modelLabel ?? "").trim().slice(0, 200);
  if (modelLabel) url.searchParams.set("model_label", modelLabel);
  return `${url.pathname}${url.search}#review-queue`;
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
