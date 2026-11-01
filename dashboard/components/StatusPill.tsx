import { statusLabel } from "@/lib/format";

const KNOWN = new Set(["pending", "approved", "rejected", "returned"]);

export function StatusPill({ status }: { status: string }) {
  const tone = KNOWN.has(status) ? status : "neutral";
  return <span className={`pill pill-${tone}`}>{statusLabel(status)}</span>;
}
