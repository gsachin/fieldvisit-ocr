// @vitest-environment jsdom
/**
 * G1 / AND-05: administration configuration page hosts the editable company
 * tax profile alongside the read-only environment-backed settings.
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  session: {
    userId: "user-1",
    name: "System Admin",
    phone: "+919812345678",
    roles: ["system_admin"],
  },
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {},
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: async () => mocks.session,
}));

vi.mock("@/app/(app)/admin/config/actions", () => ({
  saveTaxProfileAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/projection-actions", () => ({
  projectionAction: vi.fn(),
}));

import ConfigPage from "../app/(app)/admin/config/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const MH_GSTIN = ["27", "ABCPE", "1234F", "1ZB"].join("");

const config = {
  mandatory_centre_fields: ["centre_name", "district"],
  notification_template_keys: ["ticket.approved"],
  runtime_editable: false,
  source: "environment",
};

const availability = {
  items: [],
  next_cursor: null,
  projection_status: "in_sync" as const,
  projection_checked_at: "2026-12-27T08:00:00Z",
};

const profile = {
  id: "00000000-0000-0000-0000-000000000001",
  legal_name: "Anita Medical Systems Pvt Ltd",
  gstin: MH_GSTIN,
  state_code: "27",
  address: "Pune, Maharashtra",
  updated_by: "user-1",
  updated_at: "2026-12-27T08:00:00Z",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path === "/v1/admin/config") return config;
    if (path === "/v1/admin/tax-profile") return profile;
    if (path.startsWith("/v1/inventory/availability")) return availability;
    throw new Error(`unexpected apiGet ${path}`);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderPage() {
  const element = (await ConfigPage()) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("Admin config page G1 / AND-05", () => {
  it("renders the editable company tax profile prefilled from the API", async () => {
    await renderPage();
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/admin/tax-profile",
      "+919812345678",
    );
    expect(container.textContent).toContain("Company tax profile");
    expect(
      container.querySelector<HTMLInputElement>("#tax-profile-legal-name")?.value,
    ).toBe("Anita Medical Systems Pvt Ltd");
    expect(container.querySelector<HTMLInputElement>("#tax-profile-gstin")?.value).toBe(
      MH_GSTIN,
    );
    expect(
      container.querySelector<HTMLSelectElement>("#tax-profile-state")?.value,
    ).toBe("27");
    expect(container.querySelector<HTMLTextAreaElement>("#tax-profile-address")?.value).toBe(
      "Pune, Maharashtra",
    );
    expect(container.textContent).toContain("Mandatory centre fields");
    expect(container.textContent).toContain("Notification templates");
  });

  it("handles an empty tax profile and shows its load error independently", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/admin/config") return config;
      if (path === "/v1/admin/tax-profile") {
        return {
          id: null,
          legal_name: null,
          gstin: null,
          state_code: null,
          address: null,
          updated_by: null,
          updated_at: null,
        };
      }
      if (path.startsWith("/v1/inventory/availability")) return availability;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.querySelector<HTMLSelectElement>("#tax-profile-state")?.value).toBe(
      "",
    );
    expect(container.querySelector<HTMLInputElement>("#tax-profile-gstin")?.value).toBe(
      "",
    );

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/admin/config") return config;
      if (path === "/v1/admin/tax-profile") throw new Error("tax profile down");
      if (path.startsWith("/v1/inventory/availability")) return availability;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("tax profile down");
    expect(container.textContent).toContain("Mandatory centre fields");
  });

  it("shows Read-only pill, T14 notice, Application and Feature/safety panels without secrets or edit controls", async () => {
    await renderPage();
    expect(container.querySelector(".page-meta .pill")?.textContent).toContain(
      "Read-only",
    );
    expect(container.textContent).toContain("Read-only by design (T14 Option B).");
    expect(container.textContent).toContain(
      "Secrets and credentials are never displayed.",
    );
    expect(container.textContent).toContain("The company tax profile below is the only runtime-editable configuration");
    const application = container.querySelector("#config-application") as HTMLElement;
    expect(application).not.toBeNull();
    const appText = application.textContent ?? "";
    expect(appText).toContain("Environment label");
    expect(appText).toContain("Environment-authoritative");
    expect(appText).toContain("API base URL");
    expect(appText).toContain("Identity provider (OIDC)");
    expect(appText).toContain("Session cookie name");
    expect(appText).toContain("anita_session");
    expect(appText).toContain("Upload size limit");
    expect(appText).toContain("Supported languages");
    expect(appText).toContain("Runtime editable");
    expect(application.querySelectorAll("input, select, textarea, button")).toHaveLength(0);

    const feature = container.querySelector("#config-feature-safety") as HTMLElement;
    expect(feature).not.toBeNull();
    const featureText = feature.textContent ?? "";
    expect(featureText).toContain("Negative stock override");
    expect(featureText).toContain("Second-person approval");
    expect(featureText).toContain("Audit retention");
    expect(featureText).toContain("Notification delivery");
    expect(featureText).toContain("Commercial finance export");
    expect(featureText).toContain("Maintenance mode");
    expect(featureText).toContain("Not exposed by this deployment");
    expect(feature.querySelectorAll("input, select, textarea, button")).toHaveLength(0);
    expect(container.textContent).toContain(
      "This page shows values only. To change configuration, contact the platform/deployment owner",
    );
    // No secret values or tokens in the full rendered page.
    expect(container.textContent).not.toMatch(/SERVICE_API_KEY|JWT_SECRET|POSTGRES_PASSWORD|Bearer\s/);
  });

  it("shows inline GSTIN/state mismatch before submitting", async () => {
    await renderPage();
    const state = container.querySelector<HTMLSelectElement>("#tax-profile-state");
    const gstin = container.querySelector<HTMLInputElement>("#tax-profile-gstin");
    if (!state || !gstin) throw new Error("missing tax profile inputs");
    const selectSetter = Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      selectSetter?.call(state, "29");
      state.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const form = container.querySelector<HTMLFormElement>("#company-tax-profile-form");
    if (!form) throw new Error("missing tax profile form");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector("#tax-profile-gstin-error")?.textContent).toBe(
      "GSTIN state code must match the selected GST state.",
    );
  });
});
