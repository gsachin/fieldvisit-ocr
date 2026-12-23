import Link from "next/link";

import { scorePercent } from "@/lib/format";
import type { MatchCandidate } from "@/domain/types";

export function MatchList({
  candidates,
  currentCentreId,
  kind,
}: {
  candidates: MatchCandidate[];
  currentCentreId?: string | null;
  kind?: string;
}) {
  const visible = candidates.filter(
    (candidate) => candidate.centre_id !== currentCentreId,
  );
  if (!visible.length) {
    return (
      <p className="muted">
        {kind === "update"
          ? "No other close matches in the approved master for this update."
          : "No close matches in the approved master. This looks like a new centre."}
      </p>
    );
  }
  return (
    <div className="match-list">
      {visible.map((candidate) => (
        <div className="match" key={candidate.centre_id}>
          <div className="match-head">
            <Link
              href={`/centres/${candidate.centre_id}`}
              className="match-name"
            >
              {candidate.centre_name}
            </Link>
            <span className="match-score">{scorePercent(candidate.score)}</span>
          </div>
          <div className="score-track" aria-hidden="true">
            <div
              className="score-fill"
              style={{ width: `${Math.min(100, candidate.score * 100)}%` }}
            />
          </div>
          <div className="match-reasons">
            {[
              candidate.centre_code ? `Code: ${candidate.centre_code}` : null,
              candidate.reasons.length
                ? candidate.reasons.join(", ")
                : "similar name or location",
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
          {candidate.address ? (
            <div className="match-address">{candidate.address}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
