// MaterialSlipEvidence.tsx is a client component
"use client";

import { useState } from "react";

export function MaterialSlipEvidence({
  attachmentId,
  materialName,
  ticketCode,
}: {
  attachmentId: string;
  materialName: string;
  ticketCode?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const href = `/api/attachments/${attachmentId}`;
  const alt = `Material slip for ${materialName}${
    ticketCode ? ` (${ticketCode})` : ""
  }`;
  return (
    <div className="evidence">
      <div className="evidence-media">
        {failed ? (
          <div className="evidence-fallback" role="status">
            Material slip could not be displayed — open full size or refresh.
          </div>
        ) : (
          <a
            className="material-evidence"
            href={href}
            target="_blank"
            rel="noreferrer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={href}
              alt={alt}
              onError={() => setFailed(true)}
            />
          </a>
        )}
      </div>
      <div className="evidence-meta">
        <strong>{alt}</strong>
        <a
          className="btn btn-sm"
          href={href}
          target="_blank"
          rel="noreferrer"
        >
          Open full size
        </a>
      </div>
    </div>
  );
}
