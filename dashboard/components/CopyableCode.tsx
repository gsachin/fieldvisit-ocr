"use client";

import { useState } from "react";

/**
 * G11/MDA-043/060: immutable identifiers render as static monospace values
 * with an explicit copy affordance instead of editable-looking disabled
 * inputs. `title` carries the "cannot be changed" tooltip copy.
 */
export function CopyableCode({
  value,
  label = "code",
  title,
}: {
  value: string;
  label?: string;
  title?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      setCopied(false);
    }
  }

  return (
    <span className="copyable-code" title={title}>
      <code className="mono copyable-code-value">{value}</code>
      <button
        type="button"
        className="btn btn-small copy-code-button"
        onClick={() => void copy()}
        aria-label={`Copy ${label} ${value}`}
        title={title ?? `Copy ${label}`}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? `${label} copied` : ""}
      </span>
    </span>
  );
}
