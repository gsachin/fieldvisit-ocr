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
  EMPTY_LOCATION_FORM_VALUES,
  INITIAL_LOCATION_FORM_STATE,
  LOCATION_FIELD_IDS,
  LOCATION_LINK_HELP,
  firstLocationFieldError,
  isLocationKind,
  locationFieldErrorId,
  validateLocationCreateInput,
  type LocationFieldErrors,
  type LocationFieldKey,
  type LocationFormState,
  type LocationFormValues,
  type LocationKind,
} from "@/lib/location-form";

type VisibleFieldKey = Exclude<LocationFieldKey, "form">;

function focusLocationField(key: VisibleFieldKey) {
  if (typeof document === "undefined") return;
  document.getElementById(LOCATION_FIELD_IDS[key])?.focus();
}

export function LocationCreateForm({
  locations,
  engineers,
  action,
}: {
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
    ...EMPTY_LOCATION_FORM_VALUES,
  }));
  const [localErrors, setLocalErrors] = useState<LocationFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const lastServerState = useRef<LocationFormState | null>(null);
  const stores = locations.filter(
    (location) => location.active && location.kind === "stores",
  );

  const fieldError = (key: LocationFieldKey): string | undefined =>
    localErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form ? null : state.error;

  useEffect(() => {
    if (state === lastServerState.current) return;
    lastServerState.current = state;
    const first = firstLocationFieldError(state.fieldErrors);
    if (first && !cleared[first]) focusLocationField(first);
  }, [state, cleared]);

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
    key: "code" | "name" | "userId" | "warehouseId",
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
    const errors = validateLocationCreateInput(values);
    if (Object.keys(errors).length > 0) {
      setCleared({});
      setLocalErrors(errors);
      const first = firstLocationFieldError(errors);
      if (first) focusLocationField(first);
      return;
    }
    setCleared({});
    setLocalErrors({});
    const data = new FormData();
    data.set("code", values.code);
    data.set("name", values.name);
    data.set("kind", values.kind);
    if (values.kind === "engineer") data.set("userId", values.userId);
    if (values.kind === "van") data.set("warehouseId", values.warehouseId);
    startTransition(() => {
      formAction(data);
    });
  }

  const codeError = fieldError("code");
  const nameError = fieldError("name");
  const kindError = fieldError("kind");
  const userError = fieldError("userId");
  const warehouseError = fieldError("warehouseId");

  return (
    <form
      ref={formRef}
      className="location-create-form"
      onSubmit={handleSubmit}
      noValidate
    >
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "12px",
          marginBottom: "12px",
        }}
      >
        <div className="field">
          <label htmlFor="location-code">Code <span aria-hidden="true">*</span></label>
          <input
            id="location-code"
            name="code"
            required
            maxLength={60}
            value={values.code}
            disabled={pending}
            aria-invalid={Boolean(codeError)}
            aria-describedby={codeError ? locationFieldErrorId("code") : undefined}
            onChange={(event) => updateField("code", event.target.value)}
          />
          {codeError ? (
            <p className="field-error" id={locationFieldErrorId("code")} role="alert">
              {codeError}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="location-name">Name <span aria-hidden="true">*</span></label>
          <input
            id="location-name"
            name="name"
            required
            maxLength={120}
            value={values.name}
            disabled={pending}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? locationFieldErrorId("name") : undefined}
            onChange={(event) => updateField("name", event.target.value)}
          />
          {nameError ? (
            <p className="field-error" id={locationFieldErrorId("name")} role="alert">
              {nameError}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="location-kind">Kind <span aria-hidden="true">*</span></label>
          <select
            id="location-kind"
            name="kind"
            value={values.kind}
            disabled={pending}
            aria-invalid={Boolean(kindError)}
            aria-describedby={kindError ? locationFieldErrorId("kind") : undefined}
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
            <p className="field-error" id={locationFieldErrorId("kind")} role="alert">
              {kindError}
            </p>
          ) : null}
          {values.kind === "stores" ? (
            <span className="field-hint" id="location-kind-hint">
              {LOCATION_LINK_HELP.stores}
            </span>
          ) : null}
        </div>

        {values.kind === "engineer" ? (
          <div className="field">
            <label htmlFor="location-user">Engineer <span aria-hidden="true">*</span></label>
            <select
              id="location-user"
              name="userId"
              required
              value={values.userId}
              disabled={pending}
              aria-invalid={Boolean(userError)}
              aria-describedby={
                userError
                  ? `location-user-hint ${locationFieldErrorId("userId")}`
                  : "location-user-hint"
              }
              onChange={(event) => updateField("userId", event.target.value)}
            >
              <option value="">Choose an active engineer</option>
              {engineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>
                  {engineer.employee_code
                    ? `${engineer.name} (${engineer.employee_code})`
                    : engineer.name}
                </option>
              ))}
            </select>
            <span className="field-hint" id="location-user-hint">
              {LOCATION_LINK_HELP.engineer}
            </span>
            {userError ? (
              <p className="field-error" id={locationFieldErrorId("userId")} role="alert">
                {userError}
              </p>
            ) : null}
          </div>
        ) : null}

        {values.kind === "van" ? (
          <div className="field">
            <label htmlFor="location-warehouse">Warehouse <span aria-hidden="true">*</span></label>
            <select
              id="location-warehouse"
              name="warehouseId"
              required
              value={values.warehouseId}
              disabled={pending}
              aria-invalid={Boolean(warehouseError)}
              aria-describedby={
                warehouseError
                  ? `location-warehouse-hint ${locationFieldErrorId("warehouseId")}`
                  : "location-warehouse-hint"
              }
              onChange={(event) => updateField("warehouseId", event.target.value)}
            >
              <option value="">Choose an active stores location</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.code} · {store.name}
                </option>
              ))}
            </select>
            <span className="field-hint" id="location-warehouse-hint">
              {LOCATION_LINK_HELP.van}
            </span>
            {warehouseError ? (
              <p className="field-error" id={locationFieldErrorId("warehouseId")} role="alert">
                {warehouseError}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create location"}
      </button>
    </form>
  );
}
