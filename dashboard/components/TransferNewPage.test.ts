// @vitest-environment jsdom
/** G04/MDA-191: new-transfer page loads only locations (no capped material set). */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  session: {
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  },
  wizardProps: [] as Record<string, unknown>[],
}));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  TRANSFER_ROLES: ["inventory_user", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

vi.mock("@/components/TransferWizard", () => ({
  TransferWizard: (props: Record<string, unknown>) => {
    mocks.wizardProps.push(props);
    return null;
  },
}));

import NewTransferPage from "../app/(app)/inventory/transfers/new/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.wizardProps.length = 0;
  mocks.session.roles = ["inventory_user"];
  mocks.apiGet.mockResolvedValue({
    items: [
      {
        id: "loc-src",
        code: "LOC-SRC",
        name: "Central store",
        kind: "stores",
        active: true,
      },
      {
        id: "loc-off",
        code: "LOC-OFF",
        name: "Closed store",
        kind: "stores",
        active: false,
      },
    ],
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderPage() {
  const element = (await NewTransferPage()) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("NewTransferPage G04 P1", () => {
  it("loads only locations and renders the server-search transfer wizard with active locations", async () => {
    await renderPage();
    expect(mocks.apiGet).toHaveBeenCalledTimes(1);
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/stock-locations",
      "+919700000001",
    );
    expect(mocks.wizardProps).toHaveLength(1);
    expect(
      (mocks.wizardProps[0].locations as { id: string }[]).map((item) => item.id),
    ).toEqual(["loc-src"]);
    expect(
      container.querySelectorAll('a[href="/inventory/transfers"]'),
    ).toHaveLength(1);
    expect(container.textContent).not.toContain("All transfers");
  });

  it("shows the read-only callout for roles without transfer permission without loading reference data", async () => {
    mocks.session.roles = ["master_data_admin"];
    mocks.apiGet.mockClear();
    await renderPage();
    expect(container.textContent).toContain("Transfer dispatch restricted");
    expect(container.textContent).toContain(
      "Only inventory users or system admins can dispatch, receive or cancel stock transfers. Use the transfers list to review existing records.",
    );
    expect(mocks.wizardProps).toHaveLength(0);
    expect(mocks.apiGet).not.toHaveBeenCalled();
  });

  it("shows a friendly error when locations cannot load", async () => {
    mocks.apiGet.mockRejectedValueOnce(new Error("SQL detail secret"));
    await renderPage();
    expect(container.textContent).toContain(
      "Stock locations could not load. Check your connection and try again.",
    );
    expect(container.textContent).not.toContain("SQL detail secret");
    expect(
      container.querySelector('a[href="/inventory/locations"]'),
    ).toBeNull();
  });

  it("links to stock locations when no active location exists", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      items: [
        {
          id: "loc-off",
          code: "LOC-OFF",
          name: "Closed store",
          kind: "stores",
          active: false,
        },
      ],
    });
    await renderPage();
    expect(container.textContent).toContain(
      "No active stock locations are available.",
    );
    const link = Array.from(container.querySelectorAll("a")).find((anchor) =>
      anchor.textContent?.includes("Add or activate a stock location"),
    );
    expect(link?.getAttribute("href")).toBe("/inventory/locations");
    expect(mocks.wizardProps).toHaveLength(0);
  });
});
