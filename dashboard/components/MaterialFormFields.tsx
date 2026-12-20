import type { MaterialMaster, StockLocation } from "@/domain/types";

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "12px",
  marginBottom: "12px",
};

export function MaterialFormFields({
  material,
  locations,
  idPrefix,
  canEditCommercial,
}: {
  material?: MaterialMaster;
  locations: StockLocation[];
  idPrefix: string;
  canEditCommercial: boolean;
}) {
  const selectable = locations.filter(
    (location) =>
      location.active || location.id === material?.default_location_id,
  );
  return (
    <>
      <div style={gridStyle}>
        {material ? (
          <div className="field">
            <label htmlFor={`${idPrefix}-code`}>Code</label>
            <input id={`${idPrefix}-code`} value={material.code} disabled />
            <span className="field-hint">The code cannot change.</span>
          </div>
        ) : (
          <div className="field">
            <label htmlFor={`${idPrefix}-code`}>Code</label>
            <input
              id={`${idPrefix}-code`}
              name="code"
              required
              maxLength={80}
            />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${idPrefix}-name`}>Name</label>
          <input
            id={`${idPrefix}-name`}
            name="name"
            required
            maxLength={200}
            defaultValue={material?.name ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-unit`}>Unit</label>
          <input
            id={`${idPrefix}-unit`}
            name="unit"
            required
            maxLength={20}
            defaultValue={material?.unit ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-category`}>Category</label>
          <input
            id={`${idPrefix}-category`}
            name="category"
            maxLength={80}
            defaultValue={material?.category ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-part`}>Part number</label>
          <input
            id={`${idPrefix}-part`}
            name="part_number"
            maxLength={80}
            defaultValue={material?.part_number ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-barcode`}>Barcode</label>
          <input
            id={`${idPrefix}-barcode`}
            name="barcode"
            maxLength={80}
            defaultValue={material?.barcode ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-hsn`}>HSN/SAC</label>
          <input
            id={`${idPrefix}-hsn`}
            name="hsn_sac"
            maxLength={20}
            defaultValue={material?.hsn_sac ?? ""}
            disabled={!canEditCommercial}
            aria-describedby={
              canEditCommercial ? undefined : `${idPrefix}-commercial-hint`
            }
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-gst`}>GST rate (basis points)</label>
          <input
            id={`${idPrefix}-gst`}
            name="gst_rate_bp"
            type="number"
            min="0"
            max="10000"
            step="1"
            defaultValue={material?.gst_rate_bp ?? ""}
            disabled={!canEditCommercial}
            aria-describedby={
              canEditCommercial ? undefined : `${idPrefix}-commercial-hint`
            }
          />
          <span className="field-hint">1800 = 18%.</span>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-minimum`}>Minimum level</label>
          <input
            id={`${idPrefix}-minimum`}
            name="minimum_level"
            type="number"
            min="0"
            step="0.001"
            defaultValue={material?.minimum_level ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-location`}>Default location</label>
          <select
            id={`${idPrefix}-location`}
            name="default_location_id"
            defaultValue={material?.default_location_id ?? ""}
          >
            <option value="">No default location</option>
            {selectable.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code} · {location.name}
                {location.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>
        </div>
      </div>
      {!canEditCommercial ? (
        <p className="field-hint" id={`${idPrefix}-commercial-hint`}>
          HSN/SAC and GST are commercial fields. Only master-data or system
          admins can edit them; your role can update stock fields.
        </p>
      ) : null}
      <div className="field">
        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <textarea
          id={`${idPrefix}-description`}
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={material?.description ?? ""}
        />
      </div>
      <label className="field-check">
        <input
          type="checkbox"
          name="serialised"
          defaultChecked={material?.serialised ?? false}
        />
        Serialised part (every movement needs a serial)
      </label>
      <div className="field">
        <label htmlFor={`${idPrefix}-image`}>Image</label>
        <input
          id={`${idPrefix}-image`}
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
        />
        <span className="field-hint">
          JPEG, PNG or WebP up to 5 MB.
          {material?.has_image ? " Uploading replaces the current image." : ""}
        </span>
      </div>
    </>
  );
}
