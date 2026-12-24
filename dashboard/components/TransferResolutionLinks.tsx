"use client";

import Link from "next/link";

import {
  transferResolutionActions,
  type TransferResolutionContext,
} from "@/lib/transfers";

/**
 * G04/IU-042: render backend `allowed_actions` recovery hints as working
 * links (opening stock, adjustment, locations, transfers) or focus actions
 * for fields on the current form.
 */
export function TransferResolutionLinks({
  actions,
  context,
}: {
  actions: string[];
  context?: TransferResolutionContext;
}) {
  const items = transferResolutionActions(actions, context);
  if (items.length === 0) return null;
  return (
    <div
      className="transfer-error-actions"
      role="group"
      aria-label="Suggested fixes"
    >
      <span className="field-hint">Suggested fixes:</span>
      <div className="decision-actions">
        {items.map((item) =>
          item.href ? (
            <Link key={item.action} className="btn" href={item.href}>
              {item.label}
            </Link>
          ) : item.focusId ? (
            <button
              key={item.action}
              type="button"
              className="btn"
              onClick={() => {
                const target = document.getElementById(item.focusId ?? "");
                target?.scrollIntoView?.({ block: "center" });
                target?.focus();
              }}
            >
              {item.label}
            </button>
          ) : null,
        )}
      </div>
    </div>
  );
}
