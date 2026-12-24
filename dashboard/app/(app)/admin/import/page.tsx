import Link from "next/link";

import { ImportConfirmForm } from "@/components/ImportConfirmForm";
import { ImportStatusPoller } from "@/components/ImportStatusPoller";
import { ImportUploadForm } from "@/components/ImportUploadForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import {
  IMPORT_DATASETS,
  importActionLabel,
  importDatasetLabel,
  importModeLabel,
  importStatusLabel,
  isImportDataset,
} from "@/lib/imports";
import type { ImportBatch } from "@/domain/types";

import { confirmImportAction, dryRunImportAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminImportPage({
  searchParams,
}: {
  searchParams: Promise<{
    dataset?: string;
    batch_id?: string;
    confirmed?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = await searchParams;
  const dataset = isImportDataset(params.dataset) ? params.dataset : "materials";
  const batchId = (params.batch_id ?? "").trim();

  let batch: ImportBatch | null = null;
  let batchError: string | null = null;
  if (batchId) {
    try {
      batch = await apiGet<ImportBatch>(
        `/v1/imports/${encodeURIComponent(batchId)}`,
        session.phone,
      );
    } catch (err) {
      batchError =
        err instanceof ApiError && err.status === 404
          ? "That import batch was not found. Upload the file again."
          : err instanceof Error
            ? err.message
            : "The import batch could not load.";
    }
  }

  return (
    <>
      <PageHeader
        title="Bulk import"
        subtitle="Load many materials or opening-stock balances from CSV with a mandatory dry-run, all-or-nothing apply and downloadable reports."
        meta={
          <>
            <Link className="inline-link" href="/inventory/materials">
              Materials
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
          </>
        }
      />

      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {batchError ? (
        <div className="banner banner-error" role="alert">
          {batchError}{" "}
          <Link className="inline-link" href="/admin/import">
            Start a new import
          </Link>
        </div>
      ) : null}

      {batch ? (
        <BatchView batch={batch} />
      ) : !batchId ? (
        <>
          <div className="import-grid">
            {IMPORT_DATASETS.map((item) => {
              const selected = item.value === dataset;
              return (
                <section
                  key={item.value}
                  className={`import-card ${selected ? "import-card-active" : ""}`}
                >
                  <div className="import-card-head">
                    <h2 className="panel-title">{item.label}</h2>
                    {selected ? (
                      <span className="pill pill-approved">Selected</span>
                    ) : (
                      <Link
                        className="inline-link"
                        href={`/admin/import?dataset=${item.value}`}
                      >
                        Choose
                      </Link>
                    )}
                  </div>
                  <p className="field-hint">{item.description}</p>
                  <div className="form-actions">
                    <a className="btn" href={item.templateHref} download>
                      Download {item.label} CSV template
                    </a>
                  </div>
                </section>
              );
            })}
          </div>

          <Panel
            title={`Upload & validate — ${importDatasetLabel(dataset)}`}
            aside={
              <a
                className="inline-link"
                href={
                  IMPORT_DATASETS.find((item) => item.value === dataset)
                    ?.templateHref ?? "/api/imports/templates/materials"
                }
                download
              >
                Download template
              </a>
            }
          >
            <ImportUploadForm dataset={dataset} action={dryRunImportAction} />
            <p className="field-hint">
              Uploading only validates the file and creates a dry-run batch.
              Nothing changes in materials or stock until you confirm a batch
              with zero errors. Corrections after import use normal edits or
              stock adjustments with audit — there is no automatic undo.
            </p>
          </Panel>
        </>
      ) : (
        <Panel title="Import batch">
          <div className="empty">
            <strong>Import batch unavailable.</strong>
            <span>
              {batchError ?? "The batch could not be loaded."}
            </span>
            <Link className="btn btn-primary" href="/admin/import">
              Start a new import
            </Link>
          </div>
        </Panel>
      )}
    </>
  );
}

function BatchView({ batch }: { batch: ImportBatch }) {
  const isOpening = batch.dataset === "opening_stock";
  const createLabel = isOpening ? "Opening entries" : "Materials to create";
  const resultCounts = {
    create: batch.create_count,
    update: batch.update_count,
    skip: batch.skip_count,
  };
  return (
    <>
      {batch.status === "completed" ? (
        <div className="banner banner-ok" role="status">
          <strong>Import completed.</strong>{" "}
          {isOpening
            ? `${batch.create_count} opening stock entr${
                batch.create_count === 1 ? "y" : "ies"
              } posted.`
            : `${batch.create_count} created, ${batch.update_count} updated, ${batch.skip_count} skipped.`}{" "}
          <Link className="inline-link" href="/inventory/materials">
            View materials
          </Link>{" "}
          <Link className="inline-link" href="/inventory">
            View inventory
          </Link>
        </div>
      ) : null}
      {batch.status === "failed" ? (
        <div className="banner banner-error" role="alert">
          <strong>Import failed and was rolled back.</strong> No rows were
          applied.{" "}
          {batch.error_message ? `Reason: ${batch.error_message}` : ""}
        </div>
      ) : null}
      <Panel
        title={`Import batch — ${importDatasetLabel(batch.dataset)}`}
        aside={
          <div className="header-pills">
            <StatusPill
              status={batch.status}
              label={importStatusLabel(batch.status)}
            />
            <span className="mono">{batch.id.slice(0, 8)}</span>
          </div>
        }
      >
        <dl className="kv two-col">
          <div>
            <dt>Dataset</dt>
            <dd>{importDatasetLabel(batch.dataset)}</dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>{importModeLabel(batch.dataset, batch.mode)}</dd>
          </div>
          <div>
            <dt>File</dt>
            <dd className="mono">{batch.filename}</dd>
          </div>
          <div>
            <dt>Batch id</dt>
            <dd className="mono">{batch.id}</dd>
          </div>
          <div>
            <dt>Uploaded by</dt>
            <dd>{batch.created_by_name ?? "—"}</dd>
          </div>
          <div>
            <dt>Validated</dt>
            <dd>{formatDateTime(batch.validated_at)}</dd>
          </div>
          <div>
            <dt>Completed</dt>
            <dd>{formatDateTime(batch.completed_at)}</dd>
          </div>
          <div>
            <dt>Data rows</dt>
            <dd className="mono">{batch.row_count}</dd>
          </div>
          <div>
            <dt>{createLabel}</dt>
            <dd className="mono">{batch.create_count}</dd>
          </div>
          <div>
            <dt>Materials to update</dt>
            <dd className="mono">{batch.update_count}</dd>
          </div>
          <div>
            <dt>Skipped</dt>
            <dd className="mono">{batch.skip_count}</dd>
          </div>
          <div>
            <dt>Error rows</dt>
            <dd className="mono">{batch.error_count}</dd>
          </div>
        </dl>
        <div className="form-actions">
          <a
            className="btn"
            href={`/api/imports/${batch.id}/errors`}
            download
          >
            Download error CSV
          </a>
          {batch.status === "completed" ? (
            <a
              className="btn"
              href={`/api/imports/${batch.id}/result`}
              download
            >
              Download result CSV
            </a>
          ) : null}
          <Link
            className="btn"
            href={`/admin/import?dataset=${batch.dataset}`}
          >
            Upload another file
          </Link>
        </div>
      </Panel>

      {batch.errors.length > 0 ? (
        <Panel
          title="Validation errors"
          aside={
            <span className="panel-aside">
              {batch.error_count} error row
              {batch.error_count === 1 ? "" : "s"} — confirm disabled
            </span>
          }
        >
          <div className="banner banner-warn" role="status">
            Fix these rows in the CSV and upload a new file. Nothing is applied
            while any error exists.
          </div>
          <div className="table import-errors-table">
            <div className="table-head" aria-hidden="true">
              <span>Line</span>
              <span>Column</span>
              <span>Code</span>
              <span>Message</span>
              <span>Value</span>
            </div>
            {batch.errors.map((error, index) => (
              <div
                className="table-row"
                key={`${error.line}-${error.column}-${error.code}-${index}`}
              >
                <span className="mono">{error.line}</span>
                <span className="mono">{error.column}</span>
                <span className="mono">{error.code}</span>
                <span>{error.message}</span>
                <span className="mono">{error.value ?? "—"}</span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {isOpening && batch.preview.length > 0 ? (
        <Panel
          title="Opening stock preview"
          aside={
            <span className="panel-aside">
              Projected on-hand after posting · as of{" "}
              {formatDateTime(batch.validated_at)}
            </span>
          }
        >
          <div className="table import-preview-table">
            <div className="table-head" aria-hidden="true">
              <span>Line</span>
              <span>Material</span>
              <span>Location</span>
              <span>Quantity</span>
              <span>Current on hand</span>
              <span>Projected on hand</span>
              <span>Condition</span>
              <span>Reason</span>
            </div>
            {batch.preview.map((row) => (
              <div className="table-row" key={`preview-${row.line}`}>
                <span className="mono">{row.line}</span>
                <span>
                  <span className="table-title">
                    {row.material_name ?? row.material_code}
                  </span>
                  <span className="queue-sub">{row.material_code}</span>
                </span>
                <span>{row.location_code}</span>
                <span className="mono">
                  {row.quantity} {row.unit ?? ""}
                </span>
                <span className="mono">{row.current_on_hand ?? "—"}</span>
                <span className="mono">{row.projected_on_hand ?? "—"}</span>
                <span>{row.condition ?? "—"}</span>
                <span>{row.reason ?? "—"}</span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {!isOpening && batch.preview.length > 0 ? (
        <Panel
          title="Material import preview"
          aside={<span className="panel-aside">{batch.preview.length} row{batch.preview.length === 1 ? "" : "s"} validated</span>}
        >
          <div className="table import-preview-table">
            <div className="table-head" aria-hidden="true">
              <span>Line</span>
              <span>Action</span>
              <span>Material</span>
              <span>Reference</span>
              <span>Changed fields</span>
            </div>
            {batch.preview.map((row) => (
              <div className="table-row" key={`material-preview-${row.line}`}>
                <span className="mono">{row.line}</span>
                <span><StatusPill status={row.action ?? "skip"} /></span>
                <span>
                  <span className="table-title">{row.material_name ?? row.material_code}</span>
                  <span className="queue-sub mono">{row.material_code}</span>
                </span>
                <span className="mono">{row.reference ?? "—"}</span>
                <span>{row.changed_fields?.length ? row.changed_fields.join(", ") : row.action === "skip" ? "No changes" : "New material fields"}</span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {batch.status === "validated" && batch.error_count === 0 ? (
        <Panel title="Confirm import">
          <ImportConfirmForm
            batchId={batch.id}
            dataset={batch.dataset}
            counts={resultCounts}
            action={confirmImportAction}
          />
        </Panel>
      ) : null}

      {batch.status === "failed" ? (
        <Panel title="Retry import">
          <ImportConfirmForm
            batchId={batch.id}
            dataset={batch.dataset}
            counts={resultCounts}
            action={confirmImportAction}
            retry
          />
        </Panel>
      ) : null}

      {batch.status === "queued" || batch.status === "running" ? (
        <Panel title="Import in progress">
          <div className="callout">
            <strong>
              {batch.status === "queued"
                ? "Queued for apply"
                : "Applying import"}
            </strong>
            <p>
              This batch has {batch.row_count} rows (more than 1,000), so it is
              applied as a background job in one transaction. You can refresh
              this page safely.
            </p>
            <ImportStatusPoller />
          </div>
        </Panel>
      ) : null}

      {batch.status === "completed" ? (
        <Panel
          title="Result report"
          aside={
            <span className="panel-aside">
              Completed {formatDateTime(batch.completed_at)}
            </span>
          }
        >
          <div className="callout">
            <strong>No automatic undo</strong>
            <p>
              Correct mistakes with material edits or stock adjustments (with
              audit). Opening stock cannot be imported again for the same
              material and location; use an adjustment or supplier receipt
              instead.
            </p>
          </div>
          {batch.result_rows.length > 0 ? (
            <div className="table import-result-table">
              <div className="table-head" aria-hidden="true">
                <span>Line</span>
                <span>Action</span>
                <span>Reference</span>
                <span>Status</span>
                <span>Message</span>
              </div>
              {batch.result_rows.map((row) => (
                <div className="table-row" key={`result-${row.line}`}>
                  <span className="mono">{row.line}</span>
                  <span>{importActionLabel(row.action)}</span>
                  <span className="mono">{row.reference}</span>
                  <span>{row.status}</span>
                  <span>{row.message ?? "—"}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">No row results were recorded.</p>
          )}
        </Panel>
      ) : null}
    </>
  );
}
