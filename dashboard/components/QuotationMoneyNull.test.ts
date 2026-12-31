// @vitest-environment jsdom
/**
 * CQW Phase 5 (T5.6): null-safe (masked) money rendering on the quotation
 * detail page, commercial register and approval inbox review.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  redirect: vi.fn(),
  session: {
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["reporting_manager"],
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => mocks.redirect(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
    fields: { field: string; message: string }[] = [];
    requestId: string | null = null;
    allowedActions: string[] = [];
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  ACCOUNTS_ROLES: ["accounts"],
  COMMERCIAL_ROLES: ["reporting_manager", "system_admin", "accounts"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  PARTS_RELEASE_ROLES: ["inventory_user", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import CommercialRegisterPage from "../app/(app)/commercial/page";
import CommercialApprovalInboxPage from "../app/(app)/commercial/approvals/page";
import CommercialQuotationDetailPage from "../app/(app)/commercial/quotations/[id]/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const maskedLine = {
  id: "line-1",
  line_no: 1,
  kind: "part",
  material_id: "mat-1",
  description: "CT filter",
  hsn_sac: "8481",
  quantity: 2,
  unit: "pcs",
  rate_paise: null,
  discount_paise: null,
  gst_rate_bp: null,
  line_total_paise: null,
  tax_paise: null,
};

const maskedQuotation = {
  id: "quote-1",
  number: null,
  ticket_id: "ticket-1",
  centre_id: "centre-1",
  crm_id: "CRM-9",
  engineer_id: "eng-1",
  status: "pending_approval",
  currency: "INR",
  subtotal_paise: null,
  discount_paise: null,
  taxable_paise: null,
  cgst_paise: null,
  sgst_paise: null,
  igst_paise: null,
  tax_paise: null,
  total_paise: null,
  contingency_paise: null,
  customer_gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
  place_of_supply_state_code: "27",
  terms: "Payment within 30 days",
  description: "Masked quotation context note",
  attachments: [],
  valid_until: "2026-12-30",
  version: 1,
  issued_at: null,
  pdf_status: "not_generated",
  pdf_template_version: null,
  pdf_generated_at: null,
  created_by_name: "Asha Rao",
  engineer_name: "Ravi Kumar",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:05:00Z",
  lines: [maskedLine],
};

const maskedRegisterItem = {
  id: "quote-1",
  number: null,
  ticket_id: "ticket-1",
  ticket_code: "TKT-100",
  centre_id: "centre-1",
  centre_name: "Shree Diagnostics",
  crm_id: "CRM-9",
  engineer_id: "eng-1",
  status: "pending_approval",
  total_paise: null,
  tax_paise: null,
  contingency_paise: null,
  pdf_status: "not_generated",
  version: 1,
  issued_at: null,
  valid_until: null,
  created_at: "2026-12-01T10:00:00Z",
  purchase_order_id: null,
  po_number: null,
  po_status: null,
  po_value_paise: null,
  mismatch_paise: null,
};

const maskedSummary = {
  quotation_count: 1,
  accepted_count: 0,
  accepted_value_paise: null,
  po_approved_count: 0,
  po_approved_value_paise: null,
  accepted_with_po_count: 0,
  converted_bp: null,
  mismatch_count: 0,
  mismatch_total_paise: null,
  expiring_7d_count: 0,
  as_of_date: "2026-12-24",
};

const chain = {
  entity_type: "quotation",
  entity_id: "quote-1",
  entity_status: "pending_approval",
  batch: 1,
  items: [],
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiPost.mockReset();
  mocks.redirect.mockReset();
  mocks.session.roles = ["reporting_manager"];
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(element: ReactElement) {
  await act(async () => {
    root.render(element);
  });
}

function assertNoMaskedMoneyArtifacts() {
  const text = container.textContent ?? "";
  expect(text).not.toContain("₹0");
  expect(text).not.toContain("NaN");
  expect(text).not.toContain("₹NaN");
}

describe("CQW null-safe money rendering (T5.6)", () => {
  it("renders detail money cells as — with a masked banner and no ₹0", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") return maskedQuotation;
      if (path === "/v1/quotations/quote-1/approvals") return chain;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [maskedRegisterItem], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await CommercialQuotationDetailPage({
      params: Promise.resolve({ id: "quote-1" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);
    assertNoMaskedMoneyArtifacts();
    expect(container.textContent).toContain(
      "Pricing is hidden until this quotation is issued.",
    );
    expect(container.querySelectorAll(".commercial-totals dd").length).toBe(10);
    for (const dd of Array.from(
      container.querySelectorAll(".commercial-totals dd"),
    )) {
      expect(dd.textContent?.trim()).toBe("—");
    }
    expect(container.textContent).not.toContain("0%");
    expect(container.textContent).toContain("Masked quotation context note");
  });

  it("renders approval inbox review money as — with a masked banner and no ₹0", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/commercial/approval-inbox?limit=50") {
        return {
          items: [
            {
              id: "decision-1",
              entity_type: "quotation",
              entity_id: "quote-1",
              entity_status: "pending_approval",
              batch: 1,
              sequence_no: 1,
              approver_role: "reporting_manager",
              delegated_by: null,
              ticket_id: "ticket-1",
              ticket_code: "TKT-100",
              centre_name: "Shree Diagnostics",
              quotation_id: "quote-1",
              quotation_number: null,
              quotation_total_paise: null,
              po_id: null,
              po_number: null,
              po_value_paise: null,
              po_mismatch_paise: null,
              exception_reason: null,
              created_at: "2026-12-01T12:00:00Z",
            },
          ],
          next_cursor: null,
          actionable_count: 1,
          recently_decided: [],
        };
      }
      if (path === "/v1/quotations/quote-1") return maskedQuotation;
      if (path === "/v1/quotations/quote-1/approvals") return chain;
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await CommercialApprovalInboxPage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);
    assertNoMaskedMoneyArtifacts();
    expect(container.textContent).not.toContain("₹");
    expect(container.textContent).toContain(
      "Pricing is hidden until this quotation is issued.",
    );
    for (const dd of Array.from(
      container.querySelectorAll(".commercial-totals dd"),
    )) {
      expect(dd.textContent?.trim()).toBe("—");
    }
  });

  it("renders register row and KPI money as — without crashing", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path.startsWith("/v1/commercial/register/summary")) {
        return maskedSummary;
      }
      if (path.startsWith("/v1/commercial/register?")) {
        return { items: [maskedRegisterItem], next_cursor: null };
      }
      if (path.startsWith("/v1/centres")) {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await CommercialRegisterPage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);
    assertNoMaskedMoneyArtifacts();
    const valueCell = container.querySelector(".commercial-value-cell");
    expect(valueCell?.textContent).toContain("Total —");
    expect(valueCell?.textContent).toContain("GST —");
    expect(valueCell?.textContent).not.toContain("₹");
    const kpis = container.querySelector(".commercial-kpi-row") as HTMLElement;
    expect(kpis.textContent).toContain("—");
    expect(kpis.textContent).not.toContain("₹");
  });
});
