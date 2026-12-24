// G07 / MDA-003: field-level validation and error mapping for the stock
// location create form. The backend emits structured `fields[]`; map the
// snake_case API field names to the dashboard field keys, keep malformed,
// inactive and wrong-kind link messages distinct, and attach unambiguous
// conflicts (duplicate code / active engineer kit) to the responsible field.

export const LOCATION_KINDS = ["stores", "van", "engineer"] as const;
export type LocationKind = (typeof LOCATION_KINDS)[number];

export interface LocationFormValues {
  code: string;
  name: string;
  kind: LocationKind;
  userId: string;
  warehouseId: string;
}

export const EMPTY_LOCATION_FORM_VALUES: LocationFormValues = {
  code: "",
  name: "",
  kind: "stores",
  userId: "",
  warehouseId: "",
};

export type LocationFieldKey =
  | "code"
  | "name"
  | "kind"
  | "userId"
  | "warehouseId"
  | "form";

export type LocationFieldErrors = Partial<Record<LocationFieldKey, string>>;

export interface LocationFormState {
  error: string | null;
  fieldErrors: LocationFieldErrors;
  code: string | null;
}

export const INITIAL_LOCATION_FORM_STATE: LocationFormState = {
  error: null,
  fieldErrors: {},
  code: null,
};

/** DOM ids of the create-form controls (also used for focus management). */
export const LOCATION_FIELD_IDS: Record<LocationFieldKey, string> = {
  code: "location-code",
  name: "location-name",
  kind: "location-kind",
  userId: "location-user",
  warehouseId: "location-warehouse",
  form: "location-form-error",
};

export function locationFieldErrorId(
  key: Exclude<LocationFieldKey, "form">,
): string {
  return `${LOCATION_FIELD_IDS[key]}-error`;
}

const FOCUS_ORDER = [
  "code",
  "name",
  "kind",
  "userId",
  "warehouseId",
] as const;

export function firstLocationFieldError(
  errors: LocationFieldErrors,
): (typeof FOCUS_ORDER)[number] | null {
  for (const key of FOCUS_ORDER) {
    if (errors[key]) return key;
  }
  return null;
}

export function isLocationKind(value: string): value is LocationKind {
  return (LOCATION_KINDS as readonly string[]).includes(value);
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export const LINK_MESSAGES = {
  missingEngineer: "Choose the engineer's user ID.",
  malformedEngineer: "Enter a valid UUID for the engineer user.",
  missingWarehouse: "Choose the stores location for this van.",
  malformedWarehouse: "Choose a valid stores location.",
} as const;

/**
 * G07 / MDA-005: per-Kind link guidance. Codes such as ND-STORE are not
 * location IDs: vans pick an active Stores location by code and name; the
 * engineer field accepts only the engineer's user UUID (there is no active
 * user picker API yet, see MDA-001). Stores locations need no link.
 */
export const LOCATION_LINK_HELP = {
  stores: "Stores need no user or warehouse link.",
  engineer:
    "Enter the active engineer's user UUID; a user code, name or phone is not accepted.",
  van: "Choose an active Stores location by code and name from the list; do not type a location code such as ND-STORE.",
} as const;

/**
 * G07 / MDA-006: table labels for location links. Backend supplies joined
 * display fields (user_name, warehouse_location_code/name); never render raw
 * UUIDs for links. Missing display data falls back to readable text.
 */
export function locationLinkDisplay(location: {
  user_id: string | null;
  user_name?: string | null;
  warehouse_location_id: string | null;
  warehouse_location_code?: string | null;
  warehouse_location_name?: string | null;
}): { user: string; warehouse: string } {
  const userName = (location.user_name ?? "").trim();
  const user = location.user_id
    ? userName || "Unknown user"
    : "—";
  const warehouseCode = (location.warehouse_location_code ?? "").trim();
  const warehouseName = (location.warehouse_location_name ?? "").trim();
  let warehouse = "—";
  if (location.warehouse_location_id) {
    if (warehouseCode && warehouseName) {
      warehouse = `${warehouseCode} · ${warehouseName}`;
    } else {
      warehouse = warehouseName || warehouseCode || "Unknown location";
    }
  }
  return { user, warehouse };
}

function locationLinkErrors(
  kind: LocationKind,
  input: { userId?: string | null; warehouseId?: string | null },
): LocationFieldErrors {
  const errors: LocationFieldErrors = {};
  if (kind === "engineer") {
    const userId = (input.userId ?? "").trim();
    if (!userId) {
      errors.userId = LINK_MESSAGES.missingEngineer;
    } else if (!UUID_PATTERN.test(userId)) {
      errors.userId = LINK_MESSAGES.malformedEngineer;
    }
  } else if (kind === "van") {
    const warehouseId = (input.warehouseId ?? "").trim();
    if (!warehouseId) {
      errors.warehouseId = LINK_MESSAGES.missingWarehouse;
    } else if (!UUID_PATTERN.test(warehouseId)) {
      errors.warehouseId = LINK_MESSAGES.malformedWarehouse;
    }
  }
  return errors;
}

/**
 * Mirror the backend StockLocationCreate constraints (code 1-60, name 1-120)
 * plus kind-dependent link requirements so obvious mistakes surface inline
 * before an API round-trip. The backend remains authoritative for active-user,
 * wrong-kind and duplicate checks.
 */
export function validateLocationCreateInput(input: {
  code?: string | null;
  name?: string | null;
  kind?: string | null;
  userId?: string | null;
  warehouseId?: string | null;
}): LocationFieldErrors {
  const errors: LocationFieldErrors = {};
  const code = (input.code ?? "").trim();
  if (!code) {
    errors.code = "Enter a location code.";
  } else if (code.length > 60) {
    errors.code = "Location code must be 60 characters or fewer.";
  }
  const name = (input.name ?? "").trim();
  if (!name) {
    errors.name = "Enter a location name.";
  } else if (name.length > 120) {
    errors.name = "Location name must be 120 characters or fewer.";
  }
  const kind = (input.kind ?? "").trim();
  if (!isLocationKind(kind)) {
    errors.kind = "Choose stores, van or engineer.";
    return errors;
  }
  return { ...errors, ...locationLinkErrors(kind, input) };
}

/**
 * G07 / MDA-012: edit-form validation mirrors StockLocationUpdate (name 1-120,
 * optional kind/link changes; code immutable) with the same per-Kind link rules
 * as create.
 */
export function validateLocationUpdateInput(input: {
  name?: string | null;
  kind?: string | null;
  userId?: string | null;
  warehouseId?: string | null;
}): LocationFieldErrors {
  const errors: LocationFieldErrors = {};
  const name = (input.name ?? "").trim();
  if (!name) {
    errors.name = "Enter a location name.";
  } else if (name.length > 120) {
    errors.name = "Location name must be 120 characters or fewer.";
  }
  const kind = (input.kind ?? "").trim();
  if (!isLocationKind(kind)) {
    errors.kind = "Choose stores, van or engineer.";
    return errors;
  }
  return { ...errors, ...locationLinkErrors(kind, input) };
}

const API_FIELD_TO_KEY: Record<string, LocationFieldKey> = {
  code: "code",
  name: "name",
  kind: "kind",
  user_id: "userId",
  userId: "userId",
  warehouse_location_id: "warehouseId",
  warehouseId: "warehouseId",
};

export function normalizeLocationFieldName(
  field: string,
): LocationFieldKey | null {
  const leaf = field.split(".").pop() ?? field;
  return API_FIELD_TO_KEY[leaf] ?? null;
}

/**
 * Pydantic's raw uuid_parsing text ("Input should be a valid UUID, invalid
 * character...") is replaced with the same clear copy used by client
 * validation. Service messages for inactive / wrong-kind links
 * ("The linked engineer account is not active.",
 * "The warehouse must be an active stores location.") are kept verbatim so
 * the three failure kinds stay distinguishable.
 */
export function friendlyLocationFieldMessage(
  key: LocationFieldKey,
  message: string,
): string {
  const raw = message.replace(/^Value error,\s*/i, "").trim();
  if (
    (key === "userId" || key === "warehouseId") &&
    /valid uuid/i.test(raw)
  ) {
    return key === "userId"
      ? LINK_MESSAGES.malformedEngineer
      : LINK_MESSAGES.malformedWarehouse;
  }
  return raw;
}

export const LOCATION_CREATE_DEFAULT_ERROR =
  "The location could not be created. Check the fields and try again.";

export function locationFormErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): LocationFormState {
  const fieldErrors: LocationFieldErrors = {};
  for (const field of input.fields ?? []) {
    const raw = (field.message ?? "").trim();
    if (!raw) continue;
    const key = normalizeLocationFieldName(field.field);
    if (key) {
      fieldErrors[key] =
        fieldErrors[key] ?? friendlyLocationFieldMessage(key, raw);
    } else {
      fieldErrors.form = fieldErrors.form ?? raw;
    }
  }
  if (input.code === "LOCATION_ALREADY_EXISTS") {
    fieldErrors.code =
      fieldErrors.code ??
      "A stock location with this code already exists.";
  }
  if (input.code === "ENGINEER_KIT_ALREADY_EXISTS") {
    fieldErrors.userId =
      fieldErrors.userId ??
      "This engineer already has an active kit location. Deactivate the existing kit before creating another.";
  }
  if (input.code === "FORBIDDEN") {
    return {
      error: "Your role cannot manage stock locations.",
      fieldErrors,
      code: input.code,
    };
  }
  if (fieldErrors.form) {
    return { error: fieldErrors.form, fieldErrors, code: input.code ?? null };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { error: null, fieldErrors, code: input.code ?? null };
  }
  return {
    error:
      (input.message ?? "").trim() || LOCATION_CREATE_DEFAULT_ERROR,
    fieldErrors,
    code: input.code ?? null,
  };
}
