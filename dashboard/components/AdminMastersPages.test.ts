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
    expect(container.querySelector("#create-model")).not.toBeNull();
    expect(mocks.createModelProps).toHaveLength(1);
    expect(container.querySelector("#model-m1")).not.toBeNull();
    expect(container.textContent).toContain("Used by 3 equipment records");
    expect(mocks.editModelProps[0].model).toMatchObject({ id: "m1" });
    expect(container.querySelector(".model-admin-table")).not.toBeNull();
    expect(container.querySelector('a[href="/equipment/review"]')).not.toBeNull();
    expect(container.querySelector('a[href="/audit?entity=model&entity_id=m1"]')).not.toBeNull();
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
    expect(container.querySelector("#create-service-type")).not.toBeNull();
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

  it("renders compact summaries with metadata", async () => {
    await renderServiceTypes();
    expect(container.querySelectorAll(".service-type-summary").length).toBe(2);
    expect(container.textContent).toContain("Calibration");
    expect(container.textContent).toContain("Approval required");
    expect(container.textContent).toContain("1 checklist item");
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
