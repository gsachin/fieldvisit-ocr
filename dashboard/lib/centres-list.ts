// RM-054: approved-centres directory counts, sort and page-range helpers.
// The list is filtered server-side (status=active plus q) and cursors are
// opaque, so the page number is carried only to label "Showing X–Y of Z"
// truthfully. It never changes the API request.

export const CENTRE_PAGE_SIZE = 100;

export const CENTRE_SORTS = [
  "newest",
  "updated",
  "name_asc",
  "name_desc",
  "oldest",
  "updated_asc",
  "district_asc",
  "district_desc",
  "phones_asc",
  "phones_desc",
  "version_asc",
  "version_desc",
  "approved_asc",
  "approved_desc",
] as const;

export type CentreSort = (typeof CENTRE_SORTS)[number];

export const CENTRE_SORT_OPTIONS: ReadonlyArray<{
  value: CentreSort;
  label: string;
}> = [
  { value: "newest", label: "Newest added" },
  { value: "updated", label: "Recently updated" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
  { value: "oldest", label: "Oldest added" },
];

export function parseCentreSort(value: string | undefined | null): CentreSort {
  return (CENTRE_SORTS as readonly string[]).includes(value ?? "")
    ? (value as CentreSort)
    : "newest";
}

export const CENTRE_STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "merged", label: "Merged" },
] as const;

export type CentreStatusFilter = (typeof CENTRE_STATUS_OPTIONS)[number]["value"];

export function parseCentreStatus(
  value: string | undefined | null,
): CentreStatusFilter {
  return CENTRE_STATUS_OPTIONS.some((option) => option.value === value)
    ? (value as CentreStatusFilter)
    : "active";
}

export function parseCentreText(
  value: string | undefined | null,
  maxLength: number,
): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export function parseCentrePage(value: string | undefined | null): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export interface CentreListHrefParams {
  q?: string;
  district?: string;
  pin?: string;
  status?: CentreStatusFilter;
  sort?: CentreSort;
  cursor?: string | null;
  page?: number;
}

export function centresListHref(params: CentreListHrefParams): string {
  const query = new URLSearchParams();
  const search = (params.q ?? "").trim();
  if (search) query.set("q", search);
  const district = (params.district ?? "").trim();
  if (district) query.set("district", district);
  const pin = (params.pin ?? "").trim();
  if (pin) query.set("pin", pin);
  const status = params.status ?? "active";
  if (status !== "active") query.set("status", status);
  const sort = params.sort ?? "newest";
  if (sort !== "newest") query.set("sort", sort);
  if (params.cursor) query.set("cursor", params.cursor);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const encoded = query.toString();
  return encoded ? `/centres?${encoded}` : "/centres";
}

export function centreCountSummary(input: {
  error: string | null;
  itemsLength: number;
  totalCount: number | null;
  page: number;
  query: string;
  district?: string;
  pin?: string;
  status?: CentreStatusFilter;
}): { count: string; label: string } {
  if (input.error) {
    return { count: "—", label: "count unavailable" };
  }
  const status = input.status ?? "active";
  const filtered = Boolean(
    input.query.length > 0 ||
      (input.district ?? "").trim() ||
      (input.pin ?? "").trim() ||
      status !== "active",
  );
  const nounFor = (total: number | null) => {
    if (input.query.length > 0 || (input.district ?? "").trim() || (input.pin ?? "").trim()) {
      return total === 1 ? "matching centre" : "matching centres";
    }
    if (status === "inactive") {
      return total === 1 ? "inactive centre" : "inactive centres";
    }
    if (status === "merged") {
      return total === 1 ? "merged centre" : "merged centres";
    }
    if (status === "all") {
      return total === 1 ? "centre" : "centres";
    }
    return total === 1 ? "active centre" : "active centres";
  };
  if (input.totalCount === null) {
    // Older API responses without a filtered total must still never imply
    // the current page length is the full directory count.
    return {
      count: String(input.itemsLength),
      label: filtered ? "matches on this page" : "shown on this page",
    };
  }
  if (input.totalCount === 0 || input.itemsLength === 0) {
    return { count: "0", label: nounFor(input.totalCount) };
  }
  const start = (input.page - 1) * CENTRE_PAGE_SIZE + 1;
  const end = start + input.itemsLength - 1;
  return {
    count: `${start}–${end}`,
    label: `of ${input.totalCount} ${nounFor(input.totalCount)}`,
  };
}
