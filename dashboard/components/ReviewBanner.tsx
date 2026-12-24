"use client";

import { useEffect, useRef } from "react";

import { modelReviewBannerText } from "@/lib/model-review";

/**
 * G10/MDA-027/296: trusted review outcome banner. Receives already-verified
 * payload fields from the server page; focuses itself on mount so keyboard
 * and screen-reader users land on the outcome after a decision redirect.
 */
export function ReviewBanner({
  equipmentLabel,
  decision,
  modelLabel,
}: {
  equipmentLabel: string;
  decision: string;
  modelLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [equipmentLabel, decision, modelLabel]);
  const banner = modelReviewBannerText(decision);
  if (!banner) return null;
  return (
    <div
      ref={ref}
      id="review-banner"
      className="banner banner-ok"
      role="status"
      tabIndex={-1}
    >
      <strong>{equipmentLabel || "Equipment"}</strong>{" "}
      {decision === "link" ? (
        <>
          was linked to catalogue model{" "}
          <strong>{modelLabel || "selected model"}</strong>.
        </>
      ) : (
        <>was {banner}.</>
      )}
    </div>
  );
}
