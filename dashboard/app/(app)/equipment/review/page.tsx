import Link from "next/link";

import { ModelReviewForm } from "@/components/ModelReviewForm";
import { ReviewBanner } from "@/components/ReviewBanner";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MODEL_REVIEW_ROLES, requireRole } from "@/infrastructure/auth";
import {
  formatDateTime,
  relativeAge,
  utcTimestampTitle,
} from "@/lib/format";
import {
  REVIEW_ORDER_OPTIONS,
  REVIEW_TAB_OPTIONS,
  buildReviewQueueHref,
  defaultReviewOrder,
  equipmentCentreLabel,
  equipmentReviewLabel,
  formatEquipmentDate,
  isReviewStale,
  modelReviewStateLabel,
  nameplateAttachmentHref,
  obviousModelMatch,
  parseReviewQueueParams,
  reviewPageSummary,
  reviewPendingCue,
  reviewStatusTone,
  reviewTabCounts,
  reviewTabLabel,
} from "@/lib/model-review";
import { verifyReviewFeedback, type ReviewFeedback } from "@/lib/review-feedback";
import type { EquipmentList, Model } from "@/domain/types";

export const metadata = { title: "Equipment review" };

export const dynamic = "force-dynamic";

export default async function EquipmentReviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    tab?: string;
    order?: string;
    cursor?: string;
    trail?: string;
    equipment?: string;
    reviewed_token?: string;
  }>;
}) {
  const session = await requireRole(MODEL_REVIEW_ROLES);
  const params = await searchParams;
  const parsed = parseReviewQueueParams({
    q: params.q,
    tab: params.tab,
    order: params.order,
    cursor: params.cursor,
    trail: params.trail,
    equipment: params.equipment,
  });
  const { q, tab, order, trail } = parsed.filters;
  const tabLabel = reviewTabLabel(tab);
  const searchScope = tab === "all" ? "all" : tab;

  let queue: EquipmentList | null = null;
  let allModels: Model[] = [];
  let models: Model[] = [];
  let loadError: string | null = null;
  let modelsError = false;
  const [queueResult, modelResult] = await Promise.allSettled([
    apiGet<EquipmentList>(`/v1/equipment?${parsed.query}`, session.phone),
    apiGet<Model[]>("/v1/models?limit=200", session.phone),
  ]);
  if (queueResult.status === "fulfilled") {
    queue = queueResult.value;
  } else {
    loadError =
      "The review queue could not load. Check your connection or try again.";
  }
  if (modelResult.status === "fulfilled") {
    allModels = modelResult.value;
    models = allModels.filter((model) => model.active !== false);
  } else {
    modelsError = true;
  }

  let feedback: ReviewFeedback | null = null;
  try {
    feedback = verifyReviewFeedback(params.reviewed_token);
  } catch {
    feedback = null;
  }

  const loaded = queue !== null && loadError === null;
  const items = queue?.items ?? [];
  const nextCursor = queue?.next_cursor ?? null;
  const totalCount =
    typeof queue?.total_count === "number" ? queue.total_count : null;
  const tabCounts = reviewTabCounts(queue?.state_counts);
  const pendingBacklog = tabCounts.pending;
  const bannerError = loadError ?? parsed.error;
  const selected =
    items.find((equipment) => equipment.id === parsed.filters.selected) ??
    items[0] ??
    null;
  const suggestedModel =
    selected !== null ? obviousModelMatch(models, selected) : null;
  const page = parsed.page;
  const previousHref =
    trail.length > 0
      ? buildReviewQueueHref({ q, tab, order, trail: trail.slice(0, -1) })
      : null;
  const nextHref =
    loaded && nextCursor
      ? buildReviewQueueHref({ q, tab, order, trail: [...trail, nextCursor] })
      : null;
  const pageSummary = loaded
    ? reviewPageSummary(page, items.length, totalCount)
    : null;
  const clearSearchHref = buildReviewQueueHref({ tab, order });
  const tabDefaultOrder = defaultReviewOrder(tab);

  const emptyTitle = q
    ? `No ${searchScope} equipment matches`
    : tab === "pending"
      ? "The queue is clear"
      : tab === "approved"
        ? "No approved equipment yet"
        : tab === "rejected"
          ? "No rejected equipment yet"
          : "No equipment records yet";
  const emptyBody = q
    ? `Try a different make, model text, serial number or asset reference.${
        pendingBacklog !== null
          ? ` The pending backlog is still ${pendingBacklog}.`
          : ""
      }`
    : tab === "pending"
      ? "Free-text equipment from the field app arrives here as soon as it is saved."
      : tab === "approved"
        ? "Approved model reviews appear here with the reviewer, decision time and note."
        : tab === "rejected"
          ? "Rejected printed model text appears here with the reviewer, decision time and reason."
          : "Equipment records from the field app appear here once saved.";

  return (
    <>
      <PageHeader
        title="Model review"
        subtitle="Equipment saved with a free-text model waits here for a master-data decision."
        meta={
          loaded ? (
            <>
              <span>{totalCount ?? items.length}</span>
              <span className="meta-label">
                {q
                  ? `matching · ${
                      pendingBacklog !== null
                        ? `${pendingBacklog} pending backlog`
                        : "search results"
                    }`
                  : `${tabLabel.toLowerCase()} equipment`}
              </span>
            </>
          ) : undefined
        }
      />

      {feedback ? (
        <ReviewBanner
          equipmentLabel={feedback.equipmentLabel}
          decision={feedback.decision}
          modelLabel={feedback.modelLabel}
        />
      ) : null}

      <div className="queue-toolbar equipment-review-controls">
        <nav className="filters equipment-review-tabs" aria-label="Review status tabs">
          {REVIEW_TAB_OPTIONS.map((option) => {
            const count = tabCounts[option.value];
            return (
              <Link
                key={option.value}
                href={buildReviewQueueHref({ q, tab: option.value })}
                aria-current={tab === option.value ? "page" : undefined}
              >
                {option.label}
                {count !== null ? ` (${count})` : ""}
              </Link>
            );
          })}
        </nav>
        <div className="equipment-order" role="group" aria-label="Queue order">
          {REVIEW_ORDER_OPTIONS.map((option) => (
            <Link
              key={option.value}
              className={`chip${
                order === option.value ? " chip-active" : ""
              }`}
              href={buildReviewQueueHref({ q, tab, order: option.value })}
              aria-current={order === option.value ? "true" : undefined}
            >
              {option.label}
            </Link>
          ))}
        </div>
      </div>

      <form
        className="queue-toolbar equipment-review-toolbar"
        action="/equipment/review"
        method="get"
      >
        <input type="hidden" name="tab" value={tab} />
        {order !== tabDefaultOrder ? (
          <input type="hidden" name="order" value={order} />
        ) : null}
        <div className="field">
          <label htmlFor="q">Search {searchScope} equipment</label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            maxLength={200}
            placeholder="Make, model text, serial or asset reference"
          />
        </div>
        <div className="decision-actions">
          <button type="submit" className="btn">
            Search
          </button>
          {q ? (
            <Link className="btn" href={clearSearchHref}>
              Clear search
            </Link>
          ) : null}
        </div>
      </form>

      {q ? (
        <p className="field-hint equipment-search-context" role="status">
          Searching {searchScope} equipment for &apos;{q}&apos;.{" "}
          {totalCount ?? items.length}{" "}
          {(totalCount ?? items.length) === 1 ? "match" : "matches"} in the{" "}
          {tabLabel.toLowerCase()} tab.
        </p>
      ) : null}

      {bannerError ? (
        <div className="banner banner-error" role="alert">
          {bannerError}
        </div>
      ) : null}

      {modelsError && loaded && selected?.model_review_state === "pending" ? (
        <div className="banner banner-error" role="alert">
          Catalogue models could not be loaded. Reload the page to link a
          catalogue model; approve printed text or reject still work.
        </div>
      ) : null}

      {loaded && items.length === 0 ? (
        <Panel>
          <EmptyState
            title={emptyTitle}
            body={emptyBody}
            action={
              q ? (
                <Link className="btn" href={clearSearchHref}>
                  Clear search
                </Link>
              ) : tab !== "pending" ? (
                <Link
                  className="btn"
                  href={buildReviewQueueHref({ q: "", tab: "pending" })}
                >
                  View pending queue
                </Link>
              ) : undefined
            }
          />
        </Panel>
      ) : null}

      {loaded ? (
        <div className="callout review-context" aria-label="How review works">
          <strong>How review works</strong>
          <p>
            Each captured model is reviewed individually on its nameplate
            evidence: <strong>link to a catalogue model</strong> (replace
            printed text), <strong>approve the printed text</strong> (keep free
            text, no link), or <strong>reject the printed text</strong> with a
            reason. New catalogue models are created or edited under Catalogue
            models. The queue stays individual because choosing the wrong model
            splits equipment history; bulk review is not offered.
          </p>
        </div>
      ) : null}

      {loaded && items.length > 0 ? (
        <div className="equipment-review-workspace">
          <section
            className="equipment-review-list"
            aria-label="Equipment review queue"
          >
            <div className="equipment-list-head">
              <h2 className="panel-title">Model review queue</h2>
              <span className="muted">{items.length} on this page · individual review</span>
            </div>
            <div className="equipment-scan-head" aria-hidden="true">
              <span>Captured model / centre</span>
              <span>Age</span>
              <span>Status</span>
              <span>Actions</span>
            </div>
            <ul className="equipment-scan-list">
              {items.map((equipment) => {
                const stale = isReviewStale(equipment);
                const pendingCue = reviewPendingCue(equipment);
                const isSelected = selected?.id === equipment.id;
                const href = `${buildReviewQueueHref({
                  q,
                  tab,
                  order,
                  trail,
                  equipment: equipment.id,
                })}#equipment-review-selected`;
                const centreLabel = equipmentCentreLabel(equipment);
                const rowSub = [
                  equipment.make,
                  equipment.serial_number
                    ? `SN ${equipment.serial_number}`
                    : null,
                  centreLabel,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li
                    key={equipment.id}
                    className={`equipment-scan-item${
                      isSelected ? " is-selected" : ""
                    }${stale ? " equipment-stale" : ""}`}
                  >
                    <Link
                      className="equipment-scan-link"
                      href={href}
                      aria-current={isSelected ? "true" : undefined}
                    >
                      <span className="equipment-scan-main">
                        <span className="equipment-scan-title">
                          {equipment.model_text ??
                            equipment.model_name ??
                            "Unnamed model"}
                        </span>
                        <span className="queue-sub">{rowSub}</span>
                      </span>
                      <span className="equipment-scan-age">
                        {equipment.model_review_state === "pending"
                          ? relativeAge(equipment.created_at)
                          : equipment.model_reviewed_at
                            ? `Reviewed ${formatDateTime(
                                equipment.model_reviewed_at,
                              )}${
                                equipment.model_reviewed_by_name
                                  ? ` · ${equipment.model_reviewed_by_name}`
                                  : ""
                              }`
                            : relativeAge(equipment.created_at)}
                        {pendingCue ? (
                          <span className="queue-sub">{pendingCue}</span>
                        ) : null}
                      </span>
                      <span className="equipment-scan-status">
                        <StatusPill
                          status={reviewStatusTone(
                            equipment.model_review_state,
                          )}
                          label={modelReviewStateLabel(
                            equipment.model_review_state,
                          )}
                        />
                        {stale ? (
                          <span className="equipment-stale-badge">
                            Over 48h pending
                          </span>
                        ) : null}
                      </span>
                      <span className="equipment-scan-action">
                        {equipment.model_review_state === "pending"
                          ? "Review"
                          : "View"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {selected ? (
            <section
              id="equipment-review-selected"
              className="equipment-review-detail"
              aria-label="Selected equipment review"
            >
              <Panel
                id={`equipment-${selected.id}`}
                className="equipment-review-card"
                title={
                  selected.model_text ??
                  selected.model_name ??
                  "Unnamed model"
                }
                aside={
                  <StatusPill
                    status={reviewStatusTone(selected.model_review_state)}
                    label={modelReviewStateLabel(selected.model_review_state)}
                  />
                }
              >
                <div className="equipment-review-grid">
                  <div className="equipment-review-evidence">
                    {selected.nameplate_attachment_id ? (
                      <a
                        className="equipment-nameplate-link"
                        href={nameplateAttachmentHref(
                          selected.nameplate_attachment_id,
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={nameplateAttachmentHref(
                            selected.nameplate_attachment_id,
                          )}
                          alt={`Nameplate photo for ${equipmentReviewLabel(
                            selected,
                          )}`}
                          loading="lazy"
                        />
                        <span className="evidence-label">
                          Nameplate photo (opens full size)
                        </span>
                      </a>
                    ) : (
                      <p className="equipment-no-photo">No nameplate photo</p>
                    )}
                  </div>
                  <dl className="kv two-col equipment-review-facts">
                    <div>
                      <dt>Make</dt>
                      <dd>{selected.make ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Serial number</dt>
                      <dd>{selected.serial_number ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Asset reference</dt>
                      <dd>{selected.asset_ref ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Status</dt>
                      <dd>{selected.status}</dd>
                    </div>
                    <div>
                      <dt>Installed</dt>
                      <dd>{formatEquipmentDate(selected.install_date)}</dd>
                    </div>
                    <div>
                      <dt>Warranty until</dt>
                      <dd>{formatEquipmentDate(selected.warranty_until)}</dd>
                    </div>
                    <div>
                      <dt>Printed model</dt>
                      <dd>{selected.model_text ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Catalogue model</dt>
                      <dd>
                        {selected.model_id !== null
                          ? [
                              selected.model_code,
                              selected.model_name,
                            ]
                              .filter(
                                (value): value is string => Boolean(value),
                              )
                              .join(" · ") || "Linked"
                          : "No catalogue model linked"}
                      </dd>
                    </div>
                    <div>
                      <dt>Centre</dt>
                      <dd>
                        <Link
                          className="inline-link"
                          href={`/centres/${selected.centre_id}`}
                        >
                          {equipmentCentreLabel(selected)}
                        </Link>
                      </dd>
                    </div>
                    <div>
                      <dt>Created by</dt>
                      <dd>
                        {selected.created_by_name ??
                          selected.created_by ??
                          "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>Saved</dt>
                      <dd>
                        <time
                          dateTime={selected.created_at}
                          title={utcTimestampTitle(selected.created_at)}
                        >
                          {formatDateTime(selected.created_at)}
                        </time>
                        <span className="subvalue">
                          {relativeAge(selected.created_at)}
                        </span>
                      </dd>
                    </div>
                    {selected.model_reviewed_at ? (
                      <div>
                        <dt>Reviewed</dt>
                        <dd>
                          <time
                            dateTime={selected.model_reviewed_at}
                            title={utcTimestampTitle(
                              selected.model_reviewed_at,
                            )}
                          >
                            {formatDateTime(selected.model_reviewed_at)}
                          </time>
                          {selected.model_reviewed_by_name
                            ? ` · ${selected.model_reviewed_by_name}`
                            : ""}
                        </dd>
                      </div>
                    ) : null}
                    {selected.model_review_note ? (
                      <div>
                        <dt>Review note</dt>
                        <dd>{selected.model_review_note}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
                <p className="field-hint equipment-history-link">
                  <Link
                    className="inline-link"
                    href={`/equipment/${selected.id}`}
                  >
                    Open equipment &amp; service history
                  </Link>
                </p>
                {selected.model_id === null ? (
                  <p className="field-hint">
                    No catalogue model fits?{" "}
                    <Link
                      className="inline-link"
                      href={`/admin/models?name=${encodeURIComponent(
                        selected.model_text ?? "",
                      )}#create-model`}
                    >
                      Create a catalogue model from this text
                    </Link>
                  </p>
                ) : null}
                {selected.model_review_state === "pending" ? (
                  <ModelReviewForm
                    key={selected.id}
                    equipmentId={selected.id}
                    models={models}
                    equipmentMake={selected.make}
                    suggestedModelId={suggestedModel?.id ?? null}
                    modelsUnavailable={modelsError}
                    equipmentLabel={equipmentReviewLabel(selected)}
                    returnTo={parsed.returnTo}
                  />
                ) : (
                  <div className="equipment-review-outcome">
                    <h3 className="subhead">Review recorded</h3>
                    <p className="body-text">
                      {selected.model_review_state === "approved"
                        ? selected.model_id !== null
                          ? "Approved and linked to the catalogue model."
                          : "Approved as printed; printed model text kept without a catalogue link."
                        : selected.model_review_state === "rejected"
                          ? "Rejected printed model text; the field team must correct it."
                          : "This catalogue model did not require a review."}
                    </p>
                    <p className="field-hint">
                      Decisions are one-way; already-reviewed equipment cannot
                      be decided again.
                    </p>
                  </div>
                )}
              </Panel>
            </section>
          ) : null}
        </div>
      ) : null}

      {loaded && !modelsError ? (
        <Panel
          id="review-catalogue-models"
          title="Catalogue models"
          aside={
            <span className="panel-aside">
              {allModels.length} model{allModels.length === 1 ? "" : "s"} ·{" "}
              <Link className="inline-link" href="/admin/models">
                Open catalogue models
              </Link>
            </span>
          }
        >
          {allModels.length === 0 ? (
            <p className="muted">No catalogue models yet.</p>
          ) : (
            <div className="review-models-table">
              <div className="review-models-head" aria-hidden="true">
                <span>Model</span>
                <span>Manufacturer</span>
                <span>Category</span>
                <span>Status</span>
              </div>
              {allModels.map((model) => (
                <div className="review-models-row" key={model.id}>
                  <span data-label="Model">
                    <strong className="table-title">{model.name}</strong>
                    <span className="queue-sub mono">{model.product_code}</span>
                  </span>
                  <span data-label="Manufacturer">{model.brand || "—"}</span>
                  <span data-label="Category">{model.family || "—"}</span>
                  <span data-label="Status">
                    <StatusPill status={model.active ? "active" : "inactive"} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {loaded && (items.length > 0 || page > 1) ? (
        <div className="ledger-pager equipment-review-pager">
          <span className="muted">{pageSummary}</span>
          <div className="decision-actions">
            {previousHref ? (
              <Link className="btn" href={previousHref}>
                ← Previous page
              </Link>
            ) : null}
            {nextHref ? (
              <Link className="btn" href={nextHref}>
                Next page →
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
