// @vitest-environment jsdom
/**
 * G10 / MDA-016, MDA-017, MDA-292: equipment review queue cards show the
 * nameplate photo/no-photo state, full evidence context, centre links and
 * returnTo context; success banner names the decided equipment.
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

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");
const NEXT_CURSOR = Buffer.from(
  "2026-11-30T10:00:00+00:00|22222222-2222-4222-8222-222222222222",
).toString("base64url");

const equipmentWithPhoto = {
  id: "eq-1",
  centre_id: "centre-1",
  centre_name: "Shree Diagnostics",
  make: "Anita",
  model_id: "m-old",
  model_name: "Anita CT 64",
  model_code: "ANITA-CT-64",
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
  created_at: "2026-12-01T10:15:00Z",
};

const equipmentWithoutPhoto = {
  ...equipmentWithPhoto,
  id: "eq-2",
  centre_id: "centre-2",
  centre_name: null,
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
  created_at: "2026-12-01T09:00:00Z",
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
    product_code: "INACTIVE",
    name: "Inactive model",
    brand: "Anita",
    family: "CT",
    active: false,
    public_description: null,
    website_published: false,
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.formProps.length = 0;
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/equipment")) {
      return {
        items: [equipmentWithPhoto, equipmentWithoutPhoto],
        next_cursor: null,
      };
    }
    if (path.startsWith("/v1/models")) return models;
    throw new Error(`unexpected apiGet ${path}`);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderPage(params: Record<string, string> = {}) {
  const element = (await EquipmentReviewPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("EquipmentReviewPage G10", () => {
  it("renders nameplate photo/no-photo state and full evidence context", async () => {
    await renderPage({ q: " Anita ", cursor: CURSOR });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/equipment?model_review_state=pending&limit=50&q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
      "+919812345678",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/models?limit=200",
      "+919812345678",
    );
    // No 200-centre dependency: centre name comes with the equipment payload.
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/centres"),
      ),
    ).toBe(false);

    const first = container.querySelector("#equipment-eq-1") as HTMLElement;
    expect(first).not.toBeNull();
    const image = first.querySelector("img");
    expect(image?.getAttribute("src")).toBe("/api/attachments/att-1");
    expect(image?.getAttribute("alt")).toContain(
      "Anita · ANITA UNKNOWN 500 · SN ANITA-1",
    );
    const photoLink = first.querySelector("a.equipment-nameplate-link");
    expect(photoLink?.getAttribute("href")).toBe("/api/attachments/att-1");
    expect(photoLink?.getAttribute("target")).toBe("_blank");
    expect(first.textContent).toContain("AST-99");
    expect(first.textContent).toContain("2024");
    expect(first.textContent).toContain("2027");
    expect(first.textContent).toContain("ANITA-CT-64 · Anita CT 64");
    expect(first.textContent).toContain("Field Engineer");
    const centreLink = first.querySelector('a[href="/centres/centre-1"]');
    expect(centreLink?.textContent).toBe("Shree Diagnostics");

    const second = container.querySelector("#equipment-eq-2") as HTMLElement;
    expect(second.querySelector("img")).toBeNull();
    expect(second.textContent).toContain("No nameplate photo");
    expect(
      second.querySelector('a[href="/centres/centre-2"]')?.textContent,
    ).toBe("centre-2");

    expect(mocks.formProps).toHaveLength(2);
    expect(mocks.formProps[0].returnTo).toBe(
      `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(mocks.formProps[0].equipmentLabel).toBe(
      "Anita · ANITA UNKNOWN 500 · SN ANITA-1",
    );
    expect(mocks.formProps[0].models).toEqual([models[0]]);
  });

  it("names the decided equipment and outcome in the success banner", async () => {
    await renderPage({
      reviewed: "link",
      equipment_label: "Anita · ANITA UNKNOWN 500 · SN ANITA-1",
      model_label: "Anita CT 64 (ANITA-CT-64)",
      q: "Anita",
      cursor: CURSOR,
    });
    const banner = container.querySelector("#review-banner") as HTMLElement;
    expect(banner).not.toBeNull();
    expect(banner.getAttribute("role")).toBe("status");
    expect(banner.textContent).toContain("Anita · ANITA UNKNOWN 500 · SN ANITA-1");
    expect(banner.textContent).toContain("linked to catalogue model");
    expect(banner.textContent).toContain("Anita CT 64 (ANITA-CT-64)");
    expect(mocks.formProps[0].returnTo).toBe(
      `/equipment/review?q=Anita&cursor=${encodeURIComponent(CURSOR)}`,
    );
  });

  it("names rejected equipment in the banner", async () => {
    await renderPage({
      reviewed: "reject",
      equipment_label: "Anita · CT 64 · SN A-9",
    });
    const banner = container.querySelector("#review-banner") as HTMLElement;
    expect(banner.textContent).toContain("Anita · CT 64 · SN A-9");
    expect(banner.textContent).toContain("was rejected.");
  });

  it("renders cursor pager links and reports an invalid cursor without forwarding it", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/equipment")) {
        return { items: [equipmentWithPhoto], next_cursor: NEXT_CURSOR };
      }
      if (path.startsWith("/v1/models")) return models;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ q: "Anita" });
    const queueCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/equipment"),
    );
    expect(String(queueCall?.[0])).not.toContain("cursor=");
    const newer = Array.from(container.querySelectorAll("a.btn")).find(
      (link) => link.textContent?.trim() === "Load older",
    );
    expect(newer?.getAttribute("href")).toBe(
      `/equipment/review?q=Anita&cursor=${encodeURIComponent(NEXT_CURSOR)}`,
    );

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockClear();
    await renderPage({ cursor: "bad-cursor" });
    expect(container.textContent).toContain("cursor is not valid");
    const badCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/equipment"),
    );
    expect(String(badCall?.[0])).toBe(
      "/v1/equipment?model_review_state=pending&limit=50",
    );
  });
});
