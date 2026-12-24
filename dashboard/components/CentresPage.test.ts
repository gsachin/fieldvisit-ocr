// @vitest-environment jsdom

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  CENTRE_ROLES: ["inventory_user", "master_data_admin", "system_admin", "reporting_manager"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Centre Admin",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  }),
}));

import CentresPage from "../app/(app)/centres/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage(params: Record<string, string>) {
  const element = (await CentresPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("approved centres cursor paging", () => {
  it("forwards cursor and search to the API", async () => {
    mocks.apiGet.mockResolvedValue({ items: [], next_cursor: null });

    await renderPage({ q: "Anita", cursor: "cursor-2" });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=100&status=active&q=Anita&cursor=cursor-2",
      "+919700000001",
    );
  });

  it("renders a preserved-search More centres link and resets to newest", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "centre-1",
          centre_name: "Anita Diagnostic Centre",
          centre_code: "ADC-1",
          owner_name: null,
          contact_name: null,
          phones: ["+919700000002"],
          services: ["X-ray"],
          working_hours: null,
          status: "active",
          version: 1,
          latitude: null,
          longitude: null,
          address: {
            id: "address-1",
            line1: "Main Road",
            line2: null,
            locality: null,
            district: "Pune",
            state: "Maharashtra",
            pin: "411001",
            post_office: null,
            post_office_name: null,
            latitude: null,
            longitude: null,
            verification_status: "unverified",
          },
          approved_at: "2026-12-01T10:00:00Z",
        },
      ],
      next_cursor: "cursor-next",
    });

    await renderPage({ q: "Anita" });

    const more = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "More centres",
    );
    expect(more?.getAttribute("href")).toBe("/centres?q=Anita&cursor=cursor-next");

    const clear = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Clear",
    );
    expect(clear?.getAttribute("href")).toBe("/centres?q=Anita");
  });
});
