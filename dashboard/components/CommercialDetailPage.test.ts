// @vitest-environment jsdom
/**
 * G12 / MDA-119: quotation detail destination shows lines, GST split, totals,
 * PDF download, delivery history, linked PO, approval chains and releases,
 * with the ticket link only for roles that can open tickets.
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
  ACCOUNTS_ROLES: ["accounts"],
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  COMMERCIAL_ROLES: ["reporting_manager", "system_admin", "accounts"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  PARTS_RELEASE_ROLES: ["inventory_user", "system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import CommercialQuotationDetailPage from "../app/(app)/commercial/quotations/[id]/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const quotation = {
  id: "quote-1",
  number: "Q-2026-001",
  ticket_id: "ticket-1",
  centre_id: "centre-1",
  crm_id: "CRM-9",
  engineer_id: "eng-1",
  status: "accepted",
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
  description: "Internal note: lift access needed for installation.",
  attachments: [
    {
      id: "att-q-1",
      filename: "site-photo.png",
      mime: "image/png",
      size_bytes: 2048,
      created_at: "2026-12-01T10:00:00Z",
    },
    {
      id: "att-q-2",
      filename: "wiring.pdf",
      mime: "application/pdf",
      size_bytes: 4096,
      created_at: "2026-12-01T10:01:00Z",
    },
  ],
  valid_until: "2026-12-30",
  version: 2,
  issued_at: "2026-12-02T10:00:00Z",
  pdf_status: "ready",
  pdf_template_version: "v1",
  pdf_generated_at: "2026-12-02T10:05:00Z",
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

const quotationApprovals = {
  entity_type: "quotation",
  entity_id: "quote-1",
  entity_status: "accepted",
  batch: 2,
  items: [
    {
      id: "step-1",
      entity_type: "quotation",
      entity_id: "quote-1",
      rule_id: null,
      batch: 2,
      sequence_no: 1,
      approver_role: "reporting_manager",
      status: "approved",
      decided_by: "user-1",
      on_behalf_of: null,
      reason: "Margin checked",
      decided_at: "2026-12-02T09:00:00Z",
      created_at: "2026-12-01T12:00:00Z",
    },
  ],
};

const deliveries = {
  items: [
    {
      id: "del-1",
      quotation_id: "quote-1",
      channel: "email",
      recipient_masked: "a***@example.com",
      sender_user_id: "user-1",
      provider: "smtp",
      provider_message_id: "msg-1",
      status: "sent",
      attempts: 1,
      expires_at: "2026-12-09T10:00:00Z",
      created_at: "2026-12-02T10:10:00Z",
    },
  ],
};

const releases = {
  items: [
    {
      id: "rel-1",
      quotation_id: "quote-1",
      purchase_order_id: "po-1",
      quotation_line_id: "line-1",
      ticket_id: "ticket-1",
      material_id: "mat-1",
      quantity: 1,
      status: "approved",
      exception_type: "warranty",
      exception_reason: "Covered under warranty",
      blocked_reason: null,
      reversal_of_id: null,
      reversal_reason: null,
      released_by: "user-1",
      released_at: "2026-12-03T10:00:00Z",
    },
  ],
};

const registerList = {
  items: [
    {
      id: "quote-1",
      number: "Q-2026-001",
      ticket_id: "ticket-1",
      ticket_code: "TKT-100",
      centre_id: "centre-1",
      centre_name: "Shree Diagnostics",
      crm_id: "CRM-9",
      engineer_id: "eng-1",
      status: "accepted",
      total_paise: 112100,
      tax_paise: 17100,
      pdf_status: "ready",
      version: 2,
      issued_at: "2026-12-02T10:00:00Z",
      valid_until: "2026-12-30",
      created_at: "2026-12-01T10:00:00Z",
      purchase_order_id: "po-1",
      po_number: "PO-100",
      po_status: "approved",
      po_value_paise: 112100,
      mismatch_paise: 0,
    },
  ],
  next_cursor: null,
};

const purchaseOrder = {
  id: "po-1",
  quotation_id: "quote-1",
  po_number: "PO-100",
  po_date: "2026-12-02",
  value_paise: 112100,
  quotation_total_paise: 112100,
  mismatch_paise: 0,
  billing_address: "12 MG Road",
  delivery_address: "12 MG Road",
  pan_masked: "AB***4F",
  gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
  contact: "Dr Rao",
  terms: "Net 30",
  document_attachment_id: "att-po-1",
  status: "approved",
  approved_by: "user-2",
  approved_at: "2026-12-02T11:00:00Z",
  exception_reason: null,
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
      discount_paise: 5000,
      gst_rate_bp: 1800,
      taxable_paise: 95000,
      tax_paise: 17100,
      total_paise: 112100,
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
    if (path.startsWith("/v1/commercial/approval-inbox")) {
      return { items: [], next_cursor: null, actionable_count: 2, recently_decided: [] };
    }
    if (path === "/v1/quotations/quote-1") return quotation;
    if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
    if (path === "/v1/quotations/quote-1/deliveries") return deliveries;
    if (path === "/v1/quotations/quote-1/releases") return releases;
    if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
      return registerList;
    }
    if (path === "/v1/purchase-orders/po-1") return purchaseOrder;
    if (path === "/v1/purchase-orders/po-1/approvals") {
      return {
        ...quotationApprovals,
        entity_type: "purchase_order",
        entity_id: "po-1",
        entity_status: "approved",
        items: [],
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

async function renderPage(
  id = "quote-1",
  search: Record<string, string> = {},
) {
  const element = (await CommercialQuotationDetailPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(search),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("CommercialQuotationDetailPage G12", () => {
  it("shows lines, GST split, totals, PDF, PO, approvals, deliveries and releases", async () => {
    mocks.session.roles = ["system_admin"];
    await renderPage();
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/quotations/quote-1",
      "+919812345678",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/quotations/quote-1/approvals",
      "+919812345678",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/quotations/quote-1/deliveries",
      "+919812345678",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/quotations/quote-1/releases",
      "+919812345678",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/purchase-orders/po-1",
      "+919812345678",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/purchase-orders/po-1/approvals",
      "+919812345678",
    );

    expect(container.textContent).toContain("Quotation Q-2026-001");
    expect(container.textContent).toContain("Shree Diagnostics");
    expect(container.textContent).toContain("v2");
    expect(container.textContent).toContain("CT filter");
    expect(container.textContent).toContain("18%");
    expect(container.textContent).toContain("CGST");
    expect(container.textContent).toContain("₹85.50");
    expect(container.textContent).toContain("SGST");
    expect(container.textContent).toContain("IGST");
    expect(container.textContent).toContain("₹0.00");
    expect(container.textContent).toContain("Total (INR)");
    expect(container.textContent).toContain("₹1,121.00");

    expect(container.textContent).toContain("Quotation context");
    expect(container.textContent).toContain(
      "Internal note: lift access needed for installation.",
    );
    expect(
      container.querySelector('a[href="/api/attachments/att-q-1"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('a[href="/api/attachments/att-q-2"]')?.textContent,
    ).toContain("wiring.pdf");
    const pageText = container.textContent ?? "";
    expect(pageText.indexOf("Quotation context")).toBeGreaterThan(
      pageText.indexOf("Quotation summary"),
    );
    expect(pageText.indexOf("Quotation context")).toBeLessThan(
      pageText.indexOf("Quotation actions"),
    );

    const pdfLink = container.querySelector(
      'a[href="/api/commercial/quotations/quote-1/pdf"]',
    );
    expect(pdfLink?.textContent).toBe("Download PDF");
    expect(pdfLink?.getAttribute("target")).toBe("_blank");

    expect(container.textContent).toContain("Quotation approval chain");
    expect(container.textContent).toContain("Reporting Manager");
    expect(container.textContent).toContain("Margin checked");

    expect(container.textContent).toContain("Linked purchase order PO-100");
    expect(container.textContent).toContain("PO CT filter");
    expect(container.textContent).toContain("Matches quotation");
    expect(container.textContent).toContain("Open attached document");
    expect(container.textContent).toContain("Purchase order approval chain");

    expect(container.textContent).toContain("Delivery and send history");
    expect(container.textContent).toContain("Email");
    expect(container.textContent).toContain("a***@example.com");
    expect(container.textContent).toContain("Parts releases");
    expect(container.textContent).toContain("mat-1");
    expect(container.textContent).toContain("Warranty · Covered under warranty");
    expect(container.textContent).toContain("Approval inbox (2)");
    expect(container.textContent).toContain("Quotation actions");
    expect(container.textContent).toContain("Release parts");
    expect(container.textContent).toContain("Reversal reason for release rel-1");
    expect(container.textContent).toContain("Reverse release");

    const ticketLink = container.querySelector('a[href="/tickets/ticket-1"]');
    expect(ticketLink?.textContent).toBe("TKT-100");
    expect(
      container.querySelector('a[href="/centres/centre-1"]')?.textContent,
    ).toBe("Shree Diagnostics");
  });

  it("shows empty quotation context guidance when no note or files were captured", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return { ...quotation, description: null, attachments: [] };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Quotation context");
    expect(container.textContent).toContain(
      "No internal note or files were added by the field engineer.",
    );
    expect(container.textContent).toContain(
      "No files were attached by the field engineer.",
    );
    expect(container.querySelector(".evidence-grid")).toBeNull();
    expect(
      container.querySelector('a[href^="/api/attachments/"]'),
    ).toBeNull();
  });

  it("shows the parts-release role hint and hides release forms for reporting managers", async () => {
    await renderPage();
    expect(container.textContent).toContain(
      "Parts release and reversal require an inventory user or system-admin role.",
    );
    expect(container.textContent).not.toContain("Record parts release");
    expect(container.textContent).not.toContain("Reverse release");
  });

  it("hides ticket link and mutation workspace for master_data_admin reviewers", async () => {
    mocks.session.roles = ["master_data_admin"];
    await renderPage();
    expect(container.querySelector('a[href^="/tickets/"]')).toBeNull();
    expect(container.textContent).toContain("TKT-100");
    expect(
      container.querySelector('a[href="/api/commercial/quotations/quote-1/pdf"]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("Quotation actions");
    expect(container.textContent).not.toContain("Capture purchase order");
    const nav = container.querySelector(".commercial-subnav");
    expect(nav?.textContent).not.toContain("Commercial register");
    expect(nav?.textContent).toContain("Approval inbox (2)");
    expect(nav?.textContent).toContain("Finance export");
  });

  it("shows PDF status without a download link when the PDF is not ready", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/quotations/quote-1") {
        return { ...quotation, pdf_status: "pending" };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { ...registerList, items: [{ ...registerList.items[0], purchase_order_id: null }] };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(
      container.querySelector('a[href="/api/commercial/quotations/quote-1/pdf"]'),
    ).toBeNull();
    expect(container.textContent).toContain("PDF pending");
    expect(container.textContent).toContain(
      "No purchase order captured against this quotation.",
    );
    expect(container.textContent).toContain("No deliveries recorded yet.");
    expect(container.textContent).toContain(
      "No parts releases recorded for this quotation.",
    );
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/purchase-orders/"),
      ),
    ).toBe(false);
  });

  it("shows an error with a back link when the quotation cannot load", async () => {
    mocks.apiGet.mockRejectedValueOnce(new Error("Quotation not found."));
    await renderPage("missing");
    expect(container.textContent).toContain("Quotation not found.");
    expect(
      container.querySelector('a[href="/commercial"]')?.textContent,
    ).toContain("Back to commercial register");
  });

  it("renders draft issue and PDF retry actions, and captures PO on issued quotes", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "draft",
          pdf_status: "failed",
          pdf_error_code: "PDF_FAILED",
          number: null,
          issued_at: null,
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Quotation actions");
    expect(container.textContent).toContain("Submit for approval");
    expect(container.textContent).not.toContain("Retry PDF");
    expect(container.textContent).toContain("PDF failed");
    expect(container.textContent).toContain("last error PDF_FAILED");
    expect(container.textContent).not.toContain("Capture purchase order");
    expect(container.querySelector('a[href="/api/commercial/quotations/quote-1/pdf"]')).toBeNull();

    // Issued quote exposes acceptance/amend, PDF retry and PO capture prefilled from lines.
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 2, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return { ...quotation, status: "issued", pdf_status: "pending" };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Field visitor recorded customer acceptance");
    expect(container.textContent).toContain("Amend to new version");
    expect(container.textContent).toContain("Retry PDF");
    expect(container.textContent).toContain("Capture purchase order");
    const poNumber = container.querySelector("#po-form-new-number") as HTMLInputElement;
    expect(poNumber).not.toBeNull();
    const desc = container.querySelector("#po-form-new-line-0-desc") as HTMLInputElement;
    expect(desc.value).toBe("CT filter");
    const sendButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Send signed link",
    ) as HTMLButtonElement;
    expect(sendButton.disabled).toBe(true);
  });

  it("renders draft PO edit/approve controls, mismatch direction, done banner and rejection reason", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "accepted",
          created_by_name: "Asha Rao",
          engineer_name: "Ravi Kumar",
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return {
          ...registerList,
          items: [{ ...registerList.items[0], po_value_paise: 114600, mismatch_paise: 2500 }],
        };
      }
      if (path === "/v1/purchase-orders/po-1") {
        return {
          ...purchaseOrder,
          status: "draft",
          approved_at: null,
          value_paise: 114600,
          mismatch_paise: 2500,
        };
      }
      if (path === "/v1/purchase-orders/po-1/approvals") {
        return { ...quotationApprovals, entity_type: "purchase_order", entity_id: "po-1", items: [] };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage("quote-1", { done: "po-updated" });
    expect(container.textContent).toContain("Purchase order updated.");
    expect(container.textContent).toContain("Asha Rao");
    expect(container.textContent).toContain("Ravi Kumar");
    expect(container.textContent).toContain("Approve PO with exception…");
    expect(container.textContent).toContain("PO higher by ₹25.00");
    expect(container.textContent).toContain("Edit draft purchase order");
    expect(container.querySelector(".commercial-mismatch-flag")).not.toBeNull();

    // Rejected quotation displays its persisted customer reason.
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "rejected",
          rejection_reason: "Customer chose another supplier.",
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage("quote-1", { done: "rejected" });
    expect(container.textContent).toContain("Quotation rejected — the customer reason was saved.");
    expect(container.textContent).toContain("Rejection reason");
    expect(container.textContent).toContain("Customer chose another supplier.");
    expect(container.textContent).toContain("No further lifecycle actions");
  });

  it("shows revision chain links and hides amend for a superseded version (MDA-113)", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "issued",
          version: 1,
          parent_quotation_id: null,
          parent_number: null,
          parent_version: null,
          superseded_by_quotation_id: "quote-2",
          superseded_by_version: 2,
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Superseded by:");
    expect(
      container.querySelector(
        '.commercial-revision-chain a[href="/commercial/quotations/quote-2"]',
      )?.textContent,
    ).toBe("v2");
    expect(container.textContent).toContain(
      "This version was superseded by a newer version.",
    );
    expect(container.textContent).not.toContain("Amend to new version");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "draft",
          number: null,
          version: 2,
          parent_quotation_id: "quote-0",
          parent_number: "Q-2026-0001",
          parent_version: 1,
          superseded_by_quotation_id: null,
          superseded_by_version: null,
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Revised from:");
    expect(
      container.querySelector(
        '.commercial-revision-chain a[href="/commercial/quotations/quote-0"]',
      )?.textContent,
    ).toBe("Q-2026-0001");
    expect(container.textContent).toContain("(v1)");
  });

  it("shows GST not calculated on a draft with no seller state", async () => {
    await renderPage();
    expect(container.textContent).not.toContain("GST not calculated");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "draft",
          number: null,
          subtotal_paise: 100000,
          discount_paise: 0,
          taxable_paise: 100000,
          cgst_paise: 0,
          sgst_paise: 0,
          igst_paise: 0,
          tax_paise: 0,
          total_paise: 100000,
          place_of_supply_state_code: null,
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("GST not calculated");
  });

  it("shows the T14 commercial_approved verify controls, stock snapshot and revision history", async () => {
    mocks.session.roles = ["system_admin"];
    const verification = {
      decision: "approve",
      reason: null,
      verified_by: "user-2",
      verified_by_name: "Stock Verifier",
      verified_at: "2026-12-28T10:00:00Z",
      material_line_count: 1,
      lines: [
        {
          line_no: 1,
          material_id: "mat-1",
          description: "CT filter",
          location: "Central store",
          requested_quantity: "2",
          available_quantity: "1",
          shortage_quantity: "1",
        },
      ],
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 1, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "commercial_approved",
          number: "QTN-2026-0042",
          contingency_paise: 5000,
          stock_verification: verification,
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return {
          items: [
            { ...registerList.items[0], id: "quote-0", number: "QTN-2026-0042", version: 1, status: "issued" },
            { ...registerList.items[0], id: "quote-1", number: "QTN-2026-0042", version: 2, status: "commercial_approved" },
          ],
          next_cursor: null,
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Approve stock verification");
    expect(container.textContent).toContain("Return with reason");
    expect(container.textContent).toContain("Stock verification");
    expect(container.textContent).toContain("Stock Verifier");
    expect(container.textContent).toContain("Central store");
    expect(container.textContent).toContain("Shortage");
    expect(container.textContent).toContain("Contingency (outside GST)");
    expect(container.textContent).toContain("₹50.00");
    expect(container.textContent).toContain("Grand total (INR)");
    expect(container.textContent).toContain("Revision history");
    expect(container.textContent).toContain("2 revisions of QTN-2026-0042");
    expect(container.textContent).toContain("Grand total (INR)");
  });

  it("shows inventory_verified issue-to-customer action and the Accounts inbox link", async () => {
    mocks.session.roles = ["system_admin"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return {
          ...quotation,
          status: "inventory_verified",
          number: null,
          issued_at: null,
        };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Issue to customer");

    // Accounts users view pending quotations read-only with an inbox entry.
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    mocks.session.roles = ["accounts"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 1, recently_decided: [] };
      }
      if (path === "/v1/quotations/quote-1") {
        return { ...quotation, status: "pending_approval", number: null };
      }
      if (path === "/v1/quotations/quote-1/approvals") return quotationApprovals;
      if (path === "/v1/quotations/quote-1/deliveries") return { items: [] };
      if (path === "/v1/quotations/quote-1/releases") return { items: [] };
      if (path === "/v1/commercial/register?ticket_id=ticket-1&limit=100") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Accounts approval:");
    expect(
      container.querySelector('a[href="/commercial/approvals"]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("Submit for approval");
  });
});
