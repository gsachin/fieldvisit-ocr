"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** MW-12: poll the server-rendered batch page while an async apply runs. */
export function ImportStatusPoller() {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      router.refresh();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [router]);
  return (
    <p className="field-hint" role="status">
      Checking import status automatically — this page refreshes until the job
      finishes.
    </p>
  );
}
