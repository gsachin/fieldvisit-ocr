import type { AddressValues, CentreValues, ChangeRequest } from "../domain/types";

// RM-012 / BRD 2.1: all dashboard timestamps display in IST regardless of
// browser/server timezone; callers can expose the UTC instant via
// utcTimestampTitle() on hover/detail.
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatUtcDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function utcTimestampTitle(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return `UTC: ${date.toISOString()}`;
}

export function requestCentreCode(request: ChangeRequest): string | null {
  if (request.kind === "create") {
    return request.proposed_values.centre?.centre_code ?? null;
  }
  return (
    request.previous_values?.centre?.centre_code ??
    request.proposed_values.changes?.centre_code ??
    null
  );
}

/** RM-001: update requests are identified as "Update: Name (CODE)". */
export function requestCentreHeading(request: ChangeRequest): string {
  const name = requestCentreName(request);
  const code = requestCentreCode(request);
  const suffix = code ? ` (${code})` : "";
  if (request.kind === "update") return `Update: ${name}${suffix}`;
  if (request.kind === "create") return `${kindLabel(request.kind)}: ${name}${suffix}`;
  return `${kindLabel(request.kind)}: ${name}${suffix}`;
}

export function relativeAge(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function requestCentreName(request: ChangeRequest): string {
  if (request.kind === "create") {
    return request.proposed_values.centre?.centre_name ?? "New centre";
  }
  return (
    request.previous_values?.centre?.centre_name ??
    request.proposed_values.changes?.centre_name ??
    "Centre update"
  );
}

export function requestDistrict(request: ChangeRequest): string {
  const address =
    request.proposed_values.address ?? request.previous_values?.address;
  return address?.district ?? address?.locality ?? "—";
}

export function kindLabel(kind: ChangeRequest["kind"]): string {
  if (kind === "create") return "New centre";
  if (kind === "update") return "Update";
  return "Merge";
}

export function statusLabel(status: string): string {
  return status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) {
    return value.length ? value.join(", ") : "—";
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function addressText(address: AddressValues | null | undefined): string {
  if (!address) return "";
  return [
    address.line1,
    address.line2,
    address.locality,
    address.district,
    address.state,
    address.pin,
  ]
    .filter((part): part is string => Boolean(part && String(part).trim()))
    .join(", ");
}

export function displayPhoneList(phones: string[] | undefined): string {
  return phones?.length ? phones.join(", ") : "—";
}

export function scorePercent(score: number): string {
  return `${Math.round(score * 100)}%`;
}

export function proposedCentre(request: ChangeRequest): CentreValues {
  if (request.kind === "create") return request.proposed_values.centre ?? {};
  return {
    ...(request.previous_values?.centre ?? {}),
    ...(request.proposed_values.changes ?? {}),
  };
}

export function proposedAddress(request: ChangeRequest): AddressValues {
  return (
    request.proposed_values.address ??
    request.previous_values?.address ??
    {}
  );
}

export function formatInrFromPaise(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(value / 100);
}

export function formatGstPercent(basisPoints: number | null | undefined): string {
  if (basisPoints === null || basisPoints === undefined || !Number.isFinite(basisPoints)) {
    return "—";
  }
  const percent = basisPoints / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

export function stockStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case "out_of_stock":
      return "Out of stock";
    case "below_minimum":
      return "Below minimum";
    case "in_stock":
      return "In stock";
    case "no_minimum_set":
      return "No minimum set";
    case "negative_exception":
      return "Negative stock — exception";
    default:
      return "—";
  }
}
