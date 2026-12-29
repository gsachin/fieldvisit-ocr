// @vitest-environment jsdom
/**
 * G12 / RM-027, RM-033, RM-045: approval inbox renders document review sheets
 * (lines, GST, terms, requester, PDF state), PO mismatch direction and
 * exception reason, chain stepper, outcome banner and recently decided list.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  session: {
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["reporting_manager"],
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 422;
    code = "UNKNOWN";
    fields: { field: string; message: string }[] = [];
    requestId: string | null = null;
    allowedActions: string[] = [];
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  COMMERCIAL_ROLES: ["reporting_manager", "system_admin", "accounts"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import CommercialApprovalInboxPage from "../app/(app)/commercial/approvals/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const QUOTE_ID = "quote-1";
const PO_ID = "po-1";

const quotation = {
  id: QUOTE_ID,
  number: "QTN-2026-0001",
  ticket_id: "ticket-1",
  centre_id: "centre-1",
  crm_id: "CRM-9",
  engineer_id: "eng-1",
  status: "pending_approval",
  currency: "INR",
  subtotal_paise: 100000,
  discount_paise: 5000,
  taxable_paise: 95000,
  cgst_paise: 8550,
  sgst_paise: 8550,
  igst_paise: 0,
  tax_paise: 17100,
  total_paise: 112100,
  customer_gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
  place_of_supply_state_code: "27",
  terms: "Payment within 30 days",
  description: "Site visit: two filters replaced.",
  attachments: [
    {
      id: "att-q-1",
      filename: "site-photo.png",
      mime: "image/png",
      size_bytes: 1024,
      created_at: "2026-12-01T10:00:00Z",
    },
  ],
  valid_until: "2026-12-30",
  version: 2,
  issued_at: null,
  pdf_status: "not_generated",
  pdf_template_version: null,
  pdf_generated_at: null,
  created_by: "user-9",
  created_by_name: "Asha Rao",
  engineer_name: "Ravi Kumar",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:05:00Z",
  lines: [
    {
      id: "line-1",
      line_no: 1,
      kind: "part",
      material_id: "mat-1",
      description: "CT filter",
      hsn_sac: "8481",
      quantity: 2,
      unit: "pcs",
      rate_paise: 50000,
      discount_paise: 5000,
      gst_rate_bp: 1800,
      line_total_paise: 95000,
      tax_paise: 17100,
    },
  ],
};

const quotationChain = {
  entity_type: "quotation",
  entity_id: QUOTE_ID,
  entity_status: "pending_approval",
  batch: 1,
  items: [
    {
      id: "decision-1",
      entity_type: "quotation",
      entity_id: QUOTE_ID,
      rule_id: null,
      batch: 1,
      sequence_no: 1,
      approver_role: "reporting_manager",
      status: "pending",
      decided_by: null,
      on_behalf_of: null,
      reason: null,
      decided_at: null,
      created_at: "2026-12-01T12:00:00Z",
    },
    {
      id: "decision-2",
      entity_type: "quotation",
      entity_id: QUOTE_ID,
      rule_id: null,
      batch: 1,
      sequence_no: 2,
      approver_role: "master_data_admin",
      status: "pending",
      decided_by: null,
      on_behalf_of: null,
      reason: null,
      decided_at: null,
      created_at: "2026-12-01T12:00:01Z",
    },
  ],
};

const purchaseOrder = {
  id: PO_ID,
  quotation_id: QUOTE_ID,
  po_number: "PO-100",
  po_date: "2026-12-02",
  value_paise: 114600,
  quotation_total_paise: 112100,
  mismatch_paise: 2500,
  billing_address: "",
  delivery_address: "",
  pan_masked: "AB***4F",
  gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
  contact: "Dr Rao",
  terms: "Net 30",
  document_attachment_id: null,
  status: "pending_approval",
  approved_by: null,
  approved_at: null,
  exception_reason: "Customer revised scope on call.",
  created_by_name: "Asha Rao",
  created_at: "2026-12-02T10:30:00Z",
  updated_at: "2026-12-02T11:00:00Z",
  lines: [
    {
      id: "pol-1",
      line_no: 1,
      description: "PO CT filter",
      hsn_sac: "8481",
      quantity: 2,
      rate_paise: 50000,
      discount_paise: 0,
      gst_rate_bp: 1800,
      taxable_paise: 100000,
      tax_paise: 18000,
      total_paise: 118000,
    },
  ],
};

const inbox = {
  items: [
    {
      id: "decision-1",
      entity_type: "quotation",
      entity_id: QUOTE_ID,
      entity_status: "pending_approval",
      batch: 1,
      sequence_no: 1,
      approver_role: "reporting_manager",
      delegated_by: null,
      ticket_id: "ticket-1",
      ticket_code: "TKT-100",
      centre_name: "Shree Diagnostics",
      quotation_id: QUOTE_ID,
      quotation_number: "QTN-2026-0001",
      quotation_total_paise: 112100,
      po_id: null,
      po_number: null,
      po_value_paise: null,
      po_mismatch_paise: null,
      exception_reason: null,
      created_at: "2026-12-01T12:00:00Z",
    },
    {
      id: "decision-po-1",
      entity_type: "purchase_order",
      entity_id: PO_ID,
      entity_status: "pending_approval",
      batch: 1,
      sequence_no: 1,
      approver_role: "reporting_manager",
      delegated_by: null,
      ticket_id: "ticket-1",
      ticket_code: "TKT-100",
      centre_name: "Shree Diagnostics",
      quotation_id: QUOTE_ID,
      quotation_number: "QTN-2026-0001",
      quotation_total_paise: 112100,
      po_id: PO_ID,
      po_number: "PO-100",
      po_value_paise: 114600,
      po_mismatch_paise: 2500,
      exception_reason: "Customer revised scope on call.",
      created_at: "2026-12-02T10:30:00Z",
    },
  ],
  next_cursor: null,
  actionable_count: 2,
  recently_decided: [
    {
      id: "decision-old",
      entity_type: "quotation",
      entity_id: "quote-old",
      quotation_id: "quote-old",
      po_id: null,
      quotation_number: "QTN-2026-0000",
      po_number: null,
      centre_name: "Shree Diagnostics",
      ticket_code: "TKT-099",
      status: "approved",
      reason: "Discount checked",
      decided_at: "2026-12-01T09:00:00Z",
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
    if (path === "/v1/commercial/approval-inbox?limit=50") return inbox;
    if (path === `/v1/quotations/${QUOTE_ID}`) return quotation;
    if (path === `/v1/quotations/${QUOTE_ID}/approvals`) return quotationChain;
    if (path === `/v1/purchase-orders/${PO_ID}`) return purchaseOrder;
    if (path === `/v1/purchase-orders/${PO_ID}/approvals`) {
      return {
        ...quotationChain,
        entity_type: "purchase_order",
        entity_id: PO_ID,
      };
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
  const element = (await CommercialApprovalInboxPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("CommercialApprovalInboxPage G12", () => {
  it("renders review sheets, PO mismatch/exception context, chain stepper, outcome banner and recently decided", async () => {
    await renderPage({
      decided: "approved",
      doc: "Quotation QTN-2026-0001",
    });
    expect(container.textContent).toContain("Approval inbox (2)");
    expect(container.textContent).toContain("2actionable now");
    expect(container.textContent).toContain(
      "Step approved for Quotation QTN-2026-0001.",
    );
    expect(container.textContent).toContain("Review quotation before deciding");
    expect(container.textContent).toContain("CT filter");
    expect(container.textContent).toContain("Asha Rao");
    expect(container.textContent).toContain("Ravi Kumar");
    expect(container.textContent).toContain("Payment within 30 days");
    expect(container.textContent).toContain("Site visit: two filters replaced.");
    expect(
      container.querySelector('a[href="/api/attachments/att-q-1"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain("CGST");
    expect(container.textContent).toContain("SGST");
    expect(container.textContent).toContain("IGST");
    expect(container.textContent).toContain("PDF not generated");
    expect(container.textContent).toContain("Approval chain");
    expect(container.querySelectorAll(".approval-chain-step").length).toBe(4);

    expect(container.textContent).toContain("Review purchase order before deciding");
    expect(container.textContent).toContain("PO CT filter");
    expect(container.textContent).toContain("PO higher by ₹25.00");
    expect(container.textContent).toContain("Customer revised scope on call.");
    expect(container.textContent).toContain("No PO document attached.");
    expect(container.textContent).toContain("Approve step");
    expect(container.textContent).toContain("Reject step");

    const openQuoteLink = container.querySelector(
      'a[href="/commercial/quotations/quote-1"]',
    );
    expect(openQuoteLink).not.toBeNull();
    expect(container.textContent).toContain("Recently decided");
    expect(container.textContent).toContain("QTN-2026-0000");
    expect(container.textContent).toContain("Discount checked");
  });

  it("shows inline document review errors without hiding the decision form", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/commercial/approval-inbox?limit=50") return inbox;
      if (path === `/v1/quotations/${QUOTE_ID}`) throw new Error("review down");
      if (path === `/v1/quotations/${QUOTE_ID}/approvals`) return quotationChain;
      if (path === `/v1/purchase-orders/${PO_ID}`) return purchaseOrder;
      if (path === `/v1/purchase-orders/${PO_ID}/approvals`) {
        return { ...quotationChain, entity_type: "purchase_order", entity_id: PO_ID };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("review down");
    expect(container.textContent).toContain(
      "The decision form remains available",
    );
    expect(container.textContent).toContain("Approve step");
  });

  it("shows empty inbox state and hides register link for master_data_admin", async () => {
    mocks.session.roles = ["master_data_admin"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/commercial/approval-inbox?limit=50") {
        return {
          items: [],
          next_cursor: null,
          actionable_count: 0,
          recently_decided: [],
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Nothing waiting on you");
    const nav = container.querySelector(".commercial-subnav");
    expect(nav?.textContent).not.toContain("Commercial register");
    expect(nav?.textContent).toContain("Approval inbox");
    expect(nav?.textContent).toContain("Finance export");
  });
});
