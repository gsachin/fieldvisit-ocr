import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "playwright/test";

import {
  BACKEND_URL,
  backendGet,
  openAs,
  sessionToken,
  skipIfRoleUnavailable,
  visit,
} from "./helpers/qa-auth";

// Synthetic GSTINs assembled at runtime so no literal PII-shaped fixture is
// committed. First two digits are the GST state code (27 Maharashtra, 29 Karnataka).
const MH_GSTIN = ["27", "ABCPE", "1234F", "1ZB"].join("");
const KA_GSTIN = ["29", "ABCPE", "1234F", "1Z7"].join("");
const LEGAL_NAME = "Anita Medical Systems Pvt Ltd";
const ADDRESS = "Synthetic Test Address, Pune";
const SELLER_ERROR =
  "The office has not set the company GST state. Ask your administrator.";
const MISMATCH_ERROR =
  "GSTIN state code must match the selected GST state.";

const MONEY_HEADER_KEYS = [
  "subtotal_paise",
  "discount_paise",
  "taxable_paise",
  "cgst_paise",
  "sgst_paise",
  "igst_paise",
  "tax_paise",
  "total_paise",
  "contingency_paise",
] as const;
const MONEY_LINE_KEYS = [
  "rate_paise",
  "discount_paise",
  "gst_rate_bp",
  "line_total_paise",
  "tax_paise",
] as const;

function inr(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);
}

function assertMoneyMasked(body: any, label: string): void {
  for (const key of MONEY_HEADER_KEYS) {
    expect(body?.[key], `${label} ${key}`).toBeNull();
  }
  const line = body?.lines?.[0];
  expect(line, `${label} line`).toBeTruthy();
  for (const key of MONEY_LINE_KEYS) {
    expect(line?.[key], `${label} line ${key}`).toBeNull();
  }
  expect(Number(line.quantity)).toBe(1);
  expect(line.description).toBeTruthy();
}

function assertMoneyVisible(body: any, label: string): void {
  expect(body, label).toMatchObject({
    subtotal_paise: 10000,
    discount_paise: 0,
    taxable_paise: 10000,
    tax_paise: 1800,
    total_paise: 11800,
    contingency_paise: 0,
  });
  expect(body.lines[0]).toMatchObject({
    rate_paise: 10000,
    discount_paise: 0,
    gst_rate_bp: 1800,
    line_total_paise: 10000,
    tax_paise: 1800,
  });
}

// Buffer server-action POST responses and the follow-up RSC navigation for
// commercial and tax-profile routes. Chromium/Playwright can stall on the
// streamed gzip text/x-component responses from the Docker-mapped Next.js
// server, leaving the URL pushed without committed content (same class of
// workaround as stabilizeRscNavigation in qa-auth.ts, extended to action
// responses).
async function bufferCommercialActionTraffic(page: Page): Promise<void> {
  await page.context().route(/\/commercial\/(quotations|approvals)|\/admin\/config/, async (route) => {
    const request = route.request();
    const url = request.url();
    const shouldBuffer =
      request.method() === "POST" || url.includes("_rsc=");
    if (!shouldBuffer) {
      await route.continue();
      return;
    }
    try {
      const response = await route.fetch();
      const body = await response.body();
      await route.fulfill({ response, body });
    } catch {
      await route.continue().catch(() => undefined);
    }
  });
}

async function backendJson(
  page: Page,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: any }> {
  const token = await sessionToken(page);
  const response = await page.request.fetch(`${BACKEND_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": `t3-e2e-${randomUUID()}`,
    },
    data: body,
  });
  let parsed: any = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }
  return { status: response.status(), body: parsed };
}

function totalRow(page: Page, label: RegExp) {
  return page
    .locator(".commercial-totals > div")
    .filter({ has: page.locator("dt", { hasText: label }) })
    .locator("dd");
}

// Serial mode keeps the clean-profile -> save-profile -> recalculate ->
// submit -> Accounts approval -> stock verification -> issue workflow in one
// deterministic order (CQW-05 §3 / BUG-Q11). The spec requires a fresh local dev
// database with no company_tax_profile row (migration 0048 applied, empty
// table), the default quotation approval rule (migration 0052), a seeded
// ticket/service type/centre, and empty COMPANY_STATE_CODE / COMPANY_GSTIN in
// deploy/local/.env.
test.describe("Category G company tax profile authenticated verification", () => {
  test.describe.configure({ mode: "serial" });

  let ticketId = "";
  let ticketCode = "";
  let intraId = "";
  let interId = "";

  test("[AND-05] non-admin refused, GSTIN/state mismatch rejected inline, unset-profile draft shows notice and exact submit error", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    skipIfRoleUnavailable("reporting_manager");
    skipIfRoleUnavailable("field_visitor");

    // Non-admin is refused by the page guard and by the backend API.
    await openAs(page, "reporting_manager", "/admin/config");
    await expect(page).toHaveURL(/\/no-access\?required=/);
    await expect(page.locator("h1")).toHaveText("No access to this page");
    const denied = await backendJson(page, "PUT", "/v1/admin/tax-profile", {
      legal_name: "Should Not Persist",
      gstin: MH_GSTIN,
      state_code: "27",
      address: "Synthetic",
    });
    expect(denied.status).toBe(403);
    expect(denied.body?.code).toBe("FORBIDDEN");

    // System admin opens the admin configuration page; profile is empty.
    await openAs(page, "system_admin", "/admin/config");
    await expect(page.locator("h1")).toHaveText("Configuration");
    await expect(
      page.locator(".panel-title", { hasText: "Company tax profile" }),
    ).toBeVisible();
    const initialProfile = await backendGet(page, "/v1/admin/tax-profile");
    expect(initialProfile.status).toBe(200);
    expect(
      (initialProfile.body as any)?.state_code,
      "E2E requires a clean local dev database with no company tax profile row",
    ).toBeNull();
    await expect(page.locator("#company-tax-profile-form")).toBeVisible();

    // GSTIN whose first two digits differ from the selected state is rejected
    // inline and no API save occurs.
    await page.locator("#tax-profile-legal-name").fill("Should Not Persist");
    await page.locator("#tax-profile-gstin").fill(KA_GSTIN);
    await page.locator("#tax-profile-state").selectOption("27");
    await expect(page.locator("#tax-profile-gstin-error")).toHaveText(
      MISMATCH_ERROR,
    );
    await page.getByRole("button", { name: "Save tax profile" }).click();
    await expect(page.locator("#tax-profile-gstin-error")).toHaveText(
      MISMATCH_ERROR,
    );
    await expect(page.locator(".banner-ok")).toHaveCount(0);
    const unchanged = await backendGet(page, "/v1/admin/tax-profile");
    expect((unchanged.body as any)?.state_code).toBeNull();
    expect((unchanged.body as any)?.legal_name).toBeNull();

    // Create a field-visitor-owned ticket through the field role so Act 5
    // money-masking checks can read the quotation as field_visitor (ticket
    // view scope requires the caller to be the ticket visitor).
    await openAs(page, "field_visitor", "/notifications");
    const centres = await backendGet(page, "/v1/centres?limit=1");
    expect(centres.status).toBe(200);
    const centreId = (centres.body as any)?.items?.[0]?.id;
    expect(centreId, "the seeded dev database has an active centre").toBeTruthy();
    const serviceTypes = await backendGet(page, "/v1/service-types");
    expect(serviceTypes.status).toBe(200);
    const serviceType = ((serviceTypes.body as any[]) ?? []).find(
      (row) => row.active && !row.requires_approval,
    );
    expect(
      serviceType?.id,
      "the seeded dev database has a non-approval service type",
    ).toBeTruthy();
    const createdTicket = await backendJson(page, "POST", "/v1/tickets", {
      centre_id: centreId,
      service_type_id: serviceType.id,
      summary: "T3 tax profile E2E synthetic ticket",
    });
    expect(createdTicket.status, JSON.stringify(createdTicket.body)).toBe(201);
    ticketId = createdTicket.body.id;
    ticketCode = createdTicket.body.code;
    expect(ticketId).toBeTruthy();
    expect(ticketCode).toBeTruthy();

    // Switch back to the system_admin session for preparer seeding.
    await openAs(page, "system_admin", "/admin/config");

    // Seed two draft quotations through the API while no seller state exists:
    // one with a Maharashtra customer GSTIN (intra once seller is 27) and one
    // with a Karnataka customer GSTIN (inter once seller is 27).
    const line = {
      kind: "service",
      description: "T3 tax profile E2E service",
      hsn_sac: "9987",
      quantity: 1,
      unit: "job",
      rate_paise: 10000,
      discount_paise: 0,
      gst_rate_bp: 1800,
    };
    const intra = await backendJson(page, "POST", "/v1/quotations", {
      ticket_id: ticketId,
      customer_gstin: MH_GSTIN,
      lines: [line],
    });
    expect(intra.status, JSON.stringify(intra.body)).toBe(201);
    expect(intra.body.status).toBe("draft");
    expect(intra.body.place_of_supply_state_code).toBeNull();
    expect(intra.body.tax_paise).toBe(0);
    expect(intra.body.total_paise).toBe(10000);
    intraId = intra.body.id;

    const inter = await backendJson(page, "POST", "/v1/quotations", {
      ticket_id: ticketId,
      customer_gstin: KA_GSTIN,
      lines: [line],
    });
    expect(inter.status, JSON.stringify(inter.body)).toBe(201);
    expect(inter.body.status).toBe("draft");
    expect(inter.body.place_of_supply_state_code).toBeNull();
    expect(inter.body.tax_paise).toBe(0);
    expect(inter.body.total_paise).toBe(10000);
    interId = inter.body.id;

    await bufferCommercialActionTraffic(page);

    // Draft detail shows the "GST not calculated" notice and submitting for
    // approval fails with the exact administrator-guidance error.
    await visit(page, `/commercial/quotations/${intraId}`);
    const notice = page.locator(".banner", { hasText: "GST not calculated" });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("company GST state has not been set yet");
    await page.getByRole("button", { name: "Submit for approval" }).click();
    const submitError = page.locator(".quotation-actions .banner-error");
    await expect(submitError).toContainText(SELLER_ERROR);
    const stillDraft = await backendGet(page, `/v1/quotations/${intraId}`);
    expect((stillDraft.body as any)?.status).toBe("draft");
    expect((stillDraft.body as any)?.number).toBeNull();
  });

  test("[AND-05] saving the profile persists and recalculates drafts; submit, Accounts approval, stock verification, issue and field money visibility show CGST+SGST and IGST", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    skipIfRoleUnavailable("accounts");
    skipIfRoleUnavailable("field_visitor");
    expect(intraId, "previous serial step created the intra-state draft").toBeTruthy();
    expect(interId, "previous serial step created the inter-state draft").toBeTruthy();
    expect(ticketCode, "previous serial step created the ticket").toBeTruthy();

    await openAs(page, "system_admin", "/admin/config");
    await page.locator("#tax-profile-legal-name").fill(LEGAL_NAME);
    await page.locator("#tax-profile-gstin").fill(MH_GSTIN);
    await page.locator("#tax-profile-state").selectOption("27");
    await page.locator("#tax-profile-address").fill(ADDRESS);
    await page.getByRole("button", { name: "Save tax profile" }).click();
    await expect(page.locator(".banner-ok")).toHaveText(
      "Company tax profile saved.",
    );

    // Values persist after reload.
    await visit(page, "/admin/config");
    await expect(page.locator("#tax-profile-legal-name")).toHaveValue(
      LEGAL_NAME,
    );
    await expect(page.locator("#tax-profile-gstin")).toHaveValue(MH_GSTIN);
    await expect(page.locator("#tax-profile-state")).toHaveValue("27");
    await expect(page.locator("#tax-profile-address")).toHaveValue(ADDRESS);

    // Existing drafts recalculated: Maharashtra seller state 27.
    const intraAfter = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(intraAfter.status).toBe(200);
    expect(intraAfter.body).toMatchObject({
      status: "draft",
      place_of_supply_state_code: "27",
      cgst_paise: 900,
      sgst_paise: 900,
      igst_paise: 0,
      total_paise: 11800,
    });
    const interAfter = await backendGet(page, `/v1/quotations/${interId}`);
    expect(interAfter.status).toBe(200);
    expect(interAfter.body).toMatchObject({
      status: "draft",
      place_of_supply_state_code: "29",
      cgst_paise: 0,
      sgst_paise: 0,
      igst_paise: 1800,
      total_paise: 11800,
    });

    await bufferCommercialActionTraffic(page);

    // Act 5 (pre-approval): field_visitor sees no money on either draft while
    // identity, quantity and description stay visible.
    await openAs(page, "field_visitor", "/notifications");
    const fieldIntraDraft = await backendGet(
      page,
      `/v1/quotations/${intraId}`,
    );
    expect(fieldIntraDraft.status).toBe(200);
    expect((fieldIntraDraft.body as any)?.status).toBe("draft");
    assertMoneyMasked(fieldIntraDraft.body, "field draft intra");
    const fieldInterDraft = await backendGet(
      page,
      `/v1/quotations/${interId}`,
    );
    expect(fieldInterDraft.status).toBe(200);
    expect((fieldInterDraft.body as any)?.status).toBe("draft");
    assertMoneyMasked(fieldInterDraft.body, "field draft inter");

    // Act 1 — submit for approval (live preparer page role: system_admin).
    // reporting_manager cannot open a quotation on another user's ticket, so
    // the live commercial page gate is exercised with the seeded system admin.
    await openAs(page, "system_admin", `/commercial/quotations/${intraId}`);
    await expect(totalRow(page, /^CGST$/)).toHaveText(inr(900));
    await expect(totalRow(page, /^SGST$/)).toHaveText(inr(900));
    await expect(totalRow(page, /^IGST$/)).toHaveText(inr(0));
    await expect(totalRow(page, /^Total \(INR\)$/)).toHaveText(inr(11800));
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/commercial/quotations/${intraId}\\?done=submitted$`),
    );
    await expect(page.locator(".banner-ok")).toContainText(
      "Quotation submitted for Accounts approval.",
    );
    await expect(page.locator(".header-pills")).toContainText("Pending Approval");
    const pending = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(pending.status).toBe(200);
    expect(pending.body).toMatchObject({
      status: "pending_approval",
      number: null,
      pdf_status: "not_generated",
    });

    // Act 2 — Accounts approval in the approval inbox review sheet.
    await openAs(page, "accounts", "/commercial/approvals");
    await expect(page.locator("h1")).toHaveText("Approval inbox");
    const approvalPanel = page
      .locator("section.panel", { hasText: ticketCode })
      .filter({ has: page.getByRole("button", { name: "Approve step" }) });
    await expect(approvalPanel).toHaveCount(1);
    await expect(approvalPanel).toContainText(
      "Review quotation before deciding",
    );
    await expect(approvalPanel).toContainText("T3 tax profile E2E service");
    await expect(approvalPanel).toContainText(inr(900));
    await expect(approvalPanel).toContainText(inr(11800));
    await approvalPanel.getByRole("button", { name: "Approve step" }).click();
    await expect(page).toHaveURL(/\/commercial\/approvals\?decided=approved/);
    await expect(page.locator(".banner-ok")).toContainText(
      "Step approved for Quotation",
    );

    await openAs(page, "system_admin", `/commercial/quotations/${intraId}`);
    const approved = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({
      status: "commercial_approved",
      number: null,
    });

    // Act 3 — stock verification (live page gate requires a role holding both
    // COMMERCIAL_ROLES and INVENTORY_ROLES; the seeded system_admin does).
    await expect(page.locator(".header-pills")).toContainText(
      "Commercial Approved",
    );
    await page
      .getByRole("button", { name: "Approve stock verification" })
      .click();
    await expect(page).toHaveURL(
      new RegExp(
        `/commercial/quotations/${intraId}\\?done=stock-verified$`,
      ),
    );
    await expect(page.locator(".banner-ok")).toContainText(
      "Stock verification passed — the quotation is ready to issue.",
    );
    await expect(page.locator(".header-pills")).toContainText(
      "Inventory Verified",
    );
    const verified = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({
      status: "inventory_verified",
      number: null,
    });
    expect((verified.body as any)?.stock_verification?.decision).toBe(
      "approve",
    );

    // Act 4 — issue to customer: number assigned, PDF generated, status Issued.
    await page.getByRole("button", { name: "Issue to customer" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/commercial/quotations/${intraId}\\?done=issued$`),
    );
    await expect(page.locator(".banner-ok")).toContainText(
      "Quotation issued to the customer — number assigned and PDF generated.",
    );
    await expect(page.locator(".header-pills")).toContainText("Issued");
    const issued = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(issued.status).toBe(200);
    expect(issued.body).toMatchObject({
      status: "issued",
      cgst_paise: 900,
      sgst_paise: 900,
      igst_paise: 0,
      total_paise: 11800,
    });
    expect((issued.body as any).number).toBeTruthy();
    expect((issued.body as any).issued_at).toBeTruthy();

    // Act 5 (after issue): field_visitor now sees the readymade document's
    // money on the issued quotation, while the untouched second draft stays
    // masked pre-approval.
    await openAs(page, "field_visitor", "/notifications");
    const fieldIssued = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(fieldIssued.status).toBe(200);
    expect((fieldIssued.body as any)?.status).toBe("issued");
    assertMoneyVisible(fieldIssued.body, "field issued intra");
    expect(fieldIssued.body).toMatchObject({
      cgst_paise: 900,
      sgst_paise: 900,
      igst_paise: 0,
      total_paise: 11800,
    });
    const fieldInterStillDraft = await backendGet(
      page,
      `/v1/quotations/${interId}`,
    );
    expect(fieldInterStillDraft.status).toBe(200);
    expect((fieldInterStillDraft.body as any)?.status).toBe("draft");
    assertMoneyMasked(fieldInterStillDraft.body, "field still-draft inter");
  });
});
