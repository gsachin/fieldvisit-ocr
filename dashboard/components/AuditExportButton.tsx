"use client";

import { useState } from "react";

async function errorMessage(response: Response): Promise<string> {
  let text = "";
  try {
    text = (await response.text()).trim();
  } catch {
    text = "";
  }
  if (text) {
    try {
      const parsed = JSON.parse(text) as { detail?: unknown; message?: unknown };
      if (typeof parsed.detail === "string" && parsed.detail.trim()) {
        return parsed.detail;
      }
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        return parsed.message;
      }
    } catch {
      return text;
    }
  }
  return `The export failed (${response.status}).`;
}

export function AuditExportButton({
  href,
  disabled = false,
}: {
  href: string;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function download() {
    if (pending || disabled) return;
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(href, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        throw new Error(await errorMessage(response));
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = /filename="([^"]+)"/i.exec(disposition);
      const filename = match?.[1] ?? "audit-export.csv";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setSuccess("Export downloaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The export failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="audit-export">
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => void download()}
        disabled={disabled || pending}
        aria-busy={pending}
      >
        {pending ? "Preparing export…" : "Export filtered CSV"}
      </button>
      <span className="field-hint">
        Same filters and role masking · max 10,000 rows · private, non-cacheable
        CSV
      </span>
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : null}
      {success ? (
        <span className="field-hint" role="status">
          {success}
        </span>
      ) : null}
    </div>
  );
}
