import { statusLabel } from "@/lib/format";

const TONES: Record<string, string> = {
  pending: "pending",
  pending_approval: "pending",
  proposed: "pending",
  approved: "approved",
  completed: "approved",
  rejected: "rejected",
  cancelled: "rejected",
  returned: "returned",
  awaiting_information: "returned",
  in_progress: "returned",
  submitted: "returned",
  draft: "neutral",
};

export function StatusPill({ status }: { status: string }) {
  const tone = TONES[status] ?? "neutral";
  return <span className={`pill pill-${tone}`}>{statusLabel(status)}</span>;
}
