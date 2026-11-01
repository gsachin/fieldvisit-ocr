import { kindLabel } from "@/lib/format";

export function KindBadge({ kind }: { kind: "create" | "update" | "merge" }) {
  return (
    <span className={`kind kind-${kind}`}>
      <span className="kind-dot" aria-hidden="true" />
      {kindLabel(kind)}
    </span>
  );
}
