"use client";

import { useState } from "react";

import { createLocationAction } from "@/app/(app)/inventory/locations/actions";
import type { StockLocation } from "@/domain/types";

export function LocationCreateForm({ locations }: { locations: StockLocation[] }) {
  const [kind, setKind] = useState("stores");
  const stores = locations.filter(
    (location) => location.active && location.kind === "stores",
  );

  return (
    <form action={createLocationAction} className="location-create-form">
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
          <input id="location-code" name="code" required maxLength={60} />
        </div>
        <div className="field">
          <label htmlFor="location-name">Name <span aria-hidden="true">*</span></label>
          <input id="location-name" name="name" required maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="location-kind">Kind <span aria-hidden="true">*</span></label>
          <select
            id="location-kind"
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="stores">Stores</option>
            <option value="van">Van</option>
            <option value="engineer">Engineer</option>
          </select>
        </div>

        {kind === "engineer" ? (
          <div className="field">
            <label htmlFor="location-user">Engineer user ID <span aria-hidden="true">*</span></label>
            <input
              id="location-user"
              name="userId"
              required
              pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
              aria-describedby="location-user-hint"
              placeholder="Active user UUID"
            />
            <span className="field-hint" id="location-user-hint">
              Select an active engineer account; the system cannot use a name or phone here.
            </span>
          </div>
        ) : null}

        {kind === "van" ? (
          <div className="field">
            <label htmlFor="location-warehouse">Warehouse <span aria-hidden="true">*</span></label>
            <select
              id="location-warehouse"
              name="warehouseId"
              required
              aria-describedby="location-warehouse-hint"
              defaultValue=""
            >
              <option value="">Choose an active stores location</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.code} · {store.name}
                </option>
              ))}
            </select>
            <span className="field-hint" id="location-warehouse-hint">
              Vans must be linked to an active central stores location.
            </span>
          </div>
        ) : null}
      </div>
      <button className="btn btn-primary" type="submit">
        Create location
      </button>
    </form>
  );
}
