"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import type { ReportEngineerOption, StockLocation } from "@/domain/types";
import {
  INITIAL_LOCATION_FORM_STATE,
  LOCATION_LINK_HELP,
  firstLocationFieldError,
  isLocationKind,
  validateLocationUpdateInput,
  type LocationFieldErrors,
  type LocationFieldKey,
  type LocationFormState,
  type LocationFormValues,
  type LocationKind,
} from "@/lib/location-form";

type VisibleFieldKey = Exclude<LocationFieldKey, "form">;

const EDIT_FIELD_SUFFIX: Record<VisibleFieldKey, string> = {
  code: "code",
  name: "name",
  kind: "kind",
  userId: "user",
  warehouseId: "warehouse",
};

function editFieldId(locationId: string, key: VisibleFieldKey): string {
  return `location-edit-${locationId}-${EDIT_FIELD_SUFFIX[key]}`;
}

function focusEditField(locationId: string, key: VisibleFieldKey) {
  if (typeof document === "undefined") return;
  document.getElementById(editFieldId(locationId, key))?.focus();
}

/**
 * G07 / MDA-012: per-row edit form with kind-dependent customisation
 * (Store: no link; Van: active Stores picker; Engineer: active engineer
 * picker with an explicit fallback for a currently linked inactive user),
 * inline field errors, focused first invalid field and preserved values.
 */
export function LocationEditForm({
  location,
  locations,
  engineers,
  action,
}: {
  location: StockLocation;
  locations: StockLocation[];
  engineers: ReportEngineerOption[];
  action: (
    previousState: LocationFormState,
    formData: FormData,
  ) => Promise<LocationFormState>;
}) {
  const [state, formAction, pending] = useActionState<
    LocationFormState,
    FormData
  >(action, INITIAL_LOCATION_FORM_STATE);
  const [values, setValues] = useState<LocationFormValues>(() => ({
    code: location.code,
    name: location.name,
    kind: isLocationKind(location.kind) ? location.kind : "stores",
    userId: location.user_id ?? "",
    warehouseId: location.warehouse_location_id ?? "",
  }));
  const [localErrors, setLocalErrors] = useState<LocationFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const lastServerState = useRef<LocationFormState | null>(null);
  const stores = locations.filter(
    (candidate) => candidate.active && candidate.kind === "stores",
  );
  const currentEngineerInOptions = engineers.some(
    (engineer) => engineer.id === location.user_id,
  );
  const showInactiveCurrentEngineer =
    Boolean(location.user_id) && !currentEngineerInOptions;

  const fieldError = (key: LocationFieldKey): string | undefined =>
    localErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form ? null : state.error;

  useEffect(() => {
    if (state === lastServerState.current) return;
    lastServerState.current = state;
    const first = firstLocationFieldError(state.fieldErrors);
    if (first && first !== "code" && !cleared[first]) {
      focusEditField(location.id, first);
    }
  }, [state, cleared, location.id]);

  function markEdited(key: LocationFieldKey) {
    setCleared((current) =>
      current[key] && current.form
        ? current
        : { ...current, [key]: true, form: true },
    );
    setLocalErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateField(
    key: "name" | "userId" | "warehouseId",
    value: string,
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    markEdited(key);
  }

  function updateKind(nextKind: LocationKind) {
    setValues((current) => ({ ...current, kind: nextKind }));
    setLocalErrors((current) =>
      Object.keys(current).length === 0 ? current : {},
    );
    setCleared((current) => ({
      ...current,
      kind: true,
      userId: true,
      warehouseId: true,
      form: true,
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateLocationUpdateInput(values);
    if (Object.keys(errors).length > 0) {
      setCleared({});
      setLocalErrors(errors);
      const first = firstLocationFieldError(errors);
      if (first && first !== "code") focusEditField(location.id, first);
      return;
    }
    setCleared({});
    setLocalErrors({});
    const data = new FormData();
    data.set("locationId", location.id);
    data.set("previousKind", location.kind);
    data.set("name", values.name);
    data.set("kind", values.kind);
    if (values.kind === "engineer") data.set("userId", values.userId);
    if (values.kind === "van") data.set("warehouseId", values.warehouseId);
    startTransition(() => {
      formAction(data);
    });
  }

  const nameError = fieldError("name");
  const kindError = fieldError("kind");
  const userError = fieldError("userId");
  const warehouseError = fieldError("warehouseId");
  const currentUserLabel =
    location.user_name?.trim() ||
    (location.user_id ? "Unknown user" : "");
  const currentWarehouseLabel =
    location.warehouse_location_code && location.warehouse_location_name
      ? `${location.warehouse_location_code} · ${location.warehouse_location_name}`
      : location.warehouse_location_name ||
        location.warehouse_location_code ||
        "";
  const currentWarehouseInStores = stores.some(
    (store) => store.id === location.warehouse_location_id,
  );
  const showInactiveCurrentWarehouse =
    Boolean(location.warehouse_location_id) && !currentWarehouseInStores;

  return (
    <form className="location-edit-form" onSubmit={handleSubmit} noValidate>
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}
      <p className="field-hint">
        Location code <span className="mono">{location.code}</span> cannot be
        changed.
      </p>
      <div className="field">
        <label htmlFor={editFieldId(location.id, "name")}>Name</label>
        <input
          id={editFieldId(location.id, "name")}
          name="name"
          required
          maxLength={120}
          value={values.name}
          disabled={pending}
          aria-invalid={Boolean(nameError)}
          aria-describedby={
            nameError ? `${editFieldId(location.id, "name")}-error` : undefined
          }
          onChange={(event) => updateField("name", event.target.value)}
        />
        {nameError ? (
          <p
            className="field-error"
            id={`${editFieldId(location.id, "name")}-error`}
            role="alert"
          >
            {nameError}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={editFieldId(location.id, "kind")}>Kind</label>
        <select
          id={editFieldId(location.id, "kind")}
          name="kind"
          value={values.kind}
          disabled={pending}
          aria-invalid={Boolean(kindError)}
          aria-describedby={
            kindError
              ? `${editFieldId(location.id, "kind")}-error`
              : values.kind === "stores"
                ? `${editFieldId(location.id, "kind")}-hint`
                : undefined
          }
          onChange={(event) => {
            if (isLocationKind(event.target.value)) {
              updateKind(event.target.value);
            }
          }}
        >
          <option value="stores">Stores</option>
          <option value="van">Van</option>
          <option value="engineer">Engineer</option>
        </select>
        {kindError ? (
          <p
            className="field-error"
            id={`${editFieldId(location.id, "kind")}-error`}
            role="alert"
          >
            {kindError}
          </p>
        ) : null}
        {values.kind === "stores" ? (
          <span
            className="field-hint"
            id={`${editFieldId(location.id, "kind")}-hint`}
          >
            {LOCATION_LINK_HELP.stores}
          </span>
        ) : null}
      </div>

      {values.kind === "engineer" ? (
        <div className="field">
          <label htmlFor={editFieldId(location.id, "userId")}>
            Engineer <span aria-hidden="true">*</span>
          </label>
          <select
            id={editFieldId(location.id, "userId")}
            name="userId"
            required
            value={values.userId}
            disabled={pending}
            aria-invalid={Boolean(userError)}
            aria-describedby={
              userError
                ? `${editFieldId(location.id, "userId")}-hint ${editFieldId(location.id, "userId")}-error`
                : `${editFieldId(location.id, "userId")}-hint`
            }
            onChange={(event) => updateField("userId", event.target.value)}
          >
            <option value="">Choose an active engineer</option>
            {showInactiveCurrentEngineer ? (
              <option value={location.user_id ?? ""}>
                {currentUserLabel || "Current engineer"} (inactive or
                unavailable)
              </option>
            ) : null}
            {engineers.map((engineer) => (
              <option key={engineer.id} value={engineer.id}>
                {engineer.employee_code
                  ? `${engineer.name} (${engineer.employee_code})`
                  : engineer.name}
              </option>
            ))}
          </select>
          <span
            className="field-hint"
            id={`${editFieldId(location.id, "userId")}-hint`}
          >
            {LOCATION_LINK_HELP.engineer}
            {currentUserLabel ? ` Current link: ${currentUserLabel}.` : ""}
          </span>
          {userError ? (
            <p
              className="field-error"
              id={`${editFieldId(location.id, "userId")}-error`}
              role="alert"
            >
              {userError}
            </p>
          ) : null}
        </div>
      ) : null}

      {values.kind === "van" ? (
        <div className="field">
          <label htmlFor={editFieldId(location.id, "warehouseId")}>
            Warehouse <span aria-hidden="true">*</span>
          </label>
          <select
            id={editFieldId(location.id, "warehouseId")}
            name="warehouseId"
            required
            value={values.warehouseId}
            disabled={pending}
            aria-invalid={Boolean(warehouseError)}
            aria-describedby={
              warehouseError
                ? `${editFieldId(location.id, "warehouseId")}-hint ${editFieldId(location.id, "warehouseId")}-error`
                : `${editFieldId(location.id, "warehouseId")}-hint`
            }
            onChange={(event) =>
              updateField("warehouseId", event.target.value)
            }
          >
            <option value="">Choose an active stores location</option>
            {showInactiveCurrentWarehouse ? (
              <option value={location.warehouse_location_id ?? ""}>
                {currentWarehouseLabel || "Current warehouse"} (inactive or
                unavailable)
              </option>
            ) : null}
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.code} · {store.name}
              </option>
            ))}
          </select>
          <span
            className="field-hint"
            id={`${editFieldId(location.id, "warehouseId")}-hint`}
          >
            {LOCATION_LINK_HELP.van}
            {currentWarehouseLabel
              ? ` Current link: ${currentWarehouseLabel}.`
              : ""}
          </span>
          {warehouseError ? (
            <p
              className="field-error"
              id={`${editFieldId(location.id, "warehouseId")}-error`}
              role="alert"
            >
              {warehouseError}
            </p>
          ) : null}
        </div>
      ) : null}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
