"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * G09 / MDA-088: queue outcome/error banner that moves keyboard focus to
 * itself on mount (after a decision redirect or an error render), with a
 * programmatic tab stop so the message and its action links are announced.
 */
export function QueueFocusBanner({
  id,
  role,
  tone = "ok",
  children,
}: {
  id?: string;
  role: "status" | "alert";
  tone?: "ok" | "error" | "warn";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div
      ref={ref}
      id={id}
      className={`banner banner-${tone}`}
      role={role}
      tabIndex={-1}
    >
      {children}
    </div>
  );
}
