import Link from "next/link";

import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModelReviewForm } from "@/components/ModelReviewForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MODEL_REVIEW_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime, relativeAge } from "@/lib/format";
import {
  buildReviewQueueHref,
  equipmentReviewLabel,
  formatEquipmentDate,
  modelReviewBannerText,
  modelReviewStateLabel,
  nameplateAttachmentHref,
  parseReviewQueueParams,
} from "@/lib/model-review";
import type { EquipmentList, Model } from "@/domain/types";

export const dynamic = "force-dynamic";

function reviewStatusTone(state: string): string {
  if (state === "approved") return "approved";
  if (state === "rejected") return "rejected";
  if (state === "pending") return "pending";
  return "neutral";
}

export default async function EquipmentReviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    cursor?: string;
    reviewed?: string;
    equipment_label?: string;
    model_label?: string;
  }>;
}) {
  const session = await requireRole(MODEL_REVIEW_ROLES);
  const params = await searchParams;
  const parsed = parseReviewQueueParams({
    q: params.q,
    cursor: params.cursor,
  });
  const q = parsed.filters.q;

  let queue: EquipmentList = { items: [], next_cursor: null };
  let models: Model[] = [];
  let error: string | null = parsed.error;
  try {
    const [equipment, catalogue] = await Promise.all([
      apiGet<EquipmentList>(
        `/v1/equipment?${parsed.query}`,
        session.phone,
      ),
      apiGet<Model[]>("/v1/models?limit=200", session.phone),
    ]);
    queue = equipment;
    models = catalogue.filter((model) => model.active);
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The review queue could not load.";
  }

  const items = queue.items;
  const nextCursor = queue.next_cursor;
  const reviewedBanner = params.reviewed
    ? modelReviewBannerText(params.reviewed)
    : null;
  const reviewedLabel = (params.equipment_label ?? "").trim().slice(0, 200);
  const reviewedModel = (params.model_label ?? "").trim().slice(0, 200);

  return (
    <>
      <PageHeader
        title="Model review"
        subtitle="Equipment saved with a free-text model waits here for a master-data decision."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">pending shown</span>
          </>
        }
      />

      {reviewedBanner ? (
        <div id="review-banner" className="banner banner-ok" role="status">
          <strong>{reviewedLabel || "Equipment"}</strong>{" "}
          {params.reviewed === "link" ? (
            <>
              was linked to catalogue model{" "}
              <strong>{reviewedModel || "selected model"}</strong>.
            </>
          ) : (
            <>was {reviewedBanner}.</>
          )}
        </div>
      ) : null}

      <form className="queue-toolbar" action="/equipment/review" method="get">
        <div className="field">
          <label htmlFor="q">Search pending equipment</label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            maxLength={200}
            placeholder="Make, model text or serial number"
          />
        </div>
        <div className="decision-actions">
          <button type="submit" className="btn">
            Search
          </button>
          {q ? (
            <Link className="btn" href="/equipment/review">
              Clear search
            </Link>
          ) : null}
        </div>
      </form>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <Panel title="Nothing to review">
          <EmptyState
            title={q ? "No pending equipment matches" : "The queue is clear"}
            body={
              q
                ? "Try a different make, model or serial number."
                : "Free-text equipment from the field app arrives here as soon as it is saved."
            }
          />
        </Panel>
      ) : null}

      <div id="review-queue" className="equipment-review-queue">
        {items.map((equipment) => {
          const label = equipmentReviewLabel(equipment);
          const centreName =
            equipment.centre_name?.trim() || equipment.centre_id;
          const nameplateHref = equipment.nameplate_attachment_id
            ? nameplateAttachmentHref(equipment.nameplate_attachment_id)
            : null;
          const linkedModel =
            equipment.model_id !== null
              ? [equipment.model_code, equipment.model_name]
                  .filter((value): value is string => Boolean(value))
                  .join(" · ") || equipment.model_id
              : null;
          return (
            <Panel
              key={equipment.id}
              id={`equipment-${equipment.id}`}
              className="equipment-review-card"
              title={equipment.model_text ?? equipment.model_name ?? "Unnamed model"}
              aside={
                <StatusPill
                  status={reviewStatusTone(equipment.model_review_state)}
                  label={modelReviewStateLabel(equipment.model_review_state)}
                />
              }
            >
              <div className="equipment-review-grid">
                <div className="equipment-review-evidence">
                  {nameplateHref ? (
                    <a
                      className="equipment-nameplate-link"
                      href={nameplateHref}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={nameplateHref}
                        alt={`Nameplate photo for ${label}`}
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
                    <dd>{equipment.make ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Serial number</dt>
                    <dd>{equipment.serial_number ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Asset reference</dt>
                    <dd>{equipment.asset_ref ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{equipment.status}</dd>
                  </div>
                  <div>
                    <dt>Installed</dt>
                    <dd>{formatEquipmentDate(equipment.install_date)}</dd>
                  </div>
                  <div>
                    <dt>Warranty until</dt>
                    <dd>{formatEquipmentDate(equipment.warranty_until)}</dd>
                  </div>
                  <div>
                    <dt>Printed model</dt>
                    <dd>{equipment.model_text ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Catalogue model</dt>
                    <dd>{linkedModel ?? "No catalogue model linked"}</dd>
                  </div>
                  <div>
                    <dt>Centre</dt>
                    <dd>
                      <Link
                        className="inline-link"
                        href={`/centres/${equipment.centre_id}`}
                      >
                        {centreName}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt>Created by</dt>
                    <dd>
                      {equipment.created_by_name ??
                        equipment.created_by ??
                        "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Saved</dt>
                    <dd>
                      <time dateTime={equipment.created_at}>
                        {formatDateTime(equipment.created_at)}
                      </time>
                      <span className="subvalue">
                        {relativeAge(equipment.created_at)}
                      </span>
                    </dd>
                  </div>
                  {equipment.model_reviewed_at ? (
                    <div>
                      <dt>Reviewed</dt>
                      <dd>
                        {formatDateTime(equipment.model_reviewed_at)}
                        {equipment.model_reviewed_by_name
                          ? ` · ${equipment.model_reviewed_by_name}`
                          : ""}
                      </dd>
                    </div>
                  ) : null}
                  {equipment.model_review_note ? (
                    <div>
                      <dt>Review note</dt>
                      <dd>{equipment.model_review_note}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
              {equipment.model_id === null ? (
                <p className="field-hint">
                  No catalogue model fits?{" "}
                  <Link
                    className="inline-link"
                    href={`/admin/models?name=${encodeURIComponent(
                      equipment.model_text ?? "",
                    )}#create-model`}
                  >
                    Create a catalogue model from this text
                  </Link>
                </p>
              ) : null}
              <ModelReviewForm
                equipmentId={equipment.id}
                models={models}
                equipmentLabel={label}
                returnTo={parsed.returnTo}
              />
            </Panel>
          );
        })}
      </div>

      {nextCursor || parsed.filters.cursor ? (
        <div className="ledger-pager">
          <span className="muted">{items.length} pending equipment shown</span>
          <div className="decision-actions">
            {parsed.filters.cursor ? (
              <Link
                className="btn"
                href={buildReviewQueueHref({ q })}
              >
                Newest first
              </Link>
            ) : null}
            {nextCursor ? (
              <Link
                className="btn"
                href={buildReviewQueueHref({ q, cursor: nextCursor })}
              >
                Load older
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
