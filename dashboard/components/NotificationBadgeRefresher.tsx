"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * WEB-05 / G6: keep the sidebar unread badge in step with the inbox.
 *
 * The badge count is fetched by the shared server layout, which Next.js does
 * not re-fetch on client-side navigation. Re-run the layout when the user
 * opens Notifications in-app and when the window/tab regains focus so
 * notifications that arrived while away show up without a manual reload.
 */
export function NotificationBadgeRefresher() {
  const router = useRouter();
  const pathname = usePathname();
  const previousPathname = useRef<string | null>(null);

  useEffect(() => {
    const previous = previousPathname.current;
    previousPathname.current = pathname;
    // Initial mount is already a fresh server render; only in-app navigation
    // into Notifications needs the layout refreshed.
    if (
      pathname === "/notifications" &&
      previous !== null &&
      previous !== "/notifications"
    ) {
      router.refresh();
    }
  }, [pathname, router]);

  useEffect(() => {
    const refreshOnFocus = () => router.refresh();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [router]);

  return null;
}
