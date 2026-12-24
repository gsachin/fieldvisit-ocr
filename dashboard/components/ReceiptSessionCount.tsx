"use client";

import { useEffect, useState } from "react";

import {
  RECEIPT_SESSION_STORAGE_KEY,
  addReceiptSessionEntry,
  parseReceiptSessionEntries,
  receiptSessionSummary,
  type ReceiptSessionEntry,
} from "@/lib/receipt-session";

/**
 * MDA-185 / MDA-154: "This session: N receipt lines recorded" summary.
 * `saved` is only passed after the server verified the saved receipt belongs
 * to the signed-in actor, so URL parameters cannot inflate the count.
 */
export function ReceiptSessionCount({
  saved,
}: {
  saved?: ReceiptSessionEntry | null;
}) {
  const [entries, setEntries] = useState<ReceiptSessionEntry[]>([]);
  const savedId = saved?.id ?? "";
  const savedSupplier = saved?.supplier ?? "";
  const savedReference = saved?.reference ?? "";
  const savedLineNo = saved?.lineNo ?? "";
  const savedDay = saved?.day ?? "";

  useEffect(() => {
    let next: ReceiptSessionEntry[] = [];
    try {
      next = parseReceiptSessionEntries(
        window.sessionStorage.getItem(RECEIPT_SESSION_STORAGE_KEY),
      );
    } catch {
      next = [];
    }
    if (savedId) {
      const merged = addReceiptSessionEntry(next, {
        id: savedId,
        supplier: savedSupplier,
        reference: savedReference,
        lineNo: savedLineNo,
        day: savedDay,
      });
      if (merged !== next) {
        next = merged;
        try {
          window.sessionStorage.setItem(
            RECEIPT_SESSION_STORAGE_KEY,
            JSON.stringify(next),
          );
        } catch {
          // Storage unavailable: still show the in-memory session count.
        }
      }
    }
    setEntries(next);
  }, [savedId, savedSupplier, savedReference, savedLineNo, savedDay]);

  const summary = receiptSessionSummary(entries);
  if (!summary) return null;
  return (
    <div className="banner receipt-session-count" role="status">
      {summary}
    </div>
  );
}
