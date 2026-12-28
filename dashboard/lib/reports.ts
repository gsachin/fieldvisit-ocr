import type {
  MaterialQuantityTotal,
  ReportCentreOption,
  ReportEngineerOption,
  ReportFilterOptions,
  ReportMaterialOption,
  ReportModelOption,
  ReportScopeInfo,
  ReportServiceTypeOption,
} from "../domain/types";
import { statusLabel } from "./format";

export const REPORT_TABS = ["visits", "materials"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];
export const REPORT_PAGE_SIZE = 100;
export const MAX_TRAIL_LENGTH = 100;

export const VISIT_STATUSES = [
  "draft",
  "submitted",
  "pending_approval",
  "approved",
  "in_progress",
  "awaiting_information",
  "completed",
  "rejected",
  "cancelled",
] as const;
export const APPROVAL_STATES = [
  "not_required",
  "pending",
  "approved",
  "rejected",
  "returned",
] as const;
export const TXN_TYPES = [
  "used",
  "damaged",
  "returned",
  "replaced",
  "adjustment",
  "opening",
  "received",
  "transfer_out",
  "transfer_in",
  "issued",
  "issue_reversed",
] as const;
export const TXN_STATUSES = ["proposed", "approved", "rejected"] as const;

const TXN_TYPE_LABELS: Record<string, string> = {
  used: "Used",
  damaged: "Damaged",
  returned: "Field return",
  replaced: "Replaced",
  adjustment: "Adjustment",
  opening: "Opening stock",
  received: "Supplier receipt",
  transfer_out: "Transfer out",
  transfer_in: "Transfer in",
  issued: "Parts issue",
  issue_reversed: "Issue reversal",
};

export function txnTypeLabel(value: string): string {
  return TXN_TYPE_LABELS[value] ?? statusLabel(value);
}

export const VISIT_STATUS_OPTIONS = VISIT_STATUSES.map((value) => ({
  value,
  label: statusLabel(value),
}));
export const APPROVAL_STATE_OPTIONS = APPROVAL_STATES.map((value) => ({
  value,
  label: statusLabel(value),
}));
export const TXN_TYPE_OPTIONS = TXN_TYPES.map((value) => ({
  value,
  label: txnTypeLabel(value),
}));
export const TXN_STATUS_OPTIONS = TXN_STATUSES.map((value) => ({
  value,
  label: statusLabel(value),
}));

export const REPORT_TAB_FIELDS: Record<ReportTab, readonly string[]> = {
  visits: [
    "date_from",
    "date_to",
    "district",
    "centre_id",
    "engineer_id",
    "model_id",
    "service_type_id",
    "status",
    "approval_state",
  ],
  materials: [
    "date_from",
    "date_to",
    "centre_id",
    "engineer_id",
    "material_id",
    "transaction_type",
    "status",
  ],
};

export const REPORT_FIELD_LABELS: Record<string, string> = {
  date_from: "From",
  date_to: "To",
  district: "District",
  centre_id: "Centre",
  engineer_id: "Engineer",
  model_id: "Model",
  service_type_id: "Service type",
  material_id: "Material",
  status: "Status",
  transaction_type: "Transaction",
  approval_state: "Approval state",
};

const UUID_FIELDS = new Set([
  "centre_id",
  "engineer_id",
  "model_id",
  "service_type_id",
  "material_id",
]);

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isReportDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function isReportUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function reportTab(tabParam: string | undefined): ReportTab {
  return tabParam === "materials" ? "materials" : "visits";
}

function emptyValues(tab: ReportTab): Record<string, string> {
  const values: Record<string, string> = {};
  for (const key of REPORT_TAB_FIELDS[tab]) values[key] = "";
  return values;
}

function encodeTrail(cursors: string[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursors));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function decodeReportTrail(raw: string | undefined | null): string[] {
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
      .slice(0, MAX_TRAIL_LENGTH);
  } catch {
    return [];
  }
}

export interface ParsedReportFilters {
  tab: ReportTab;
  values: Record<string, string>;
  /** Valid, non-empty filters that may be sent to the API/export. */
  filters: Record<string, string>;
  errors: Record<string, string>;
  dateRangeError: string | null;
  trail: string[];
  currentCursor: string;
  page: number;
}

export function parseReportSearchParams(
  tabParam: string | undefined,
  params: Record<string, string | undefined>,
): ParsedReportFilters {
  const tab = reportTab(tabParam);
  const values = emptyValues(tab);
  for (const key of REPORT_TAB_FIELDS[tab]) {
    values[key] = (params[key] ?? "").trim();
  }
  const errors: Record<string, string> = {};

  let fromValid = true;
  let toValid = true;
  if (values.date_from && !isReportDate(values.date_from)) {
    errors.date_from = "Enter a valid From date (YYYY-MM-DD).";
    fromValid = false;
  }
  if (values.date_to && !isReportDate(values.date_to)) {
    errors.date_to = "Enter a valid To date (YYYY-MM-DD).";
    toValid = false;
  }
  let dateRangeError: string | null = null;
  if (
    fromValid &&
    toValid &&
    values.date_from &&
    values.date_to &&
    values.date_from > values.date_to
  ) {
    dateRangeError = "From date must be on or before To date.";
  }

  if (values.district && values.district.length > 120) {
    errors.district = "District must be 120 characters or fewer.";
  }
  if (values.status) {
    const allowed: readonly string[] =
      tab === "materials" ? TXN_STATUSES : VISIT_STATUSES;
    if (!allowed.includes(values.status)) {
      errors.status =
        tab === "materials"
          ? `Status '${values.status}' is not valid for material transactions. Clear this filter or choose a listed status.`
          : `Status '${values.status}' is not valid for visits. Clear this filter or choose a listed status.`;
    }
  }
  if (tab === "materials" && values.transaction_type) {
    if (!(TXN_TYPES as readonly string[]).includes(values.transaction_type)) {
      errors.transaction_type = `Transaction type '${values.transaction_type}' is not valid. Clear this filter or choose a listed type.`;
    }
  }
  if (tab === "visits" && values.approval_state) {
    if (!(APPROVAL_STATES as readonly string[]).includes(values.approval_state)) {
      errors.approval_state = `Approval state '${values.approval_state}' is not valid. Clear this filter or choose a listed approval state.`;
    }
  }
  for (const key of REPORT_TAB_FIELDS[tab]) {
    if (!UUID_FIELDS.has(key)) continue;
    const value = values[key];
    if (value && !isReportUuid(value)) {
      const label = REPORT_FIELD_LABELS[key] ?? key;
      errors[key] = `${label} selection is not valid. Clear this filter and choose an option from the list.`;
    }
  }

  let trail = decodeReportTrail(params.trail);
  if (trail.length === 0 && (params.cursor ?? "").trim()) {
    trail = [params.cursor!.trim()];
  }
  const currentCursor = trail.length ? trail[trail.length - 1] : "";

  const filters: Record<string, string> = {};
  for (const key of REPORT_TAB_FIELDS[tab]) {
    if (errors[key]) continue;
    if ((key === "date_from" || key === "date_to") && dateRangeError) continue;
    if (values[key]) filters[key] = values[key];
  }

  return {
    tab,
    values,
    filters,
    errors,
    dateRangeError,
    trail,
    currentCursor,
    page: trail.length + 1,
  };
}

export function reportHref(
  tab: ReportTab,
  filters: Record<string, string>,
  options: { trail?: string[] } = {},
): string {
  const query = new URLSearchParams();
  query.set("tab", tab);
  for (const key of REPORT_TAB_FIELDS[tab]) {
    const value = filters[key]?.trim();
    if (value) query.set(key, value);
  }
  if (options.trail && options.trail.length > 0) {
    query.set("trail", encodeTrail(options.trail.slice(0, MAX_TRAIL_LENGTH)));
  }
  return `/reports?${query.toString()}`;
}

/** Tab links carry only the shared date range (RM-065/RM-075). */
export function reportTabHref(
  targetTab: ReportTab,
  values: Record<string, string>,
): string {
  const query = new URLSearchParams();
  query.set("tab", targetTab);
  for (const key of ["date_from", "date_to"]) {
    const value = values[key]?.trim();
    if (value) query.set(key, value);
  }
  return `/reports?${query.toString()}`;
}

export function reportApiQuery(
  tab: ReportTab,
  filters: Record<string, string>,
  options: { cursor?: string; limit?: number } = {},
): string {
  const query = new URLSearchParams();
  for (const key of REPORT_TAB_FIELDS[tab]) {
    const value = filters[key]?.trim();
    if (value) query.set(key, value);
  }
  if (options.cursor) query.set("cursor", options.cursor);
  query.set("limit", String(options.limit ?? REPORT_PAGE_SIZE));
  return query.toString();
}

export function reportExportHref(
  tab: ReportTab,
  filters: Record<string, string>,
  format: "csv" | "json",
): string {
  const query = new URLSearchParams();
  for (const key of REPORT_TAB_FIELDS[tab]) {
    const value = filters[key]?.trim();
    if (value) query.set(key, value);
  }
  query.set("format", format);
  return `/api/exports/${tab}?${query.toString()}`;
}

export function filtersWithoutDates(
  tab: ReportTab,
  filters: Record<string, string>,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const key of REPORT_TAB_FIELDS[tab]) {
    if (key === "date_from" || key === "date_to") continue;
    if (filters[key]) next[key] = filters[key];
  }
  return next;
}

export function filterKeyLabel(
  tab: ReportTab,
  key: string,
): string {
  if (key === "engineer_id" && tab === "materials") return "Recorded by";
  return REPORT_FIELD_LABELS[key] ?? key;
}

export function centreOptionLabel(option: ReportCentreOption): string {
  return option.centre_code
    ? `${option.centre_name} (${option.centre_code})`
    : option.centre_name;
}

export function engineerOptionLabel(option: ReportEngineerOption): string {
  return option.employee_code
    ? `${option.name} (${option.employee_code})`
    : option.name;
}

export function materialOptionLabel(option: ReportMaterialOption): string {
  return `${option.name} (${option.code})${option.active ? "" : " — inactive"}`;
}

export function modelOptionLabel(option: ReportModelOption): string {
  return `${option.name} (${option.product_code})${option.active ? "" : " — inactive"}`;
}

export function serviceTypeOptionLabel(
  option: ReportServiceTypeOption,
): string {
  return `${option.label} (${option.code})${option.active ? "" : " — inactive"}`;
}

export function districtOptionsFromCentres(
  options: ReportFilterOptions | null,
): { value: string; label: string }[] {
  const districts = new Map<string, string>();
  for (const centre of options?.centres ?? []) {
    const district = centre.district?.trim();
    if (!district) continue;
    const key = district.toLowerCase();
    if (!districts.has(key)) districts.set(key, district);
  }
  return [...districts.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([, label]) => ({ value: label, label }));
}

export function canonicalDistrict(
  raw: string,
  options: ReportFilterOptions | null,
): string {
  const match = districtOptionsFromCentres(options).find(
    (option) => option.value.toLowerCase() === raw.trim().toLowerCase(),
  );
  return match ? match.value : raw;
}

export function withCurrentOption(
  options: { value: string; label: string }[],
  current: string,
  invalidSuffix = "(not valid here)",
): { value: string; label: string }[] {
  if (!current || options.some((option) => option.value === current)) {
    return options;
  }
  return [
    ...options,
    { value: current, label: `${current} ${invalidSuffix}` },
  ];
}

/**
 * Post-fetch validation: selected filter values must exist in the scoped
 * option lists so opaque IDs/unknown options are rejected inline, never sent
 * to the backend as raw errors.
 */
export function validateReportFilterOptions(
  tab: ReportTab,
  values: Record<string, string>,
  options: ReportFilterOptions,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const has = (list: { id: string }[], id: string) =>
    list.some((item) => item.id === id);
  if (values.centre_id && !has(options.centres, values.centre_id)) {
    errors.centre_id =
      "Selected centre is not available in your scope. Clear this filter and choose from the list.";
  }
  if (values.engineer_id && !has(options.engineers, values.engineer_id)) {
    errors.engineer_id = `Selected ${
      tab === "materials" ? "recorded-by user" : "engineer"
    } is not available in your scope. Clear this filter and choose from the list.`;
  }
  if (tab === "visits") {
    if (values.model_id && !has(options.models, values.model_id)) {
      errors.model_id =
        "Selected model is not available. Clear this filter and choose from the list.";
    }
    if (
      values.service_type_id &&
      !has(options.service_types, values.service_type_id)
    ) {
      errors.service_type_id =
        "Selected service type is not available. Clear this filter and choose from the list.";
    }
    if (values.district && options.centres.length > 0) {
      const districts = new Set(
        districtOptionsFromCentres(options).map((option) =>
          option.value.toLowerCase(),
        ),
      );
      if (!districts.has(values.district.trim().toLowerCase())) {
        errors.district =
          "District is not in the centre list. Clear this filter or choose a listed district.";
      }
    }
  }
  if (tab === "materials" && values.material_id) {
    if (!has(options.materials, values.material_id)) {
      errors.material_id =
        "Selected material is not available. Clear this filter and choose from the list.";
    }
  }
  return errors;
}

export interface ReportActiveChip {
  key: string;
  label: string;
  value: string;
  href: string;
}

function chipValue(
  tab: ReportTab,
  key: string,
  value: string,
  options: ReportFilterOptions | null,
): string {
  switch (key) {
    case "status":
      return statusLabel(value);
    case "transaction_type":
      return txnTypeLabel(value);
    case "approval_state":
      return statusLabel(value);
    case "centre_id": {
      const centre = options?.centres.find((item) => item.id === value);
      return centre ? centreOptionLabel(centre) : "Selected centre";
    }
    case "engineer_id": {
      const engineer = options?.engineers.find((item) => item.id === value);
      return engineer ? engineerOptionLabel(engineer) : "Selected user";
    }
    case "model_id": {
      const model = options?.models.find((item) => item.id === value);
      return model ? modelOptionLabel(model) : "Selected model";
    }
    case "service_type_id": {
      const type = options?.service_types.find((item) => item.id === value);
      return type ? serviceTypeOptionLabel(type) : "Selected service type";
    }
    case "material_id": {
      const material = options?.materials.find((item) => item.id === value);
      return material ? materialOptionLabel(material) : "Selected material";
    }
    default:
      return value;
  }
}

export function reportActiveFilterChips(
  tab: ReportTab,
  filters: Record<string, string>,
  options: ReportFilterOptions | null,
): ReportActiveChip[] {
  const chips: ReportActiveChip[] = [];
  for (const key of REPORT_TAB_FIELDS[tab]) {
    const value = filters[key];
    if (!value) continue;
    const next = { ...filters };
    delete next[key];
    chips.push({
      key,
      label: filterKeyLabel(tab, key),
      value: chipValue(tab, key, value, options),
      href: reportHref(tab, next),
    });
  }
  return chips;
}

export function istToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function shiftIsoDate(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate(),
  )}`;
}

export interface ReportDatePreset {
  key: string;
  label: string;
  href: string;
  active: boolean;
}

export function reportDatePresets(
  tab: ReportTab,
  filters: Record<string, string>,
  now: Date = new Date(),
): ReportDatePreset[] {
  const today = istToday(now);
  const base = filtersWithoutDates(tab, filters);
  const definitions = [
    { key: "all", label: "All time", from: "", to: "" },
    { key: "today", label: "Today", from: today, to: today },
    {
      key: "last_7_days",
      label: "Last 7 days",
      from: shiftIsoDate(today, -6),
      to: today,
    },
    {
      key: "this_month",
      label: "This month",
      from: `${today.slice(0, 7)}-01`,
      to: today,
    },
  ];
  return definitions.map((definition) => {
    const next = { ...base };
    if (definition.from) next.date_from = definition.from;
    if (definition.to) next.date_to = definition.to;
    const active =
      definition.key === "all"
        ? !filters.date_from && !filters.date_to
        : filters.date_from === definition.from &&
          filters.date_to === definition.to;
    return {
      key: definition.key,
      label: definition.label,
      href: reportHref(tab, next),
      active,
    };
  });
}

export function fallbackReportScope(
  tab: ReportTab,
  roles: string[],
): ReportScopeInfo {
  const isAdmin =
    roles.includes("system_admin") || roles.includes("master_data_admin");
  const isManager = roles.includes("reporting_manager");
  const isInventory = roles.includes("inventory_user");
  if (tab === "visits") {
    if (isAdmin) return { code: "all", label: "All centres" };
    if (isManager) {
      return {
        code: "managed_team",
        label: "Your records, managed tickets and team visits",
      };
    }
    return { code: "own", label: "Your records" };
  }
  if (isAdmin || isInventory) {
    return { code: "all", label: "All material transactions" };
  }
  if (isManager) {
    return {
      code: "own_team",
      label: "Material transactions you or your team recorded",
    };
  }
  return { code: "own", label: "Your records" };
}

/** MDA-284: prefer backend-resolved scope metadata, fall back to session roles. */
export function reportScopeInfo(
  tab: ReportTab,
  scope: ReportScopeInfo | null | undefined,
  roles: string[],
): ReportScopeInfo {
  if (scope && typeof scope.label === "string" && scope.label.trim()) {
    const fallback = fallbackReportScope(tab, roles);
    return {
      code:
        typeof scope.code === "string" && scope.code.trim()
          ? scope.code
          : fallback.code,
      label: scope.label.trim(),
    };
  }
  return fallbackReportScope(tab, roles);
}

/** True when inventory_user is the only report-broadening role (own visits only). */
export function isInventoryOnlyReportViewer(roles: string[]): boolean {
  return (
    roles.includes("inventory_user") &&
    !roles.some((role) =>
      ["system_admin", "master_data_admin", "reporting_manager"].includes(role),
    )
  );
}

export function reportScopeStatement(roles: string[]): string {
  const isAdmin =
    roles.includes("system_admin") || roles.includes("master_data_admin");
  const isManager = roles.includes("reporting_manager");
  const isInventory = roles.includes("inventory_user");
  const visits = isAdmin
    ? "all visits"
    : isManager
      ? "visits you recorded, manage, or that your team recorded"
      : "visits you recorded";
  const materials =
    isAdmin || isInventory
      ? "all material transactions"
      : isManager
        ? "material transactions you or your team recorded (inventory-wide supplier receipts, stock transfers and cycle-count adjustments submitted by other inventory users are excluded; use an inventory role to view them)"
        : "material transactions you recorded";
  return `Scope: ${visits}; ${materials}.`;
}

export function reportPageSummary(
  page: number,
  itemCount: number,
  totalCount: number | null | undefined,
): string {
  if (typeof totalCount === "number" && totalCount === 0) return "0 rows";
  const start = (page - 1) * REPORT_PAGE_SIZE + 1;
  if (itemCount === 0) return `Page ${page} · no rows on this page`;
  const end =
    typeof totalCount === "number"
      ? Math.min(start + itemCount - 1, totalCount)
      : start + itemCount - 1;
  if (typeof totalCount !== "number") {
    return `Page ${page} · showing ${start}–${end}`;
  }
  const totalPages = Math.max(1, Math.ceil(totalCount / REPORT_PAGE_SIZE));
  return `Page ${page} of ${totalPages} · showing ${start}–${end} of ${totalCount} rows`;
}

export interface VisitStatusSummary {
  status: string;
  label: string;
  count: number;
}

export function visitStatusSummary(
  counts: Record<string, number> | undefined,
): VisitStatusSummary[] {
  if (!counts) return [];
  const known = VISIT_STATUSES.filter((status) => (counts[status] ?? 0) > 0);
  const extras = Object.keys(counts).filter(
    (status) =>
      !(VISIT_STATUSES as readonly string[]).includes(status) &&
      counts[status] > 0,
  );
  return [...known, ...extras].map((status) => ({
    status,
    label: statusLabel(status),
    count: counts[status],
  }));
}

export interface MaterialUnitSummary {
  unit: string;
  total: number;
  rows: { transactionType: string; label: string; quantity: number }[];
}

export function materialUnitSummary(
  totals: MaterialQuantityTotal[] | undefined,
): MaterialUnitSummary[] {
  const grouped = new Map<string, Map<string, number>>();
  for (const entry of totals ?? []) {
    if (!entry.unit) continue;
    const types = grouped.get(entry.unit) ?? new Map<string, number>();
    types.set(
      entry.transaction_type,
      (types.get(entry.transaction_type) ?? 0) + entry.quantity,
    );
    grouped.set(entry.unit, types);
  }
  return [...grouped.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([unit, types]) => {
      const rows = [...types.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([transactionType, quantity]) => ({
          transactionType,
          label: txnTypeLabel(transactionType),
          quantity: Math.round(quantity * 1000) / 1000,
        }));
      return {
        unit,
        total:
          Math.round(
            rows.reduce((sum, row) => sum + row.quantity, 0) * 1000,
          ) / 1000,
        rows,
      };
    });
}

export function formatQuantity(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}
