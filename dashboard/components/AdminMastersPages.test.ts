// @vitest-environment jsdom
/**
 * G11 / MDA-037..041, MDA-053..057: admin models URL-driven search/tabs and
 * model usage/create panels; service-types create/edit panels.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  createModelProps: [] as Record<string, unknown>[],
  editModelProps: [] as Record<string, unknown>[],
  serviceCreateCount: 0,
  serviceEditProps: [] as Record<string, unknown>[],
}));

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

vi.mock("@/components/ModelCreateForm", () => ({
  ModelCreateForm: (props: Record<string, unknown>) => {
    mocks.createModelProps.push(props);
    return null;
  },
}));
vi.mock("@/components/ModelEditForm", () => ({
  ModelEditForm: (props: Record<string, unknown>) => {
    mocks.editModelProps.push(props);
    return null;
  },
}));
vi.mock("@/components/ServiceTypeCreateForm", () => ({
  ServiceTypeCreateForm: () => {
    mocks.serviceCreateCount += 1;
    return null;
  },
}));
vi.mock("@/components/ServiceTypeEditForm", () => ({
  ServiceTypeEditForm: (props: Record<string, unknown>) => {
    mocks.serviceEditProps.push(props);
    return null;
  },
}));

import ModelsPage from "../app/(app)/admin/models/page";
import ServiceTypesPage from "../app/(app)/admin/service-types/page";
import { SERVICE_CODE_RULES } from "@/lib/service-types-admin";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const model = {
  id: "m1",
  product_code: "ANITA-CT-64",
  name: "Anita CT 64",
  brand: "Anita",
  family: "CT",
  active: true,
  public_description: "Scanner",
  website_published: true,
  equipment_usage_count: 3,
};

const serviceTypes = [
  {
    id: "st-1",
    code: "calibration",
    label: "Calibration",
    active: true,
    requires_approval: true,
    checklist: ["Zero scale"],
  },
  {
    id: "st-2",
    code: "install",
    label: "Installation",
    active: false,
    requires_approval: false,
    checklist: [],
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.createModelProps.length = 0;
  mocks.editModelProps.length = 0;
  mocks.serviceCreateCount = 0;
  mocks.serviceEditProps.length = 0;
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/models")) return [model];
    if (path.startsWith("/v1/service-types")) return serviceTypes;
    throw new Error(`unexpected apiGet ${path}`);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderModels(params: Record<string, string> = {}) {
  const element = (await ModelsPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

async function renderServiceTypes(params: Record<string, string> = {}) {
  const element = (await ServiceTypesPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("Admin Models page G11", () => {
  it("drives search and tabs from the URL and builds matching API queries", async () => {
    await renderModels({ q: "Anita", tab: "active", edit: "m1" });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/models?limit=200&q=Anita&active=true",
      "+919812345678",
    );
    const search = container.querySelector("#model-search") as HTMLInputElement;
    expect(search.value).toBe("Anita");
    expect(
      (container.querySelector('input[name="tab"]') as HTMLInputElement).value,
    ).toBe("active");
    const tabs = Array.from(
      container.querySelectorAll(".admin-model-tabs a"),
    ) as HTMLAnchorElement[];
    expect(tabs.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["All", "/admin/models?q=Anita"],
      ["Active", "/admin/models?q=Anita&tab=active"],
      ["Inactive", "/admin/models?q=Anita&tab=inactive"],
      ["Published", "/admin/models?q=Anita&tab=published"],
    ]);
    expect(tabs[1].getAttribute("aria-current")).toBe("page");
    const createModelPanel = container.querySelector("#create-model") as HTMLElement;
    expect(createModelPanel).not.toBeNull();
    expect(createModelPanel.querySelector(".panel-title")?.textContent).toBe(
      "New model",
    );
    expect(mocks.createModelProps).toHaveLength(1);
    expect(container.querySelector("#model-m1")).not.toBeNull();
    expect(container.textContent).toContain("Used by 3 equipment records");
    expect(mocks.editModelProps[0].model).toMatchObject({ id: "m1" });
    const table = container.querySelector(".model-admin-table") as HTMLElement;
    expect(table).not.toBeNull();
    expect(
      Array.from(table.querySelectorAll('[role="columnheader"]')).map(
        (header) => header.textContent,
      ),
    ).toEqual(["Model", "Brand", "Family", "Status", "Usage", "Action"]);
    const cells = Array.from(table.querySelectorAll('[role="cell"]'));
    expect(cells.map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Model",
      "Brand",
      "Family",
      "Status",
      "Usage",
      "Action",
    ]);
    expect(cells[0].textContent).toContain("Anita CT 64");
    expect(cells[0].textContent).toContain("ANITA-CT-64");
    expect(cells[1].textContent).toBe("Anita");
    expect(cells[2].textContent).toBe("CT");
    expect(cells[3].textContent).toContain("Active · Website published");
    expect(cells[4].textContent).toContain("Used by 3 equipment records");
    expect(cells[4].querySelector('a[href="/equipment/review"]')).not.toBeNull();
    expect(cells[5].querySelector("a.btn")?.textContent).toBe("Close");
    expect(cells[5].querySelector("a.btn")?.getAttribute("href")).toBe(
      "/admin/models?q=Anita&tab=active",
    );
    expect(
      table.querySelector('a[href="/audit?entity=model&entity_id=m1"]')
        ?.textContent,
    ).toBe("History");
    expect(container.textContent).not.toContain("Outcomes & messages");
  });

  it("shows Edit links, singular/zero usage labels and Review equipment only when used", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/models")) {
        return [
          { ...model, id: "m1", equipment_usage_count: 1, brand: null, family: null, active: false, website_published: false },
          { ...model, id: "m2", name: "Unused Model", product_code: "UNUSED-1", equipment_usage_count: 0 },
        ];
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderModels();
    const rows = Array.from(container.querySelectorAll(".model-admin-row"));
    expect(rows).toHaveLength(2);
    const firstCells = Array.from(rows[0].querySelectorAll('[role="cell"]'));
    expect(firstCells[1].textContent).toBe("—");
    expect(firstCells[2].textContent).toBe("—");
    expect(firstCells[3].textContent).toContain("Inactive · Not published");
    expect(firstCells[4].textContent).toContain("Used by 1 equipment record");
    expect(firstCells[4].textContent).not.toContain("1 equipment records");
    expect(firstCells[4].querySelector('a[href="/equipment/review"]')).not.toBeNull();
    expect(firstCells[5].querySelector("a.btn")?.textContent).toBe("Edit");
    const secondCells = Array.from(rows[1].querySelectorAll('[role="cell"]'));
    expect(secondCells[4].textContent).toContain("Used by 0 equipment records");
    expect(secondCells[4].querySelector('a[href="/equipment/review"]')).toBeNull();
  });

  it("supports published tab queries, deep-link prefill and truncation/empty notices", async () => {
    await renderModels({ tab: "published", name: "CT 64" });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/models?limit=200&include_inactive=true&website_published=true",
      "+919812345678",
    );
    expect(mocks.createModelProps[0].initialName).toBe("CT 64");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/models")) {
        return Array.from({ length: 200 }, (_, index) => ({
          ...model,
          id: `m-${index}`,
          name: `Model ${index}`,
          product_code: `CODE-${index}`,
        }));
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderModels({});
    expect(container.textContent).toContain("Showing the first 200 models");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/models")) return [];
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderModels({ q: "missing" });
    expect(container.textContent).toContain("No models match these filters");
    expect(
      container.querySelector('.empty a[href="/admin/models"]')?.textContent,
    ).toBe("Clear filters");
  });

  it("reports an invalid tab without fetching and resets filters", async () => {
    await renderModels({ tab: "bogus" });
    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(container.textContent).toContain("valid model filter");
    expect(
      container.querySelector('.banner-error a[href="/admin/models"]'),
    ).not.toBeNull();
  });
});

describe("Admin ServiceTypes page G11", () => {
  it("renders create and per-service-type edit panels with active counts", async () => {
    await renderServiceTypes();
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/service-types?include_inactive=true",
      "+919812345678",
    );
    expect(container.textContent).toContain("1");
    expect(mocks.serviceCreateCount).toBe(1);
    expect(container.querySelector("h1")?.textContent).toBe("Service types");
    expect(container.textContent).toContain(
      "The visit purposes a field user can choose, and whether they need approval.",
    );
    const banner = container.querySelector(".banner-info") as HTMLElement;
    expect(banner.textContent).toContain(
      "Service types are visit purposes on tickets (approval + checklist, no price). Billable quotation items live in Services.",
    );
    expect(banner.querySelector('a[href="/admin/services"]')?.textContent).toBe(
      "Services",
    );
    const createPanel = container.querySelector("#create-service-type") as HTMLElement;
    expect(createPanel).not.toBeNull();
    expect(createPanel.querySelector(".panel-aside")?.textContent).toBe(
      "Used as visit purpose on tickets",
    );
    const rulesPanel = Array.from(container.querySelectorAll(".panel")).find(
      (panel) => panel.querySelector(".panel-title")?.textContent === "Code rules",
    ) as HTMLElement;
    expect(rulesPanel).toBeDefined();
    expect(
      Array.from(rulesPanel.querySelectorAll(".service-code-rules li")).map(
        (item) => item.textContent,
      ),
    ).toEqual([...SERVICE_CODE_RULES]);
    expect(rulesPanel.textContent).toContain(
      "PM-CT-SCAN becomes pm_ct_scan",
    );
    expect(rulesPanel.textContent).toContain(
      "2–40 characters: lower-case letters, digits or underscores",
    );
    expect(container.querySelector("#service-type-st-1")).not.toBeNull();
    expect(container.querySelector("#service-type-st-2")).not.toBeNull();
    expect(
      mocks.serviceEditProps.map((props) => (props.serviceType as { id: string }).id),
    ).toEqual(["st-1", "st-2"]);
  });

  it("shows the load error and empty state appropriately", async () => {
    mocks.apiGet.mockRejectedValueOnce(new Error("service types down"));
    await renderServiceTypes();
    expect(container.textContent).toContain("service types down");
    expect(container.textContent).not.toContain("No service types yet");
  });

  it("renders the fixed-column service types table with metadata and wrapping cells", async () => {
    await renderServiceTypes();
    expect(container.querySelectorAll(".service-type-summary").length).toBe(2);
    const table = container.querySelector('.service-type-table[aria-label="Service types"]');
    expect(table).not.toBeNull();
    expect(
      Array.from(
        table?.querySelectorAll(".service-type-table-head > .service-type-table-head-main > span") ?? [],
      ).map((header) => header.textContent),
    ).toEqual(["Code", "Label", "Status", "Approval", "Checklist"]);
    expect(table?.querySelector(".service-type-table-head > span")?.textContent).toBe(
      "Actions",
    );
    const first = container.querySelector("#service-type-st-1") as HTMLElement;
    const cells = Array.from(first.querySelectorAll(".service-type-cell"));
    expect(cells.map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Code",
      "Label",
      "Status",
      "Approval",
      "Checklist",
    ]);
    expect(cells[0].textContent).toBe("calibration");
    expect(cells[1].textContent).toContain("Calibration");
    expect(cells[1].textContent).toContain("0 tickets use this type");
    expect(cells[2].textContent).toContain("Active");
    expect(cells[3].textContent).toContain("Approval required");
    expect(cells[4].textContent).toBe("1 item");
    const row = first.closest(".service-type-row") as HTMLElement;
    const actionButtons = Array.from(
      row.querySelectorAll(".service-type-actions button"),
    ).map((button) => button.textContent?.trim());
    expect(actionButtons).toEqual(["Edit", "Deactivate"]);
    const details = first as HTMLDetailsElement;
    expect(details.open).toBe(false);
    await act(async () => {
      row.querySelector<HTMLButtonElement>('button[aria-label="Edit Calibration"]')?.click();
    });
    expect(details.open).toBe(true);
    expect(
      row.querySelector('.service-type-actions a[href="/audit?entity=service_type&entity_id=st-1"]')
        ?.textContent,
    ).toBe("History");
    expect(row.querySelector('.service-type-actions a[href="/reports"]')?.textContent).toBe(
      "View reports",
    );
    const second = container.querySelector("#service-type-st-2") as HTMLElement;
    const secondCells = Array.from(second.querySelectorAll(".service-type-cell"));
    expect(secondCells[3].textContent).toContain("No approval");
    expect(secondCells[4].textContent).toBe("0 items");
    const secondRow = second.closest(".service-type-row") as HTMLElement;
    expect(
      Array.from(secondRow.querySelectorAll(".service-type-actions button")).map(
        (button) => button.textContent?.trim(),
      ),
    ).toEqual(["Edit", "Activate"]);
    expect(
      secondRow.querySelector('button[aria-label="Deactivate Installation"]'),
    ).toBeNull();
    expect(container.textContent).toContain(
      "Fixed column grid — long labels wrap inside the label cell",
    );
  });

  it("filters compact summaries by search, status and approval policy", async () => {
    await renderServiceTypes({ q: "calibration", status: "active", approval: "required" });
    expect(container.querySelectorAll(".service-type-summary").length).toBe(1);
    expect(container.textContent).toContain("Calibration");
    expect(container.textContent).not.toContain("Installation");

    await renderServiceTypes({ status: "inactive", approval: "not-required" });
    expect(container.querySelectorAll(".service-type-summary").length).toBe(1);
    expect(container.textContent).toContain("Installation");
  });

  it("renders history and reports links for each service type", async () => {
    await renderServiceTypes();
    expect(container.querySelector('a[href="/audit?entity=service_type&entity_id=st-1"]')).not.toBeNull();
    expect(container.querySelector('a[href="/reports"]')).not.toBeNull();
  });

  it("provides next actions for filtered and empty service-type lists", async () => {
    await renderServiceTypes({ q: "missing", status: "inactive" });
    expect(container.textContent).toContain("No service types match the filters");
    expect(container.querySelector('a[href="/admin/service-types"]')).not.toBeNull();

    await renderServiceTypes();
  });
});
