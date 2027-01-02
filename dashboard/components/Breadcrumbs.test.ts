// @vitest-environment jsdom
/** Flow 03: shared breadcrumb rendering and accessible current item. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Breadcrumbs } from "./Breadcrumbs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderBreadcrumbs(
  props: Parameters<typeof Breadcrumbs>[0],
) {
  await act(async () => {
    root.render(createElement(Breadcrumbs, props));
  });
}

describe("Breadcrumbs component (Flow 03)", () => {
  it("renders a labelled nav with links, decorative separators and aria-current", async () => {
    await renderBreadcrumbs({
      route: "/queue/[id]",
      roles: ["reporting_manager"],
      parentHref: "/queue?status=approved&cursor=cur-1",
      currentLabel: "Create centre",
    });
    const nav = container.querySelector("nav.crumb");
    expect(nav?.getAttribute("aria-label")).toBe("Breadcrumb");
    const links = Array.from(nav?.querySelectorAll("a") ?? []);
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Centre approvals", "/queue?status=approved&cursor=cur-1"],
    ]);
    const separators = Array.from(nav?.querySelectorAll(".crumb-sep") ?? []);
    expect(separators).toHaveLength(1);
    expect(separators[0]?.getAttribute("aria-hidden")).toBe("true");
    const current = nav?.querySelector(".crumb-current");
    expect(current?.textContent).toBe("Create centre");
    expect(current?.tagName).toBe("SPAN");
    expect(current?.getAttribute("aria-current")).toBe("page");
    expect(nav?.querySelectorAll("a")).toHaveLength(1);
  });

  it("renders the queue landing Home / Centre approvals trail", async () => {
    await renderBreadcrumbs({
      route: "/queue",
      roles: ["reporting_manager"],
      includeHome: true,
    });
    const links = Array.from(container.querySelectorAll("a"));
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Home", "/"],
    ]);
    expect(container.querySelector(".crumb-current")?.textContent).toBe(
      "Centre approvals",
    );
  });

  it("renders an inaccessible parent as plain text with no dead link", async () => {
    for (const role of ["inventory_user", "website_admin"]) {
      await renderBreadcrumbs({
        route: "/submissions/[id]",
        roles: [role],
        currentLabel: "Submission",
      });
      const nav = container.querySelector("nav.crumb");
      expect(nav?.querySelectorAll("a")).toHaveLength(0);
      expect(nav?.querySelector('a[href="/queue"]')).toBeNull();
      const plain = nav?.querySelector(".crumb-plain");
      expect(plain?.tagName).toBe("SPAN");
      expect(plain?.textContent).toBe("Centre approvals");
      expect(plain?.getAttribute("aria-current")).toBeNull();
      expect(nav?.querySelector(".crumb-current")?.textContent).toBe(
        "Submission",
      );
    }

    await renderBreadcrumbs({
      route: "/submissions/[id]",
      roles: ["reporting_manager"],
      currentLabel: "Submission",
    });
    expect(
      container.querySelector('nav.crumb a[href="/queue"]')?.textContent,
    ).toBe("Centre approvals");
  });
});
