// @vitest-environment jsdom
/**
 * G12 / MDA-119..122: commercial register rows link to the quotation detail,
 * show status-aware identifiers/version badges, compact filter bar + applied
 * chips + persisted pagination, KPI row and two empty states.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  redirect: vi.fn(),
  session: {
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["reporting_manager"],
  },
}));

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => mocks.redirect(...args),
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
  hasRole: (
    session: { roles: string[] },
    allowed: string[],
  ) => session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import CommercialRegisterPage from "../app/(app)/commercial/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const CENTRE_ID = "22222222-2222-4222-8222-222222222222";
const ENGINEER_ID = "33333333-3333-4333-8333-333333333333";
const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");
const NEXT_CURSOR = Buffer.from(
  "2026-11-30T10:00:00+00:00|44444444-4444-4444-8444-444444444444",
).toString("base64url");

const items = [
  {
    id: "quote-pending",
    number: null,
    ticket_id: "ticket-1",
    ticket_code: "TKT-100",
    centre_id: CENTRE_ID,
    centre_name: "Shree Diagnostics",
    crm_id: "CRM-1",
    engineer_id: ENGINEER_ID,
    status: "pending_approval",
    total_paise: 28320,
    tax_paise: 4320,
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
  },
  {
    id: "quote-accepted",
    number: "Q-2026-001",
    ticket_id: "ticket-2",
    ticket_code: "TKT-200",
    centre_id: CENTRE_ID,
    centre_name: "Shree Diagnostics",
    crm_id: null,
    engineer_id: ENGINEER_ID,
    status: "accepted",
    total_paise: 500000,
    tax_paise: 76271,
    contingency_paise: 5000,
    pdf_status: "ready",
    version: 2,
    issued_at: "2026-12-02T10:00:00Z",
    valid_until: "2026-12-30",
    created_at: "2026-12-02T10:00:00Z",
    purchase_order_id: "po-1",
    po_number: "PO-100",
    po_status: "approved",
    po_value_paise: 500000,
    mismatch_paise: 0,
  },
];

const summary = {
  quotation_count: 2,
  accepted_count: 1,
  accepted_value_paise: 500000,
  po_approved_count: 1,
  po_approved_value_paise: 500000,
  accepted_with_po_count: 1,
  converted_bp: 10000,
  mismatch_count: 1,
  mismatch_total_paise: 2500,
  expiring_7d_count: 1,
  as_of_date: "2026-12-24",
};

const centres = [
  {
    id: CENTRE_ID,
    centre_code: "CEN-1",
    centre_name: "Shree Diagnostics",
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.redirect.mockReset();
  mocks.redirect.mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
  mocks.session.roles = ["reporting_manager"];
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/commercial/approval-inbox")) {
      return { items: [], next_cursor: null, actionable_count: 3, recently_decided: [] };
    }
    if (path.startsWith("/v1/commercial/register/summary")) return summary;
    if (path.startsWith("/v1/commercial/register?")) {
      return { items, next_cursor: null };
    }
    if (path.startsWith("/v1/centres")) return { items: centres, next_cursor: null };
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
  const element = (await CommercialRegisterPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("CommercialRegisterPage G12", () => {
  it("shows KPI cards, compact filters, status-aware labels, version badges and detail links", async () => {
    await renderPage();
    const registerCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/commercial/register?"),
    );
    expect(String(registerCall?.[0])).toBe(
      "/v1/commercial/register?limit=50",
    );
    const summaryCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/commercial/register/summary"),
    );
    expect(String(summaryCall?.[0])).toBe("/v1/commercial/register/summary");
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=200",
      "+919812345678",
    );

    const kpis = container.querySelector(".commercial-kpi-row") as HTMLElement;
    expect(kpis).not.toBeNull();
    expect(kpis.textContent).toContain("Accepted");
    expect(kpis.textContent).toContain("₹5,000.00");
    expect(kpis.textContent).toContain("PO approved");
    expect(kpis.textContent).toContain("Converted");
    expect(kpis.textContent).toContain("100%");
    expect(kpis.textContent).toContain("Mismatches");
    expect(kpis.textContent).toContain("Expiring in 7 days");

    const filterbar = container.querySelector(
      "form.commercial-filterbar",
    ) as HTMLFormElement;
    expect(filterbar).not.toBeNull();
    expect(filterbar.getAttribute("action")).toBe("/commercial");
    expect(filterbar.getAttribute("method")).toBe("get");
    expect(filterbar.querySelector("#commercial-q")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-status")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-po-status")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-centre")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-engineer")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-from")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-to")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-min")).not.toBeNull();
    expect(filterbar.querySelector("#commercial-max")).not.toBeNull();
    const statusValues = Array.from(
      (filterbar.querySelector("#commercial-status") as HTMLSelectElement)
        .options,
    ).map((option) => option.value);
    expect(statusValues).toContain("pending_approval");
    // T14: the two new lifecycle states are filterable.
    expect(statusValues).toContain("commercial_approved");
    expect(statusValues).toContain("inventory_verified");
    expect(
      container.querySelector('a[href="/commercial/quotations/new"]')?.textContent,
    ).toContain("New quotation");

    const rows = Array.from(
      container.querySelectorAll(".commercial-register-row"),
    ) as HTMLElement[];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Pending approval · no number yet");
    expect(rows[0].textContent).not.toContain("Draft");
    expect(rows[0].querySelector(".commercial-version-badge")?.textContent).toBe(
      "v1",
    );
    expect(rows[1].textContent).toContain("Q-2026-001");
    expect(rows[1].textContent).toContain("Contingency ₹50.00");
    expect(rows[1].textContent).toContain("Grand total ₹5,050.00");
    expect(rows[1].querySelector(".commercial-version-badge")?.textContent).toBe(
      "v2",
    );
    expect(
      rows[0].querySelector('a[href="/commercial/quotations/quote-pending"]'),
    ).not.toBeNull();
    // Reporting managers can still open the secondary ticket link.
    expect(
      rows[0].querySelector('a[href="/tickets/ticket-1"]')?.textContent,
    ).toBe("TKT-100");
    expect(
      rows[0].querySelector(
        'a[aria-label="Open quotation Pending approval · no number yet"]',
      ),
    ).not.toBeNull();
  });

  it("routes accounts from the register to the approval inbox", async () => {
    mocks.session.roles = ["accounts"];
    await expect(renderPage()).rejects.toThrow(
      "NEXT_REDIRECT:/commercial/approvals",
    );
    expect(mocks.apiGet).not.toHaveBeenCalled();
  });

  it("applies the filter bar to API/query URLs, chips and pagination links", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/register/summary")) return summary;
      if (path.startsWith("/v1/commercial/register?")) {
        return { items, next_cursor: NEXT_CURSOR };
      }
      if (path.startsWith("/v1/centres")) {
        return { items: centres, next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({
      q: "Anita",
      status: "pending_approval",
      po_status: "approved",
      centre_id: CENTRE_ID,
      engineer_id: ENGINEER_ID,
      from_date: "2026-12-01",
      to_date: "2026-12-31",
      min_value: "1000",
      max_value: "5000",
      cursor: CURSOR,
    });
    const registerUrl = String(
      mocks.apiGet.mock.calls.find(([path]) =>
        String(path).startsWith("/v1/commercial/register?"),
      )?.[0],
    );
    expect(registerUrl).toContain("q=Anita");
    expect(registerUrl).toContain("status=pending_approval");
    expect(registerUrl).toContain("po_status=approved");
    expect(registerUrl).toContain(`centre_id=${CENTRE_ID}`);
    expect(registerUrl).toContain(`engineer_id=${ENGINEER_ID}`);
    expect(registerUrl).toContain("from_date=2026-12-01");
    expect(registerUrl).toContain("to_date=2026-12-31");
    expect(registerUrl).toContain("min_value=100000");
    expect(registerUrl).toContain("max_value=500000");
    expect(registerUrl).toContain(`cursor=${encodeURIComponent(CURSOR)}`);
    expect(registerUrl).toContain("limit=50");

    const summaryUrl = String(
      mocks.apiGet.mock.calls.find(([path]) =>
        String(path).startsWith("/v1/commercial/register/summary"),
      )?.[0],
    );
    expect(summaryUrl).toContain("q=Anita");
    expect(summaryUrl).toContain("min_value=100000");
    expect(summaryUrl).not.toContain("limit=");
    expect(summaryUrl).not.toContain("cursor=");

    const chips = container.querySelector(
      ".commercial-active-filters",
    ) as HTMLElement;
    expect(chips.textContent).toContain("Search: Anita");
    expect(chips.textContent).toContain("Quotation status: Pending approval");
    expect(chips.textContent).toContain("PO status: PO approved");
    expect(chips.textContent).toContain("Centre: Shree Diagnostics");
    expect(chips.textContent).toContain(`Engineer: ${ENGINEER_ID}`);
    expect(chips.textContent).toContain("Min value: ₹1000");
    const statusChip = chips.querySelector(
      'a[aria-label="Remove filter Quotation status: Pending approval"]',
    );
    const statusHref = statusChip?.getAttribute("href") ?? "";
    expect(statusHref).not.toContain("status=pending_approval");
    expect(statusHref).toContain("q=Anita");
    expect(statusHref).not.toContain("cursor=");
    expect(
      Array.from(chips.querySelectorAll("a")).find(
        (link) => link.textContent?.trim() === "Clear all",
      )?.getAttribute("href"),
    ).toBe("/commercial");

    const next = Array.from(container.querySelectorAll("a.btn")).find(
      (link) => link.textContent?.trim() === "Next page →",
    );
    const nextHref = next?.getAttribute("href") ?? "";
    expect(nextHref).toContain("q=Anita");
    expect(nextHref).toContain("status=pending_approval");
    expect(nextHref).toContain(`cursor=${encodeURIComponent(NEXT_CURSOR)}`);
    const newest = Array.from(container.querySelectorAll("a.btn")).find(
      (link) => link.textContent?.trim() === "Newest first",
    );
    const newestHref = newest?.getAttribute("href") ?? "";
    expect(newestHref).toContain("q=Anita");
    expect(newestHref).not.toContain("cursor=");
  });

  it("distinguishes filtered no-results from the truly empty register with a Clear CTA", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/register/summary")) {
        return {
          ...summary,
          quotation_count: 0,
          accepted_count: 0,
          accepted_value_paise: 0,
          po_approved_count: 0,
          po_approved_value_paise: 0,
          accepted_with_po_count: 0,
          converted_bp: null,
          mismatch_count: 0,
          mismatch_total_paise: 0,
          expiring_7d_count: 0,
        };
      }
      if (path.startsWith("/v1/commercial/register?")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/centres")) return { items: centres, next_cursor: null };
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ q: "Missing" });
    expect(container.textContent).toContain("No results for these filters");
    const empty = container.querySelector(".empty") as HTMLElement;
    expect(empty.querySelector('a[href="/commercial"]')?.textContent).toBe(
      "Clear filters",
    );

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await renderPage();
    expect(container.textContent).toContain("No quotations yet");
    expect(container.textContent).not.toContain("No results for these filters");
  });

  it("blocks the fetch on invalid filters and links to reset", async () => {
    await renderPage({ min_value: "abc" });
    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(container.textContent).toContain("minimum value");
    expect(
      container.querySelector('.banner-error a[href="/commercial"]'),
    ).not.toBeNull();
  });

  it("keeps register rows visible when the KPI summary fails", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/register/summary")) {
        throw new Error("summary service down");
      }
      if (path.startsWith("/v1/commercial/register?")) {
        return { items, next_cursor: null };
      }
      if (path.startsWith("/v1/centres")) return { items: centres, next_cursor: null };
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.querySelector(".commercial-kpi-row")).toBeNull();
    expect(container.textContent).toContain("KPI summary unavailable");
    expect(container.textContent).toContain("Q-2026-001");
  });

  it("shows truthful money, mismatch direction, status/PDF tones, ARIA table semantics and subnav count", async () => {
    const p1Items = [
      {
        ...items[0],
        status: "issued",
        pdf_status: "failed",
        po_number: "PO-LONG-NUMBER-000001",
        po_status: "pending_approval",
        mismatch_paise: 2500,
      },
      {
        ...items[1],
        status: "expired",
        pdf_status: "pending",
        po_number: null,
        po_id: null,
        purchase_order_id: null,
        po_status: null,
        po_value_paise: null,
        mismatch_paise: null,
        total_paise: 12345600,
        tax_paise: 2234500,
      },
    ];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 3, recently_decided: [] };
      }
      if (path.startsWith("/v1/commercial/register/summary")) return summary;
      if (path.startsWith("/v1/commercial/register?")) {
        return { items: p1Items, next_cursor: null };
      }
      if (path.startsWith("/v1/centres")) return { items: centres, next_cursor: null };
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Read-only register");
    expect(container.textContent).toContain("Approval inbox (3)");
    expect(
      container
        .querySelector('.commercial-subnav a[aria-current="page"]')
        ?.textContent,
    ).toBe("Commercial register");
    const table = container.querySelector(
      '[role="table"][aria-label="Commercial quotation register"]',
    );
    expect(table).not.toBeNull();
    expect(container.querySelectorAll('[role="columnheader"]').length).toBe(6);
    expect(container.querySelectorAll('.commercial-register-row[role="row"]').length).toBe(2);
    expect(container.querySelectorAll('[role="cell"]').length).toBeGreaterThan(0);

    const rows = Array.from(
      container.querySelectorAll(".commercial-register-row"),
    ) as HTMLElement[];
    expect(rows[0].textContent).toContain("Total ₹283.20");
    expect(rows[0].textContent).toContain("GST ₹43.20");
    expect(rows[0].textContent).not.toContain("incl. tax");
    expect(rows[0].textContent).toContain("PO higher by ₹25.00");
    expect(rows[0].querySelector(".commercial-mismatch-flag")).not.toBeNull();
    expect(rows[0].querySelector(".pill-info")?.textContent).toBe("Issued");
    expect(rows[0].querySelector(".pill-rejected")?.textContent).toBe("PDF failed");
    expect(rows[0].querySelector(".commercial-po-cell .pill-pending")?.textContent).toBe(
      "Pending Approval",
    );
    expect(rows[0].querySelector(".commercial-po-cell")).not.toBeNull();
    expect(rows[0].querySelector(".queue-age")).toBeNull();
    expect(rows[0].querySelector(".ticket-code")).toBeNull();

    expect(rows[1].textContent).toContain("Total ₹1,23,456.00");
    expect(rows[1].textContent).toContain("GST ₹22,345.00");
    expect(rows[1].querySelector(".pill-returned")?.textContent).toBe("Expired");
    expect(rows[1].querySelector(".pill-pending")?.textContent).toBe("PDF pending");
    expect(rows[1].textContent).toContain("No PO yet");
  });

  it("shows quote age, validity/overdue labels, CRM, PO value and truthful pager count", async () => {
    const factItems = [
      {
        ...items[0],
        valid_until: "2099-12-31",
        issued_at: "2026-12-01T10:00:00Z",
        crm_id: "CRM-9",
      },
      {
        ...items[1],
        valid_until: "2020-01-01",
        status: "expired",
        po_value_paise: 500000,
      },
    ];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 1, recently_decided: [] };
      }
      if (path.startsWith("/v1/commercial/register/summary")) {
        return { ...summary, quotation_count: 12 };
      }
      if (path.startsWith("/v1/commercial/register?")) {
        return { items: factItems, next_cursor: NEXT_CURSOR };
      }
      if (path.startsWith("/v1/centres")) return { items: centres, next_cursor: null };
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const rows = Array.from(
      container.querySelectorAll(".commercial-register-row"),
    ) as HTMLElement[];
    expect(rows[0].textContent).toContain("Issued 1 Dec 2026");
    expect(rows[0].textContent).toContain("Valid until 31 Dec 2099");
    expect(rows[0].textContent).toContain("CRM CRM-9");
    expect(rows[1].textContent).toContain("Expired 1 Jan 2020");
    expect(rows[1].querySelector(".commercial-overdue")).not.toBeNull();
    expect(rows[1].textContent).toContain("PO value ₹5,000.00");
    expect(container.textContent).toContain(
      "Showing 2 of 12 matching quotations",
    );
  });

  it("shows revised-from and superseded-by links for amended quotations (MDA-113)", async () => {
    const chainItems = [
      {
        ...items[1],
        id: "quote-source",
        number: "Q-2026-001",
        status: "issued",
        version: 1,
        superseded_by_quotation_id: "quote-amended",
        superseded_by_version: 2,
        superseded_by_is_present: undefined,
        is_superseded: true,
      },
      {
        ...items[0],
        id: "quote-amended",
        number: null,
        status: "draft",
        version: 2,
        parent_quotation_id: "quote-source",
        parent_number: "Q-2026-001",
        parent_version: 1,
        is_superseded: false,
      },
    ];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/commercial/approval-inbox")) {
        return { items: [], next_cursor: null, actionable_count: 0, recently_decided: [] };
      }
      if (path.startsWith("/v1/commercial/register/summary")) return summary;
      if (path.startsWith("/v1/commercial/register?")) {
        return { items: chainItems, next_cursor: null };
      }
      if (path.startsWith("/v1/centres")) return { items: centres, next_cursor: null };
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const rows = Array.from(
      container.querySelectorAll(".commercial-register-row"),
    ) as HTMLElement[];
    expect(rows).toHaveLength(2);
    const supersededLink = rows[0].querySelector(
      '.commercial-superseded-by a[href="/commercial/quotations/quote-amended"]',
    );
    expect(supersededLink?.textContent).toBe("Superseded by v2");
    expect(rows[0].textContent).toContain("retained for history");
    const revisedLink = rows[1].querySelector(
      '.commercial-revision-from a[href="/commercial/quotations/quote-source"]',
    );
    expect(revisedLink?.textContent).toBe("Q-2026-001");
    expect(rows[1].querySelector(".commercial-revision-from")?.textContent).toContain(
      "(v1)",
    );
  });
});
