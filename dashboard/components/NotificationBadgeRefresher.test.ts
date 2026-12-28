// @vitest-environment jsdom
/** WEB-05 / G6: refresh the sidebar unread badge on Notifications and focus. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({
  pathname: "/queue",
}));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
}));

import { NotificationBadgeRefresher } from "./NotificationBadgeRefresher";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

async function renderAt(pathname: string) {
  nav.pathname = pathname;
  await act(async () => {
    root.render(createElement(NotificationBadgeRefresher));
  });
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: state,
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  nav.pathname = "/queue";
  router.refresh.mockReset();
  setVisibility("visible");
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  setVisibility("visible");
});

describe("NotificationBadgeRefresher (WEB-05 / G6)", () => {
  it("does not refresh on initial mount, then refreshes when opening Notifications in-app", async () => {
    await renderAt("/queue");
    expect(router.refresh).not.toHaveBeenCalled();

    await renderAt("/notifications");
    expect(router.refresh).toHaveBeenCalledTimes(1);

    // Re-rendering on the same Notifications route (e.g. tab query change)
    // must not trigger another layout refresh.
    await renderAt("/notifications");
    expect(router.refresh).toHaveBeenCalledTimes(1);

    await renderAt("/reports");
    expect(router.refresh).toHaveBeenCalledTimes(1);

    await renderAt("/notifications");
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("refreshes when the window regains focus", async () => {
    await renderAt("/queue");
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes when the tab becomes visible again, but not while hidden", async () => {
    await renderAt("/queue");
    setVisibility("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(router.refresh).not.toHaveBeenCalled();

    setVisibility("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("removes focus listeners on unmount", async () => {
    await renderAt("/queue");
    await act(async () => root.unmount());
    container.remove();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
