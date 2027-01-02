// @vitest-environment jsdom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Master Admin",
    phone: "+919812345678",
    roles: ["master_data_admin"],
  }),
}));
vi.mock("@/app/(app)/admin/services/actions", () => ({
  createServiceCatalogueAction: vi.fn(),
  updateServiceCatalogueAction: vi.fn(),
}));

import ServicesPage from "../app/(app)/admin/services/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const service = {
  id: "srv-1",
  code: "SRV-CAL-CT",
  name: "CT scanner calibration",
  description: "On-site CT scanner calibration",
  sac_code: "998719",
  standard_charge_paise: 1250000,
  gst_rate_bp: 1800,
  active: true,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiGet.mockResolvedValue([service]);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage(params: Record<string, string> = {}) {
  const element = (await ServicesPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("ServicesAdminPage Flow 17", () => {
  it("shows header, info banner, create form without Status and loads service catalogue", async () => {
    await renderPage();
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/service-catalogue?include_inactive=true",
      "+919812345678",
    );
    expect(container.querySelector("h1")?.textContent).toBe("Services");
    expect(container.textContent).toContain(
      "Billable services engineers can add to a quotation. The server applies the standard charge and GST rate to every line.",
    );
    const meta = container.querySelector(".page-meta")?.textContent ?? "";
    expect(meta).toContain("1");
    expect(meta).toContain("active");
    expect(meta).toContain("total");
    const banner = container.querySelector(".banner-info") as HTMLElement;
    expect(banner.textContent).toContain(
      "Services are the billable catalogue used on quotations (SAC/HSN, standard charge, GST). Service types are visit purposes on tickets — a different page.",
    );
    expect(
      banner.querySelector('a[href="/admin/service-types"]')?.textContent,
    ).toBe("Service types");
    expect(container.querySelector("#create-service")).not.toBeNull();
    expect(
      container.querySelector(
        '#new-service-form select[name="active"]',
      ),
    ).toBeNull();
    expect(container.querySelector("#service-srv-1")).not.toBeNull();
    expect(container.textContent).toContain("CT scanner calibration");
    expect(container.textContent).toContain("SRV-CAL-CT");
    expect(container.textContent).not.toContain("Exact messages you may see");
  });

  it("shows catalogue summary with code · SAC, formatted charge/GST, status and History", async () => {
    mocks.apiGet.mockResolvedValue([
      service,
      {
        ...service,
        id: "srv-2",
        code: "SRV-AMC",
        name: "Annual maintenance contract",
        sac_code: null,
        standard_charge_paise: 24000000,
        gst_rate_bp: 1800,
        active: false,
      },
    ]);
    await renderPage();
    const catalogue = container.querySelector(
      '.service-catalogue-table[aria-label="Services catalogue"]',
    ) as HTMLElement;
    expect(catalogue).not.toBeNull();
    expect(
      Array.from(
        catalogue.querySelectorAll(
          ".service-catalogue-head-main > span",
        ),
      ).map((header) => header.textContent),
    ).toEqual([
      "Code",
      "Service",
      "SAC/HSN",
      "Standard charge",
      "GST %",
      "Status",
    ]);
    const first = container.querySelector("#service-srv-1") as HTMLElement;
    const summary = first.querySelector("summary") as HTMLElement;
    const firstCells = Array.from(summary.querySelectorAll(".service-type-cell"));
    expect(firstCells.map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Code",
      "Service",
      "SAC/HSN",
      "Standard charge",
      "GST %",
      "Status",
    ]);
    expect(firstCells[0].textContent).toBe("SRV-CAL-CT");
    expect(firstCells[1].textContent).toBe("CT scanner calibration");
    expect(firstCells[2].textContent).toBe("998719");
    expect(firstCells[3].textContent).toBe("₹12,500.00");
    expect(firstCells[4].textContent).toBe("18%");
    expect(firstCells[5].textContent).toContain("Active");
    expect(summary.textContent).not.toContain("12500.00 rupees");
    expect(summary.querySelector("a")).toBeNull();
    const firstRow = first.closest(".service-type-row") as HTMLElement;
    expect(
      firstRow.querySelector('a[href="/audit?entity=service_catalogue&entity_id=srv-1"]')
        ?.textContent,
    ).toBe("History");
    expect(
      firstRow.querySelector('button[aria-label="Edit CT scanner calibration"]')
        ?.textContent,
    ).toBe("Edit");
    const inactive = container.querySelector("#service-srv-2") as HTMLElement;
    const inactiveCells = Array.from(
      inactive.querySelectorAll(".service-type-cell"),
    );
    expect(inactiveCells[0].textContent).toBe("SRV-AMC");
    expect(inactiveCells[2].textContent).toBe("—");
    expect(inactiveCells[3].textContent).toBe("₹2,40,000.00");
    expect(inactiveCells[5].textContent).toContain("Inactive");
    expect(container.querySelector(".split-2 #create-service")).not.toBeNull();
  });

  it("keeps filters and empty states on the services accordion list", async () => {
    await renderPage({ status: "active", q: "no-match" });
    expect(container.textContent).toContain("No services match the filters");
    expect(container.querySelector('a[href="/admin/services"]')).not.toBeNull();
  });
});
