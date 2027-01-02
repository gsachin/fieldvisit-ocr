import { statusLabel } from "@/lib/format";

const TONES: Record<string, string> = {
  pending: "pending",
  pending_approval: "pending",
  // T14: post-approval commercial lifecycle states.
  commercial_approved: "pending",
  inventory_verified: "info",
  proposed: "pending",
  approved: "approved",
  accepted: "approved",
  issued: "info",
  ready: "approved",
  not_generated: "neutral",
  expired: "returned",
  completed: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
  received: "approved",
  returned: "returned",
  awaiting_information: "returned",
  in_progress: "returned",
  submitted: "returned",
  draft: "neutral",
  validated: "neutral",
  queued: "pending",
  running: "pending",
  dispatched: "pending",
  failed: "rejected",
  // MW-16: outbox delivery monitor statuses.
  sent: "approved",
  // MW-20: cycle count line states.
  match: "approved",
  variance: "rejected",
  not_counted: "neutral",
  counted: "pending",
};

// MW-01.3/MW-08: stock status tones from the availability read model.
const STOCK_TONES: Record<string, string> = {
  out_of_stock: "rejected",
  below_minimum: "pending",
  in_stock: "approved",
  no_minimum_set: "neutral",
  negative_exception: "rejected",
  // MW-15: projection drift health states.
  in_sync: "approved",
  stale: "rejected",
  unknown: "neutral",
};

// MW-08 accessibility: stock status is conveyed by icon + text, never colour alone.
const STOCK_ICONS: Record<string, string> = {
  out_of_stock: "✕",
  below_minimum: "▲",
  in_stock: "✓",
  no_minimum_set: "–",
  negative_exception: "!",
  in_sync: "✓",
  stale: "▲",
  unknown: "–",
  match: "✓",
  variance: "!",
  not_counted: "–",
  counted: "•",
};

const STATUS_ICONS: Record<string, string> = {
  cancelled: "↩",
  proposed: "◷",
};

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const tone = TONES[status] ?? STOCK_TONES[status] ?? "neutral";
  const icon = STOCK_ICONS[status] ?? STATUS_ICONS[status];
  return (
    <span className={`pill pill-${tone}`}>
      {icon ? (
        <span className="pill-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {label ?? statusLabel(status)}
    </span>
  );
}
