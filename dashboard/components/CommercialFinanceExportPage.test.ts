// @vitest-environment jsdom
/**
 * G12 / RM-034, RM-047: finance export has audience/scope copy, preview
 * summary audited as a preview, explicit all-dates confirmation, window
 * gating, one money formatter and admin-only outbox monitoring.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  session: {
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["reporting_manager"],
  },
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  COMMERCIAL_ROLES: ["reporting_manager", "system_admin", "accounts"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import FinanceExportPage from "../app/(app)/commercial/finance-export/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const summary = {
  from_date: null,
  to_date: null,
  generated_at: "2026-12-24T10:00:00Z",
  quotations: [
    {
      quotation_id: "q1",
      number: "QTN-1",
      ticket_id: "t1",
      ticket_code: "TKT-1",
      centre_id: "c1",
      centre_name: "Shree Diagnostics",
      customer_gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
      centre_gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
      place_of_supply_state_code: "27",
      status: "accepted",
      currency: "INR",
      version: 1,
      subtotal_paise: 10000,
      discount_paise: 0,
      taxable_paise: 10000,
      cgst_paise: 900,
      sgst_paise: 900,
      igst_paise: 0,
      tax_paise: 1800,
      total_paise: 11800,
      issued_at: null,
      created_at: "2026-12-01T10:00:00Z",
    },
  ],
  purchase_orders: [
    {
      po_id: "po1",
      po_number: "PO-1",
      quotation_id: "q1",
      quotation_number: "QTN-1",
      ticket_id: "t1",
      centre_id: "c1",
      centre_name: "Shree Diagnostics",
      gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
      status: "approved",
      value_paise: 11800,
      quotation_total_paise: 11800,
      mismatch_paise: 0,
      po_date: null,
      approved_at: null,
    },
  ],
  parts_releases: [],
  counts: { quotations: 1, purchase_orders: 1, parts_releases: 0 },
};

const outbox = {
  generated_at: "2026-12-24T10:00:00Z",
  events_enabled: false,
  pending_total: 3,
  published_total: 0,
  failed_total: 0,
  oldest_pending_at: "2026-12-23T10:00:00Z",
  oldest_pending_age_seconds: 86400,
  types: [
    {
      event_type: "quotation.issued",
      pending: 3,
      published: 0,
      failed: 0,
      oldest_pending_at: "2026-12-23T10:00:00Z",
    },
  ],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.session.roles = ["reporting_manager"];
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/commercial/finance-export?")) return summary;
    if (path.startsWith("/v1/commercial/outbox-report")) return outbox;
    if (path.startsWith("/v1/commercial/approval-inbox")) {
      return { items: [], next_cursor: null, actionable_count: 4, recently_decided: [] };
    }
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
  const element = (await FinanceExportPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("FinanceExportPage G12", () => {
  it("previews with preview=true, gates all-dates downloads and hides ops outbox from non-admins", async () => {
    await renderPage();
    expect(container.textContent).toContain("Approval inbox (4)");
    expect(container.textContent).toContain("Audience:");
    expect(container.textContent).toContain("company-wide across every centre");
    expect(container.textContent).toContain("All-dates export needs confirmation");
    expect(container.textContent).toContain("Confirm all-dates scope");
    expect(
      container.querySelector('a[href="/commercial/finance-export?confirm_all=1"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain("Total ₹118.00 · GST ₹18.00");
    expect(container.textContent).not.toContain("incl. tax");
    expect(
      container.querySelector('a[href^="/api/commercial/finance-export"]'),
    ).toBeNull();
    expect(container.textContent).toContain(
      "Commercial outbox monitoring is available to system administrators.",
    );
    const previewCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/commercial/finance-export?"),
    );
    expect(String(previewCall?.[0])).toBe(
      "/v1/commercial/finance-export?format=json&preview=true",
    );
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/commercial/outbox-report"),
      ),
    ).toBe(false);
  });

  it("enables downloads after explicit all-dates confirmation", async () => {
    await renderPage({ confirm_all: "1" });
    expect(container.textContent).toContain("All-dates scope confirmed");
    expect(
      container
        .querySelector('a[href="/api/commercial/finance-export?format=csv"]')
        ?.textContent,
    ).toBe("Download CSV");
    expect(
      container.querySelector('a[href="/api/commercial/finance-export?format=json"]'),
    ).not.toBeNull();
  });

  it("shows the outbox monitor to system_admin and previews selected windows", async () => {
    mocks.session.roles = ["system_admin"];
    await renderPage({ from: "2026-12-01", to: "2026-12-31" });
    expect(container.textContent).toContain("Commercial outbox monitor");
    expect(container.textContent).toContain("quotation.issued");
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/commercial/outbox-report"),
      ),
    ).toBe(true);
    const previewCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/commercial/finance-export?"),
    );
    expect(String(previewCall?.[0])).toBe(
      "/v1/commercial/finance-export?from=2026-12-01&to=2026-12-31&format=json&preview=true",
    );
    expect(
      container.querySelector(
        'a[href="/api/commercial/finance-export?from=2026-12-01&to=2026-12-31&format=csv"]',
      ),
    ).not.toBeNull();
  });

  it("blocks invalid windows without fetching a preview", async () => {
    await renderPage({ from: "2026-12-31", to: "2026-12-01" });
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/commercial/finance-export?"),
      ),
    ).toBe(false);
    expect(container.textContent).toContain("From must be on or before To.");
    const csv = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Download CSV",
    ) as HTMLButtonElement;
    expect(csv.disabled).toBe(true);
  });
});
