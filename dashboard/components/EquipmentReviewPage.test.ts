// @vitest-environment jsdom
/**
 * G10 / MDA-020..027, MDA-293/295/296: equipment review master-detail queue
 * with status tabs/counts, oldest-first + staleness cue, cursor trail paging,
 * search backlog counts, reviewed-item history, role-safe links, model
 * catalogue degradation and signed (non-spoofable) success banner.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  formProps: [] as Record<string, unknown>[],
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  MODEL_REVIEW_ROLES: ["master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["master_data_admin"],
  }),
}));

vi.mock("@/components/ModelReviewForm", () => ({
  ModelReviewForm: (props: Record<string, unknown>) => {
    mocks.formProps.push(props);
    return null;
  },
}));

import EquipmentReviewPage from "../app/(app)/equipment/review/page";
import { decodeReviewTrail } from "@/lib/model-review";
import { signReviewFeedback } from "@/lib/review-feedback";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");
const NEXT_CURSOR = Buffer.from(
  "2026-11-30T10:00:00+00:00|22222222-2222-4222-8222-222222222222",
).toString("base64url");
const ORIGINAL_JWT = process.env.JWT_SECRET;
const HOUR_MS = 60 * 60 * 1000;

const equipmentWithPhoto = {
  id: "eq-1",
  centre_id: "centre-1",
  centre_name: "Shree Diagnostics",
  make: "Anita",
  model_id: null,
  model_name: null,
  model_code: null,
  model_text: "ANITA UNKNOWN 500",
  serial_number: "ANITA-1",
  asset_ref: "AST-99",
  status: "active",
  install_date: "2024-04-12",
  warranty_until: "2027-04-11",
  nameplate_attachment_id: "att-1",
  model_review_state: "pending",
  model_review_note: null,
  model_reviewed_by: null,
  model_reviewed_by_name: null,
  model_reviewed_at: null,
  created_by: "user-9",
  created_by_name: "Field Engineer",
  // Relative to the test clock so the >48h staleness cue stays deterministic.
  created_at: new Date(Date.now() - 72 * HOUR_MS).toISOString(),
};

const equipmentWithoutPhoto = {
  ...equipmentWithPhoto,
  id: "eq-2",
  centre_id: "centre-2",
  centre_name: null,
  make: null,
  model_id: null,
  model_name: null,
  model_code: null,
  model_text: "Unknown portable X-ray",
  serial_number: "PX-2",
  asset_ref: null,
  install_date: null,
  warranty_until: null,
  nameplate_attachment_id: null,
  created_by: null,
  created_by_name: null,
  // Fresh pending item (<48h) regardless of when the suite runs.
  created_at: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
};

const approvedEquipment = {
  ...equipmentWithPhoto,
  id: "eq-approved",
  model_id: "m1",
  model_name: "Anita CT 64",
  model_code: "ANITA-CT-64",
  model_text: "Anita CT 64",
  model_review_state: "approved",
  model_review_note: "Matched on the nameplate photo.",
  model_reviewed_by: "user-1",
  model_reviewed_by_name: "Meera Joshi",
  model_reviewed_at: "2026-12-20T10:00:00Z",
};

const models = [
  {
    id: "m1",
    product_code: "ANITA-CT-64",
    name: "Anita CT 64",
    brand: "Anita",
    family: "CT",
    active: true,
    public_description: null,
    website_published: true,
  },
  {
    id: "m2",
    product_code: "SIEMENS-MR-1",
    name: "Siemens MR 1",
    brand: "Siemens",
    family: "MRI",
    active: true,
    public_description: null,
    website_published: false,
  },
];

const stateCounts = {
  pending: 12,
  approved: 3,
  rejected: 1,
  not_required: 4,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  process.env.JWT_SECRET = "g10-page-test-secret";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.formProps.length = 0;
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/equipment?")) {
      return {
        items: [equipmentWithPhoto, equipmentWithoutPhoto],
        next_cursor: null,
        total_count: 2,
        state_counts: stateCounts,
      };
    }
    if (path.startsWith("/v1/models?")) return models;
    throw new Error(`unexpected apiGet ${path}`);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  if (ORIGINAL_JWT === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = ORIGINAL_JWT;
});

async function renderPage(params: Record<string, string> = {}) {
  const element = (await EquipmentReviewPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

function text() {
  return container.textContent?.replace(/\s+/g, " ") ?? "";
}

function queuePath() {
  const call = mocks.apiGet.mock.calls.find(([path]) =>
    String(path).startsWith("/v1/equipment?"),
  );
  return String(call?.[0] ?? "");
}

describe("EquipmentReviewPage G10", () => {
  it("renders a master-detail queue with tabs/counts, oldest-first default, staleness cue and role-safe links", async () => {
    await renderPage();
    expect(queuePath()).toBe(
      "/v1/equipment?limit=50&model_review_state=pending&order=oldest",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/models?limit=200",
      "+919812345678",
    );
    const pageText = text();
    expect(pageText).toContain("Pending (12)");
    expect(pageText).toContain("Approved (3)");
    expect(pageText).toContain("Rejected (1)");
    expect(pageText).toContain("All (20)");
    expect(container.querySelector(".page-meta")?.textContent).toContain(
      "2pending equipment",
    );

    const tabs = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".equipment-review-tabs a"),
    );
    expect(tabs.find((link) => link.textContent?.startsWith("Pending"))?.getAttribute("href")).toBe(
      "/equipment/review",
    );
    expect(tabs.find((link) => link.textContent?.startsWith("Approved"))?.getAttribute("href")).toBe(
      "/equipment/review?tab=approved",
    );
    const oldest = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".equipment-order a"),
    ).find((link) => link.textContent?.trim() === "Oldest first");
    expect(oldest?.getAttribute("aria-current")).toBe("true");
    expect(
      Array.from(container.querySelectorAll<HTMLAnchorElement>(".equipment-order a")).find(
        (link) => link.textContent?.trim() === "Newest first",
      )?.getAttribute("href"),
    ).toBe("/equipment/review?order=newest");

    const listItems = Array.from(
      container.querySelectorAll<HTMLElement>(".equipment-scan-item"),
    );
    expect(listItems).toHaveLength(2);
    expect(listItems[0].classList.contains("is-selected")).toBe(true);
    expect(listItems[0].classList.contains("equipment-stale")).toBe(true);
    expect(listItems[0].textContent).toContain("Over 48h pending");
    expect(listItems[0].textContent).toContain("Shree Diagnostics");
    expect(listItems[1].textContent).toContain("Centre unavailable");
    expect(listItems[1].textContent).not.toContain("centre-2");
    expect(listItems[1].classList.contains("equipment-stale")).toBe(false);
    const selectEq2 = listItems[1].querySelector<HTMLAnchorElement>("a");
    expect(selectEq2?.getAttribute("href")).toContain("equipment=eq-2");
    expect(selectEq2?.getAttribute("href")).toContain(
      "#equipment-review-selected",
    );

    // Only the selected item is rendered as a full detail card/form.
    expect(container.querySelector("#equipment-eq-1")).not.toBeNull();
    expect(container.querySelector("#equipment-eq-2")).toBeNull();
    const detail = container.querySelector("#equipment-eq-1") as HTMLElement;
    expect(detail.querySelector("img")?.getAttribute("src")).toBe(
      "/api/attachments/att-1",
    );
    expect(detail.querySelector("img")?.getAttribute("alt")).toContain(
      "Anita · ANITA UNKNOWN 500 · SN ANITA-1",
    );
    expect(detail.textContent).toContain("AST-99");
    expect(detail.textContent).toContain("2024");
    expect(detail.textContent).toContain("2027");
    expect(detail.querySelector('a[href="/centres/centre-1"]')?.textContent).toBe(
      "Shree Diagnostics",
    );
    expect(
      detail.querySelector('a[href="/equipment/eq-1"]')?.textContent,
    ).toContain("Open equipment & service history");
    expect(mocks.formProps).toHaveLength(1);
    expect(mocks.formProps[0].equipmentId).toBe("eq-1");
    expect(mocks.formProps[0].equipmentMake).toBe("Anita");
    expect(mocks.formProps[0].suggestedModelId).toBe("m1");
    expect(mocks.formProps[0].returnTo).toBe("/equipment/review");
  });

  it("shows the review queue columns, Review action, context callout and compact catalogue models panel", async () => {
    await renderPage();
    const head = Array.from(
      container.querySelectorAll(".equipment-scan-head > span"),
    ).map((cell) => cell.textContent);
    expect(head).toEqual([
      "Captured model / centre",
      "Age",
      "Status",
      "Actions",
    ]);
    const firstRow = container.querySelector(".equipment-scan-item .equipment-scan-link") as HTMLElement;
    expect(firstRow.querySelector(".equipment-scan-action")?.textContent).toBe(
      "Review",
    );
    expect(firstRow.textContent).toContain("Over 48h pending");
    expect(firstRow.querySelector(".equipment-scan-age")?.textContent).toContain(
      "3d ago",
    );
    const callout = container.querySelector('.review-context[aria-label="How review works"]');
    expect(callout?.textContent).toContain("link to a catalogue model");
    expect(callout?.textContent).toContain("approve the printed text");
    expect(callout?.textContent).toContain("reject the printed text");
    expect(callout?.textContent).toContain("bulk review is not offered");
    expect(
      Array.from(container.querySelectorAll("button")).some((button) =>
        /bulk/i.test(button.textContent ?? ""),
      ),
    ).toBe(false);

    const catalogue = container.querySelector("#review-catalogue-models") as HTMLElement;
    expect(catalogue).not.toBeNull();
    expect(
      Array.from(catalogue.querySelectorAll(".review-models-head > span")).map(
        (cell) => cell.textContent,
      ),
    ).toEqual(["Model", "Manufacturer", "Category", "Status"]);
    const modelRows = Array.from(catalogue.querySelectorAll(".review-models-row"));
    expect(modelRows).toHaveLength(2);
    expect(modelRows[0].textContent).toContain("Anita CT 64");
    expect(modelRows[0].textContent).toContain("ANITA-CT-64");
    expect(modelRows[0].textContent).toContain("Anita");
    expect(modelRows[0].textContent).toContain("CT");
    expect(modelRows[0].textContent).toContain("Active");
    expect(
      catalogue.querySelector('a[href="/admin/models"]')?.textContent,
    ).toContain("Open catalogue models");
  });

  it("selects the deep-linked equipment and marks it in the list", async () => {
    await renderPage({ equipment: "eq-2" });
    expect(container.querySelector("#equipment-eq-2")).not.toBeNull();
    expect(container.querySelector("#equipment-eq-1")).toBeNull();
    expect(mocks.formProps).toHaveLength(1);
    expect(mocks.formProps[0].equipmentId).toBe("eq-2");
    expect(mocks.formProps[0].suggestedModelId).toBeNull();
    const selected = container.querySelector<HTMLAnchorElement>(
      ".equipment-scan-item.is-selected a",
    );
    expect(selected?.getAttribute("aria-current")).toBe("true");
    expect(selected?.getAttribute("href")).toContain("equipment=eq-2");
  });

  it("preserves search, tab, order and cursor trail in API, links, returnTo and pager", async () => {
    const trail = Buffer.from(JSON.stringify([CURSOR]), "utf8").toString(
      "base64url",
    );
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment?")) {
        return {
          items: [equipmentWithPhoto],
          next_cursor: NEXT_CURSOR,
          total_count: 150,
          state_counts: stateCounts,
        };
      }
      if (path.startsWith("/v1/models?")) return models;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({
      q: " Anita ",
      tab: "approved",
      order: "oldest",
      trail,
    });
    expect(queuePath()).toBe(
      `/v1/equipment?limit=50&q=Anita&model_review_state=approved&order=oldest&cursor=${encodeURIComponent(CURSOR)}`,
    );
    const pageText = text();
    expect(pageText).toContain(
      "Searching approved equipment for 'Anita'. 150 matches in the approved tab.",
    );
    expect(pageText).toContain("matching · 12 pending backlog");
    expect(pageText).toContain("Page 2 of 3");
    expect(pageText).toContain("of 150 equipment records");
    expect(
      container.querySelector<HTMLInputElement>("#q")?.value,
    ).toBe("Anita");
    expect(
      container.querySelector<HTMLInputElement>('input[name="tab"]')?.value,
    ).toBe("approved");
    expect(
      container.querySelector<HTMLInputElement>('input[name="order"]')?.value,
    ).toBe("oldest");
    const clearSearch = Array.from(container.querySelectorAll<HTMLAnchorElement>("a")).find(
      (link) => link.textContent?.trim() === "Clear search",
    );
    expect(clearSearch?.getAttribute("href")).toBe(
      "/equipment/review?tab=approved&order=oldest",
    );
    const pagerLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".equipment-review-pager a"),
    );
    const previous = pagerLinks.find((link) =>
      link.textContent?.includes("Previous page"),
    );
    const next = pagerLinks.find((link) => link.textContent?.includes("Next page"));
    const previousUrl = new URL(previous?.getAttribute("href") ?? "", "http://local");
    expect(previousUrl.searchParams.get("q")).toBe("Anita");
    expect(previousUrl.searchParams.get("tab")).toBe("approved");
    expect(previousUrl.searchParams.get("order")).toBe("oldest");
    expect(decodeReviewTrail(previousUrl.searchParams.get("trail"))).toEqual([]);
    const nextUrl = new URL(next?.getAttribute("href") ?? "", "http://local");
    expect(decodeReviewTrail(nextUrl.searchParams.get("trail"))).toEqual([
      CURSOR,
      NEXT_CURSOR,
    ]);
    expect(mocks.formProps[0].returnTo).toContain("q=Anita");
    expect(mocks.formProps[0].returnTo).toContain("tab=approved");
    expect(mocks.formProps[0].returnTo).toContain("order=oldest");
    const returnUrl = new URL(
      String(mocks.formProps[0].returnTo),
      "http://local",
    );
    expect(decodeReviewTrail(returnUrl.searchParams.get("trail"))).toEqual([
      CURSOR,
    ]);
  });

  it("shows reviewed decisions and history without a decision form", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment?")) {
        return {
          items: [approvedEquipment],
          next_cursor: null,
          total_count: 1,
          state_counts: stateCounts,
        };
      }
      if (path.startsWith("/v1/models?")) return models;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "approved" });
    expect(queuePath()).toBe(
      "/v1/equipment?limit=50&model_review_state=approved&order=newest",
    );
    const pageText = text();
    expect(pageText).toContain("Reviewed");
    expect(pageText).toContain("Meera Joshi");
    expect(pageText).toContain("Matched on the nameplate photo.");
    expect(pageText).toContain("Review recorded");
    expect(pageText).toContain(
      "Approved and linked to the catalogue model.",
    );
    expect(container.querySelector(".page-meta")?.textContent).toContain(
      "approved equipment",
    );
    expect(mocks.formProps).toHaveLength(0);
    expect(
      container.querySelector('a[href="/equipment/eq-approved"]'),
    ).not.toBeNull();
  });

  it("shows a truthful backlog count and actionable empty state for a no-match search", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment?")) {
        return {
          items: [],
          next_cursor: null,
          total_count: 0,
          state_counts: stateCounts,
        };
      }
      if (path.startsWith("/v1/models?")) return models;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ q: "missing", tab: "pending" });
    const pageText = text();
    expect(pageText).toContain("matching · 12 pending backlog");
    expect(pageText).toContain(
      "Searching pending equipment for 'missing'. 0 matches in the pending tab.",
    );
    expect(pageText).toContain("No pending equipment matches");
    expect(pageText).toContain("The pending backlog is still 12.");
    expect(pageText).toContain("Clear search");
    expect(pageText).not.toContain("The queue is clear");
    expect(
      Array.from(container.querySelectorAll<HTMLAnchorElement>("a")).some(
        (link) => link.getAttribute("href") === "/equipment/review",
      ),
    ).toBe(true);
  });

  it("uses status-specific empty states for reviewed/all tabs", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment?")) {
        return {
          items: [],
          next_cursor: null,
          total_count: 0,
          state_counts: stateCounts,
        };
      }
      if (path.startsWith("/v1/models?")) return models;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "approved" });
    expect(text()).toContain("No approved equipment yet");
    const viewPending = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a"),
    ).find((link) => link.textContent?.trim() === "View pending queue");
    expect(viewPending?.getAttribute("href")).toBe("/equipment/review");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await renderPage({ tab: "pending" });
    expect(text()).toContain("The queue is clear");
    expect(container.querySelector(".equipment-review-workspace")).toBeNull();
    expect(container.querySelector("#review-catalogue-models")).not.toBeNull();
  });

  it("ignores spoofed URL success params and renders/focuses only a signed outcome token", async () => {
    await renderPage({
      reviewed: "link",
      equipment_label: "Spoofed equipment",
      model_label: "Spoofed model",
    });
    expect(container.querySelector("#review-banner")).toBeNull();
    expect(text()).not.toContain("Spoofed equipment");

    const token = signReviewFeedback({
      equipmentId: "eq-1",
      decision: "link",
      equipmentLabel: "Anita · CT 64 · SN ANITA-1",
      modelLabel: "Anita CT 64 (ANITA-CT-64)",
      reviewedAt: "2026-12-24T06:00:00Z",
    });
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await renderPage({ reviewed_token: token });
    const banner = container.querySelector("#review-banner") as HTMLElement;
    expect(banner).not.toBeNull();
    expect(banner.getAttribute("role")).toBe("status");
    expect(banner.textContent).toContain("Anita · CT 64 · SN ANITA-1");
    expect(banner.textContent).toContain("linked to catalogue model");
    expect(banner.textContent).toContain("Anita CT 64 (ANITA-CT-64)");
    expect(document.activeElement).toBe(banner);

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await renderPage({ reviewed_token: `${token}tampered` });
    expect(container.querySelector("#review-banner")).toBeNull();
  });

  it("shows a friendly load error without raw backend text, counts or false empty state", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment?")) {
        throw new Error("SQL detail secret");
      }
      if (path.startsWith("/v1/models?")) return models;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const pageText = text();
    expect(pageText).toContain("The review queue could not load");
    expect(pageText).not.toContain("SQL detail secret");
    expect(container.querySelector(".page-meta")).toBeNull();
    expect(pageText).not.toContain("The queue is clear");
    expect(pageText).not.toContain("View pending queue");
  });

  it("keeps the queue usable when the catalogue model list fails", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment?")) {
        return {
          items: [equipmentWithPhoto],
          next_cursor: null,
          total_count: 1,
          state_counts: stateCounts,
        };
      }
      throw new Error("models down");
    });
    await renderPage();
    expect(text()).toContain("Catalogue models could not be loaded.");
    expect(container.querySelector("#equipment-eq-1")).not.toBeNull();
    expect(mocks.formProps).toHaveLength(1);
    expect(mocks.formProps[0].modelsUnavailable).toBe(true);
  });
});
