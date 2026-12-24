// WA-005: readable, actionable centre detail helpers (tel: links, map
// directions only when both coordinates are valid, verification help text
// and humanised service labels).

export interface CentreCoordinates {
  latitude: number;
  longitude: number;
}

function isValidLatitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
}

function isValidLongitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;
}

export function centreCoordinates(input: {
  latitude?: number | null;
  longitude?: number | null;
  address?: { latitude?: number | null; longitude?: number | null } | null;
}): CentreCoordinates | null {
  const centreLat = input.latitude;
  const centreLng = input.longitude;
  if (isValidLatitude(centreLat) && isValidLongitude(centreLng)) {
    return { latitude: centreLat, longitude: centreLng };
  }
  const addressLat = input.address?.latitude;
  const addressLng = input.address?.longitude;
  if (isValidLatitude(addressLat) && isValidLongitude(addressLng)) {
    return { latitude: addressLat, longitude: addressLng };
  }
  return null;
}

export function mapDirectionsHref(
  coordinates: CentreCoordinates | null,
): string | null {
  if (!coordinates) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${coordinates.latitude},${coordinates.longitude}`;
}

export function phoneHref(phone: string | null | undefined): string | null {
  const raw = (phone ?? "").trim();
  if (!raw) return null;
  if (!/^\+?[0-9][0-9\s().-]*$/.test(raw)) return null;
  const dial = raw.replace(/[\s().-]+/g, "");
  if (dial.replace(/^\+/, "").length < 3) return null;
  return `tel:${dial}`;
}

export function formatPhoneDisplay(phone: string | null | undefined): string {
  const raw = (phone ?? "").trim();
  if (!raw) return "";
  const plusIndian = /^\+91([0-9]{10})$/.exec(raw);
  if (plusIndian) {
    return `+91 ${plusIndian[1].slice(0, 5)} ${plusIndian[1].slice(5)}`;
  }
  const tenDigits = /^([0-9]{5})([0-9]{5})$/.exec(raw);
  if (tenDigits) {
    return `${tenDigits[1]} ${tenDigits[2]}`;
  }
  return raw;
}

export function addressVerificationHelp(status: string | null | undefined): string {
  switch (status) {
    case "confirmed":
      return "Confirmed: the address was verified against centre evidence or an approved correction.";
    case "suggested":
      return "Suggested: proposed from evidence and still needs confirmation.";
    case "unverified":
      return "Not yet confirmed by an approver or verification check.";
    default:
      return "No address verification status has been recorded.";
  }
}

const SERVICE_LABELS: Record<string, string> = {
  ct: "CT scan",
  ct_scan: "CT scan",
  mri: "MRI",
  x_ray: "X-ray",
  xray: "X-ray",
  usg: "Ultrasound",
  usg_scan: "Ultrasound",
  ecg: "ECG",
  eeg: "EEG",
};

export function centreServiceLabel(service: string | null | undefined): string {
  const raw = (service ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  const known = SERVICE_LABELS[key];
  if (known) return known;
  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(raw)) {
    const acronyms = new Set(["ct", "mri", "ecg", "eeg", "usg", "pet", "bmd"]);
    return raw
      .split("_")
      .filter(Boolean)
      .map((part) =>
        acronyms.has(part)
          ? part.toUpperCase()
          : part.charAt(0).toUpperCase() + part.slice(1),
      )
      .join(" ");
  }
  return raw;
}
