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
  IMPORT_FIELD_GUIDES,
  IMPORT_WORKFLOW_STEPS,
  formatOpeningLocationTotals,
  groupImportErrors,
  importActionLabel,
  importBatchOpenLabel,
  importDatasetLabel,
  importBatchCounts,
  importBlockedBanner,
  importErrorHelp,
  importErrorRowView,
  importModeLabel,
  importPrerequisiteNotice,
  importStatusLabel,
  importStepperSteps,
  isImportDataset,
  openingStockLocationTotals,
} from "@/lib/imports";
import type {
  ImportBatch,
  ImportBatchList,
  ImportBatchSummary,
} from "@/domain/types";

import { confirmImportAction, dryRunImportAction } from "./actions";

export const metadata = { title: "Bulk import" };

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

  let recentBatches: ImportBatchSummary[] = [];
  let recentTotal = 0;
  let recentError: string | null = null;
  if (!batchId) {
    try {
      const recent = await apiGet<ImportBatchList>(
        "/v1/imports?limit=20",
        session.phone,
      );
      recentBatches = Array.isArray(recent?.items) ? recent.items : [];
      recentTotal =
        typeof recent?.total_count === "number"
          ? recent.total_count
          : recentBatches.length;
    } catch (err) {
      recentError =
        err instanceof Error
          ? err.message
          : "Recent import batches could not load.";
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

      <ol className="stepper-pills" aria-label="Import steps">
        {importStepperSteps(batch).map((step) => (
          <li
            key={step.number}
            className={`stepper-pill stepper-pill-${step.state}`}
            aria-current={step.state === "active" ? "step" : undefined}
          >
            {step.state === "done" ? "✓ " : step.state === "error" ? "▲ " : ""}
            {step.number}. {step.label}
          </li>
        ))}
      </ol>

      {batch ? (
        <BatchView batch={batch} />
      ) : !batchId ? (
        <>
          <section className="import-workflow" aria-label="Import workflow">
            <h2 className="panel-title">Import workflow</h2>
            <ol className="import-steps">
              {IMPORT_WORKFLOW_STEPS.map((step) => (
                <li key={step.number}>
                  <strong>
                    {step.number}. {step.label}
                  </strong>
                  <span className="queue-sub">{step.detail}</span>
                </li>
              ))}
            </ol>
          </section>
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
            <p className="callout callout-warn" role="note">
              {importPrerequisiteNotice(dataset)}
            </p>
            <details className="inline-help import-field-guide">
              <summary>
                Field guide — {importDatasetLabel(dataset)} columns, rules and
                examples
              </summary>
              <div className="table import-field-guide-table">
                <div className="table-head" aria-hidden="true">
                  <span>Column</span>
                  <span>Required</span>
                  <span>Rules</span>
                  <span>Example</span>
                </div>
                {IMPORT_FIELD_GUIDES[dataset].map((row) => (
                  <div className="table-row" key={row.column}>
                    <span className="mono">{row.column}</span>
                    <span>{row.required}</span>
                    <span>{row.rules}</span>
                    <span className="mono">{row.example}</span>
                  </div>
                ))}
              </div>
            </details>
            <ImportUploadForm dataset={dataset} action={dryRunImportAction} />
            <p className="field-hint">
              Uploading only validates the file and creates a dry-run batch.
              Nothing changes in materials or stock until you confirm a batch
              with zero errors. Corrections after import use normal edits or
              stock adjustments with audit — there is no automatic undo.
            </p>
          </Panel>

          <Panel
            id="recent-imports"
            title="Recent import batches"
            aside={
              recentTotal > 0 ? (
                <span className="panel-aside">
                  Latest {recentBatches.length} of {recentTotal}
                </span>
              ) : undefined
            }
          >
            {recentError ? (
              <div className="banner banner-error" role="alert">
                {recentError}{" "}
                <Link className="inline-link" href="/admin/import#recent-imports">
                  Retry
                </Link>
              </div>
            ) : recentBatches.length === 0 ? (
              <p className="muted">
                No import batches yet. Your first dry-run will appear here so
                you can reopen it without keeping the batch link.
              </p>
            ) : (
              <div className="import-recent-table">
                <div className="import-recent-head" aria-hidden="true">
                  <span>Batch</span>
                  <span>Uploaded</span>
                  <span>Rows / errors</span>
                  <span>Status</span>
                  <span />
                </div>
                {recentBatches.map((item) => (
                  <div className="import-recent-row" key={item.id}>
                    <span className="import-recent-main">
                      <Link
                        className="inline-link table-title"
                        href={`/admin/import?batch_id=${encodeURIComponent(
                          item.id,
                        )}&dataset=${encodeURIComponent(item.dataset)}`}
                      >
                        {item.filename}
                      </Link>
                      <span className="queue-sub">
                        {importDatasetLabel(item.dataset)} ·{" "}
                        {importModeLabel(item.dataset, item.mode)} ·{" "}
                        <span className="mono">{item.id.slice(0, 8)}</span>
                      </span>
                    </span>
                    <span className="import-recent-meta">
                      {formatDateTime(item.created_at)}
                      {item.created_by_name ? (
                        <span className="queue-sub">
                          by {item.created_by_name}
                        </span>
                      ) : null}
                    </span>
                    <span className="import-recent-counts mono">
                      {item.row_count} rows
                      {item.error_count > 0
                        ? ` · ${item.error_count} error${
                            item.error_count === 1 ? "" : "s"
                          }`
                        : ""}
                    </span>
                    <span>
                      <StatusPill
                        status={item.status}
                        label={importStatusLabel(item.status)}
                      />
                    </span>
                    <span className="import-recent-action">
                      <Link
                        className="btn"
                        href={`/admin/import?batch_id=${encodeURIComponent(
                          item.id,
                        )}&dataset=${encodeURIComponent(item.dataset)}`}
                      >
                        {importBatchOpenLabel(item)}
                      </Link>
                    </span>
                  </div>
                ))}
              </div>
            )}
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
  const counts = importBatchCounts(batch);
  const blockedBanner =
    batch.status === "validated" ? importBlockedBanner(batch.error_count) : null;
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
        title={`Dry run result — ${batch.filename}`}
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
        <div className="kpi-row import-kpi-row" aria-label="Import summary">
          <div className="kpi-card">
            <span className="kpi-label">Total rows</span>
            <span className="kpi-val">{counts.total}</span>
            <span className="kpi-sub">Parsed from file</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Valid rows</span>
            <span className="kpi-val kpi-val-ok">{counts.valid}</span>
            <span className="kpi-sub">Ready to import</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Errors</span>
            <span className="kpi-val kpi-val-error">{counts.errors}</span>
            <span className="kpi-sub">Must be fixed first</span>
          </div>
        </div>
        {blockedBanner ? (
          <div className="banner banner-warn" role="status">
            <strong>{blockedBanner}</strong>
          </div>
        ) : null}
        <p className="panel-note import-safe-rules">
          <strong>Safe import rules:</strong> dry run validates every row before
          anything is created. Confirm import stays disabled while errors
          exist. All rows apply in one transaction on success; the result lists
          created records and any row failures — nothing is silently skipped.
        </p>
        <p className="field-hint">
          {importDatasetLabel(batch.dataset)} · {batch.filename} ·{" "}
          {counts.total} row{counts.total === 1 ? "" : "s"} · uploaded by{" "}
          {batch.created_by_name ?? "—"} ·{" "}
          {formatDateTime(batch.created_at)}
        </p>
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
          {batch.error_count > 0 ? (
            <a
              className="btn"
              href={`/api/imports/${batch.id}/errors`}
              download
            >
              Download error rows (CSV)
            </a>
          ) : null}
          {batch.status === "validated" ? (
            <Link
              className="btn btn-primary"
              href={`/admin/import?dataset=${batch.dataset}`}
            >
              Upload corrected file
            </Link>
          ) : null}
          <a
            className="btn"
            href={`/api/imports/${batch.id}/errors`}
            download
          >
            Download error report CSV (report only)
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
          <Link className="btn" href="/admin/import">
            Cancel
          </Link>
          <Link className="btn" href="/admin/import#recent-imports">
            All import batches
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
            Fix these rows in the original CSV and upload a new file. Nothing
            is applied while any error exists. The error CSV is a report only,
            not an upload-ready corrected file.
          </div>
          <ul className="plain-list import-error-groups">
            {groupImportErrors(batch.errors).map((group) => (
              <li key={group.code}>
                <strong>
                  {group.code} × {group.count}
                </strong>{" "}
                — {group.help}
              </li>
            ))}
          </ul>
          <div className="table import-errors-table">
            <div className="table-head" aria-hidden="true">
              <span>Row</span>
              <span>Code</span>
              <span>Problem</span>
              <span>How to fix</span>
            </div>
            {batch.errors.map((error, index) => {
              const view = importErrorRowView(error, batch.preview);
              return (
                <div
                  className="table-row import-error-row"
                  key={`${error.line}-${error.column}-${error.code}-${index}`}
                >
                  <span className="mono">{view.row}</span>
                  <span className="mono">{view.code}</span>
                  <span>
                    {view.problem}
                    <span className="queue-sub mono">{error.code}</span>
                  </span>
                  <span>
                    {view.howToFix}
                    <span className="queue-sub">
                      <Link
                        className="inline-link"
                        href={`/admin/import?dataset=${batch.dataset}`}
                      >
                        Upload corrected file
                      </Link>
                    </span>
                  </span>
                </div>
              );
            })}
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
          {isOpening && batch.preview.length > 0 ? (
            <p className="field-hint">
              Opening stock entries and quantities by location:{" "}
              {formatOpeningLocationTotals(
                openingStockLocationTotals(batch.preview),
              )}
            </p>
          ) : null}
          <ImportConfirmForm
            batchId={batch.id}
            dataset={batch.dataset}
            counts={resultCounts}
            openingTotals={
              isOpening ? openingStockLocationTotals(batch.preview) : []
            }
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
            openingTotals={
              isOpening ? openingStockLocationTotals(batch.preview) : []
            }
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
