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

function inr(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);
}

// Buffer server-action POST responses and the follow-up RSC navigation for
// quotation detail routes. Chromium/Playwright can stall on the streamed
// gzip text/x-component responses from the Docker-mapped Next.js server,
// leaving the URL pushed without committed content (same class of workaround
// as stabilizeRscNavigation in qa-auth.ts, extended to action responses).
async function bufferQuotationActionTraffic(page: Page): Promise<void> {
  await page.context().route(/\/commercial\/quotations\//, async (route) => {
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

// Serial mode keeps the clean-profile -> save-profile -> recalculate -> issue
// workflow in one deterministic order. The spec requires a fresh local dev
// database with no company_tax_profile row (migration 0048 applied, empty table)
// and empty COMPANY_STATE_CODE / COMPANY_GSTIN in deploy/local/.env.
test.describe("Category G company tax profile authenticated verification", () => {
  test.describe.configure({ mode: "serial" });

  let intraId = "";
  let interId = "";

  test("[AND-05] non-admin refused, GSTIN/state mismatch rejected inline, unset-profile draft shows notice and exact issue error", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    skipIfRoleUnavailable("reporting_manager");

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

    // Seed two draft quotations through the API while no seller state exists:
    // one with a Maharashtra customer GSTIN (intra once seller is 27) and one
    // with a Karnataka customer GSTIN (inter once seller is 27).
    const tickets = await backendGet(page, "/v1/tickets?limit=1");
    expect(tickets.status).toBe(200);
    const ticketId = (tickets.body as any)?.items?.[0]?.id;
    expect(ticketId, "the seeded dev database has a ticket").toBeTruthy();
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
    interId = inter.body.id;

    await bufferQuotationActionTraffic(page);

    // Draft detail shows the "GST not calculated" notice and issuing fails
    // with the exact administrator-guidance error.
    await visit(page, `/commercial/quotations/${intraId}`);
    const notice = page.locator(".banner", { hasText: "GST not calculated" });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("company GST state has not been set yet");
    await page.getByRole("button", { name: "Issue quotation" }).click();
    const issueError = page.locator(".quotation-actions .banner-error");
    await expect(issueError).toContainText(SELLER_ERROR);
    const stillDraft = await backendGet(page, `/v1/quotations/${intraId}`);
    expect((stillDraft.body as any)?.status).toBe("draft");
  });

  test("[AND-05] saving the profile persists and recalculates drafts; web issue shows CGST+SGST and IGST", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    expect(intraId, "previous serial step created the intra-state draft").toBeTruthy();
    expect(interId, "previous serial step created the inter-state draft").toBeTruthy();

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

    // Intra-state draft UI: notice gone, CGST + SGST shown, then issue.
    await visit(page, `/commercial/quotations/${intraId}`);
    await expect(
      page.locator(".banner", { hasText: "GST not calculated" }),
    ).toHaveCount(0);
    await expect(totalRow(page, /^CGST$/)).toHaveText(inr(900));
    await expect(totalRow(page, /^SGST$/)).toHaveText(inr(900));
    await expect(totalRow(page, /^IGST$/)).toHaveText(inr(0));
    await expect(totalRow(page, /^Total \(INR\)$/)).toHaveText(inr(11800));
    await bufferQuotationActionTraffic(page);
    await page.getByRole("button", { name: "Issue quotation" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/commercial/quotations/${intraId}\\?done=issued$`),
    );
    await expect(page.locator(".banner-ok")).toContainText(
      "Quotation issued and number assigned.",
    );
    await expect(page.locator(".header-pills")).toContainText("Issued");
    const issuedIntra = await backendGet(page, `/v1/quotations/${intraId}`);
    expect(issuedIntra.body).toMatchObject({
      status: "issued",
      cgst_paise: 900,
      sgst_paise: 900,
      igst_paise: 0,
      total_paise: 11800,
    });
    expect((issuedIntra.body as any).number).toBeTruthy();

    // Inter-state draft UI: notice gone, IGST shown, then issue.
    await visit(page, `/commercial/quotations/${interId}`);
    await expect(
      page.locator(".banner", { hasText: "GST not calculated" }),
    ).toHaveCount(0);
    await expect(totalRow(page, /^CGST$/)).toHaveText(inr(0));
    await expect(totalRow(page, /^SGST$/)).toHaveText(inr(0));
    await expect(totalRow(page, /^IGST$/)).toHaveText(inr(1800));
    await expect(totalRow(page, /^Total \(INR\)$/)).toHaveText(inr(11800));
    await page.getByRole("button", { name: "Issue quotation" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/commercial/quotations/${interId}\\?done=issued$`),
    );
    await expect(page.locator(".banner-ok")).toContainText(
      "Quotation issued and number assigned.",
    );
    await expect(page.locator(".header-pills")).toContainText("Issued");
    const issuedInter = await backendGet(page, `/v1/quotations/${interId}`);
    expect(issuedInter.body).toMatchObject({
      status: "issued",
      cgst_paise: 0,
      sgst_paise: 0,
      igst_paise: 1800,
      total_paise: 11800,
    });
    expect((issuedInter.body as any).number).toBeTruthy();
  });
});
