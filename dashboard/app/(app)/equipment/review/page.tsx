import { EmptyState } from "@/components/ui/EmptyState";
import { ModelReviewForm } from "@/components/ModelReviewForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MODEL_REVIEW_ROLES, requireRole } from "@/infrastructure/auth";
import { relativeAge } from "@/lib/format";
import type { CentreList, EquipmentList, Model } from "@/domain/types";

const REVIEWED: Record<string, string> = {
  link: "linked to a catalogue model",
  approve_text: "approved as printed",
  reject: "rejected",
};

export const dynamic = "force-dynamic";

export default async function EquipmentReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; reviewed?: string }>;
}) {
  const session = await requireRole(MODEL_REVIEW_ROLES);
  const params = await searchParams;
  const q = (params.q ?? "").trim();

  let queue: EquipmentList = { items: [], next_cursor: null };
  let models: Model[] = [];
  let centreNames: Record<string, string> = {};
  let error: string | null = null;
  try {
    const query = new URLSearchParams({
      model_review_state: "pending",
      limit: "100",
    });
    if (q) query.set("q", q);
    const [equipment, catalogue, centres] = await Promise.all([
      apiGet<EquipmentList>(`/v1/equipment?${query.toString()}`, session.phone),
      apiGet<Model[]>("/v1/models?limit=200", session.phone),
      apiGet<CentreList>("/v1/centres?limit=200", session.phone),
    ]);
    queue = equipment;
    models = catalogue.filter((model) => model.active);
    centreNames = Object.fromEntries(
      centres.items.map((centre) => [centre.id, centre.centre_name]),
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The review queue could not load.";
  }

  const items = queue.items;

  return (
    <>
      <PageHeader
        title="Model review"
        subtitle="Equipment saved with a free-text model waits here for a master-data decision."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">pending</span>
          </>
        }
      />

      {params.reviewed && REVIEWED[params.reviewed] ? (
        <div className="banner banner-ok" role="status">
          Equipment {REVIEWED[params.reviewed]}.
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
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
        <button type="submit" className="btn">
          Search
        </button>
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

      {items.map((equipment) => (
        <Panel
          key={equipment.id}
          title={equipment.model_text ?? "Unnamed model"}
        >
          <dl className="kv two-col">
            <div>
              <dt>Make</dt>
              <dd>{equipment.make ?? "—"}</dd>
            </div>
            <div>
              <dt>Serial number</dt>
              <dd>{equipment.serial_number ?? "—"}</dd>
            </div>
            <div>
              <dt>Centre</dt>
              <dd>{centreNames[equipment.centre_id] ?? equipment.centre_id}</dd>
            </div>
            <div>
              <dt>Saved</dt>
              <dd>{relativeAge(equipment.created_at)}</dd>
            </div>
          </dl>
          <ModelReviewForm equipmentId={equipment.id} models={models} />
        </Panel>
      ))}
    </>
  );
}
