import fs from "node:fs";

import { expect, test, type Page } from "playwright/test";

import {
  backendGet,
  expectNoHorizontalOverflow,
  openAs,
  seriousAxeViolations,
  skipIfRoleUnavailable,
  applyRoleContext,
  visit,
} from "./helpers/qa-auth";

interface ChangeRequestRow {
  id: string;
  kind: string;
  status: string;
  centre_id: string | null;
  duplicate_of_centre_id: string | null;
  requester_phone: string | null;
}

async function changeRequests(
  page: Page,
  status: string,
): Promise<ChangeRequestRow[]> {
  const response = (await backendGet(
    page,
    `/v1/change-requests?status=${status}&limit=200`,
  )) as { status: number; body: { items?: ChangeRequestRow[] } | null };
  expect(response.status, `change-requests ${status}`).toBe(200);
  return response.body?.items ?? [];
}

async function reportItems(page: Page, tab: "visits" | "materials") {
  const response = (await backendGet(
    page,
    `/v1/reports/${tab}?limit=500`,
  )) as { status: number; body: { items?: any[] } | null };
  expect(response.status, `reports ${tab}`).toBe(200);
  return response.body?.items ?? [];
}

async function renderedHrefs(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((elements) =>
    Array.from(
      new Set(
        elements
          .map((element) => element.getAttribute("href"))
          .filter((href): href is string => Boolean(href)),
      ),
    ),
  );
}

async function expectLinksResolve(
  page: Page,
  hrefs: string[],
  context: string,
): Promise<void> {
  expect(hrefs.length, `${context} should render links`).toBeGreaterThan(0);
  for (const href of hrefs) {
    expect(href, `${context} must not link to /no-access`).not.toContain(
      "/no-access",
    );
    const response = await page.request.get(href, { maxRedirects: 0 });
    expect(response.status(), `${context} link ${href}`).toBe(200);
  }
}

async function tabTo(page: Page, selector: string, maxTabs = 100) {
  for (let index = 0; index < maxTabs; index += 1) {
    await page.keyboard.press("Tab");
    const matched = await page.evaluate((query) => {
      const target = document.querySelector(query);
      return Boolean(target && target === document.activeElement);
    }, selector);
    if (matched) return;
  }
  throw new Error(`Could not reach ${selector} with Tab within ${maxTabs} presses`);
}

test.describe("Category E reports and queue authenticated verification", () => {
  test("[IU-131] system_admin report row ticket/centre/material/transaction links all resolve", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(page, "system_admin", "/reports?tab=visits");
    const visits = await reportItems(page, "visits");
    const materials = await reportItems(page, "materials");
    expect(visits.length).toBeGreaterThan(0);
    expect(materials.length).toBeGreaterThan(0);
    const expectedTicketHrefs = visits.filter((item) => item.ticket_id).length;
    const expectedVisitCentreHrefs = new Set(
      visits
        .map((item) => item.centre_id)
        .filter((value): value is string => Boolean(value)),
    ).size;

    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      visits.length,
    );
    await expect(page.locator(".report-active-scope")).toContainText(
      "Visits scope: All centres.",
    );
    const visitHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/tickets/"], .report-table a[href^="/centres/"]',
    );
    const ticketHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/tickets/"]',
    );
    const centreHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/centres/"]',
    );
    expect(ticketHrefs.length).toBe(expectedTicketHrefs);
    expect(centreHrefs.length).toBe(expectedVisitCentreHrefs);
    await expectLinksResolve(page, visitHrefs, "system_admin visits");

    // Follow one rendered ticket and centre link to prove they open normally.
    await visit(page, ticketHrefs[0]);
    await expect(page).not.toHaveURL(/\/no-access/);
    await expect(page.locator("h1")).not.toHaveText("No access to this page");
    await visit(page, "/reports?tab=visits");
    await visit(page, centreHrefs[0]);
    await expect(page).not.toHaveURL(/\/no-access/);
    await expect(page.locator("h1")).not.toHaveText("No access to this page");

    await visit(page, "/reports?tab=materials");
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      materials.length,
    );
    const materialHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/inventory/materials/"]',
    );
    const transactionHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/inventory/"]:not([href^="/inventory/materials/"])',
    );
    const materialCentreHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/centres/"]',
    );
    const expectedMaterialHrefs = new Set(
      materials
        .map((item) => item.material_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    const expectedTransactionHrefs = new Set(
      materials
        .map((item) => item.transaction_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    expect(materialHrefs.length).toBe(expectedMaterialHrefs);
    expect(transactionHrefs.length).toBe(expectedTransactionHrefs);
    expect(materialCentreHrefs.length).toBeGreaterThan(0);
    await expectLinksResolve(page, materialHrefs, "system_admin materials");
    await expectLinksResolve(page, transactionHrefs, "system_admin transactions");
    await expectLinksResolve(page, materialCentreHrefs, "system_admin centres");

    await visit(page, materialHrefs[0]);
    await expect(page).not.toHaveURL(/\/no-access/);
    await visit(page, transactionHrefs[0]);
    await expect(page).not.toHaveURL(/\/no-access/);
  });

  test("[IU-131] master_data_admin and inventory_user see role-appropriate links without ticket links", async ({
    page,
  }) => {
    // master_data_admin gets all-centre visit scope with safe centre links.
    skipIfRoleUnavailable("master_data_admin");
    await applyRoleContext(page, "master_data_admin");
    const masterVisits = await reportItems(page, "visits");
    const masterMaterials = await reportItems(page, "materials");
    const masterVisitCentreCount = new Set(
      masterVisits
        .map((item) => item.centre_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    const masterMaterialCount = new Set(
      masterMaterials
        .map((item) => item.material_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    const masterTransactionCount = new Set(
      masterMaterials
        .map((item) => item.transaction_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    await visit(page, "/reports?tab=visits");
    await expect(page.locator(".report-active-scope")).toContainText(
      "Visits scope: All centres.",
    );
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      masterVisits.length,
    );
    await expect(
      page.locator('.report-table a[href^="/tickets/"]'),
    ).toHaveCount(0);
    await expect(
      page.locator('.report-ticket-links-note[role="note"]'),
    ).toContainText("Tickets are not available for your role.");
    if (masterVisits.length > 0) {
      await expect(page.locator(".report-table")).toContainText("TKT-");
    }
    const visitCentreHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/centres/"]',
    );
    expect(visitCentreHrefs.length).toBe(masterVisitCentreCount);
    await expectLinksResolve(
      page,
      visitCentreHrefs,
      "master_data_admin visits centres",
    );

    await visit(page, "/reports?tab=materials");
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      masterMaterials.length,
    );
    await expect(
      page.locator('.report-table a[href^="/tickets/"]'),
    ).toHaveCount(0);
    await expect(
      page.locator('.report-ticket-links-note[role="note"]'),
    ).toContainText("Tickets are not available for your role.");
    const materialHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/inventory/materials/"]',
    );
    const transactionHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/inventory/"]:not([href^="/inventory/materials/"])',
    );
    const centreHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/centres/"]',
    );
    expect(materialHrefs.length).toBe(masterMaterialCount);
    expect(transactionHrefs.length).toBe(masterTransactionCount);
    if (masterMaterials.some((item) => item.centre_id)) {
      expect(centreHrefs.length).toBeGreaterThan(0);
    }
    await expectLinksResolve(
      page,
      materialHrefs,
      "master_data_admin materials",
    );
    await expectLinksResolve(
      page,
      transactionHrefs,
      "master_data_admin transactions",
    );
    await expectLinksResolve(page, centreHrefs, "master_data_admin centres");

    // Ticket detail is denied to master_data_admin (not a ticket approver).
    await visit(page, "/reports?tab=visits");
    const visits = await backendGet(page, "/v1/reports/visits?limit=1");
    expect(visits.status).toBe(200);
    const ticketId = (visits.body as any)?.items?.[0]?.ticket_id;
    expect(ticketId).toBeTruthy();
    await visit(page, `/tickets/${ticketId}`);
    await expect(page).toHaveURL(/\/no-access\?required=/);
    await expect(page.locator("h1")).toHaveText("No access to this page");

    // inventory_user sees only own visits but all materials.
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");
    const invVisits = await reportItems(page, "visits");
    const invMaterials = await reportItems(page, "materials");
    const invMaterialCount = new Set(
      invMaterials
        .map((item) => item.material_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    const invTransactionCount = new Set(
      invMaterials
        .map((item) => item.transaction_id)
        .filter((value): value is string => Boolean(value)),
    ).size;
    await visit(page, "/reports?tab=visits");
    await expect(page.locator(".report-active-scope")).toContainText(
      "Visits scope: Your records.",
    );
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      invVisits.length,
    );
    if (invVisits.length === 0) {
      await expect(page.locator(".empty")).toContainText(
        "No visits recorded by you",
      );
    }
    await expect(
      page.locator('.report-table a[href^="/tickets/"]'),
    ).toHaveCount(0);
    await expect(page.locator('a[href*="/no-access"]')).toHaveCount(0);

    await visit(page, "/reports?tab=materials");
    await expect(page.locator(".report-active-scope")).toContainText(
      "Materials scope: All material transactions.",
    );
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      invMaterials.length,
    );
    await expect(
      page.locator('.report-table a[href^="/tickets/"]'),
    ).toHaveCount(0);
    await expect(
      page.locator('.report-ticket-links-note[role="note"]'),
    ).toContainText("Tickets are not available for your role.");
    const invMaterialHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/inventory/materials/"]',
    );
    const invTransactionHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/inventory/"]:not([href^="/inventory/materials/"])',
    );
    const invCentreHrefs = await renderedHrefs(
      page,
      '.report-table a[href^="/centres/"]',
    );
    expect(invMaterialHrefs.length).toBe(invMaterialCount);
    expect(invTransactionHrefs.length).toBe(invTransactionCount);
    if (invMaterials.some((item) => item.centre_id)) {
      expect(invCentreHrefs.length).toBeGreaterThan(0);
    }
    await expectLinksResolve(
      page,
      invMaterialHrefs,
      "inventory_user materials",
    );
    await expectLinksResolve(
      page,
      invTransactionHrefs,
      "inventory_user transactions",
    );
    await expectLinksResolve(page, invCentreHrefs, "inventory_user centres");
  });

  test("[IU-131] reporting_manager reports render scope copy and no broken links in its scoped rows", async ({
    page,
  }) => {
    skipIfRoleUnavailable("reporting_manager");
    await openAs(page, "reporting_manager", "/reports?tab=visits");
    const visits = await reportItems(page, "visits");
    const materials = await reportItems(page, "materials");
    await expect(page.locator(".report-active-scope")).toContainText(
      "Visits scope: Your records, managed tickets and team visits.",
    );
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      visits.length,
    );
    if (visits.length === 0) {
      await expect(page.locator(".empty")).toContainText("No report data yet");
      await expect(page.locator(".report-table a")).toHaveCount(0);
    } else {
      const visitHrefs = await renderedHrefs(
        page,
        '.report-table a[href^="/tickets/"], .report-table a[href^="/centres/"]',
      );
      await expectLinksResolve(page, visitHrefs, "reporting_manager visits");
    }
    await expect(page.locator('a[href*="/no-access"]')).toHaveCount(0);

    await visit(page, "/reports?tab=materials");
    await expect(page.locator(".report-active-scope")).toContainText(
      "Materials scope: Material transactions you or your team recorded.",
    );
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      materials.length,
    );
    if (materials.length === 0) {
      await expect(page.locator(".empty")).toContainText("No report data yet");
      await expect(page.locator(".report-table a")).toHaveCount(0);
    } else {
      const materialLinks = await renderedHrefs(
        page,
        '.report-table a[href^="/inventory/"], .report-table a[href^="/centres/"]',
      );
      await expectLinksResolve(
        page,
        materialLinks,
        "reporting_manager materials",
      );
    }
    await expect(page.locator('a[href*="/no-access"]')).toHaveCount(0);
  });

  test("[MDA-088] queue status navigation uses aria-current, row focus ring is visible and time tooltips show UTC", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(page, "system_admin", "/queue?status=approved");
    const approvedRequests = await changeRequests(page, "approved");
    expect(approvedRequests.length).toBeGreaterThan(0);

    await expect(page.locator("h1")).toHaveText("Centre approvals");
    const statusNav = page.locator(
      'nav.filters[aria-label="Change request status"]',
    );
    await expect(statusNav).toBeVisible();
    await expect(statusNav.locator("a")).toHaveCount(4);
    await expect(
      statusNav.locator('a[aria-current="page"]'),
    ).toContainText("Approved");
    await expect(page.locator(".queue-row")).toHaveCount(
      approvedRequests.length,
    );

    const firstTime = page.locator(".queue-row time").first();
    await expect(firstTime).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
    await expect(firstTime).toHaveAttribute("title", /^UTC: \d{4}-\d{2}-\d{2}T/);
    await expect(firstTime).not.toHaveText("");

    // Keyboard focus on a queue row gets the global visible focus ring.
    await page.locator("body").click({ position: { x: 2, y: 2 } });
    await tabTo(page, ".queue-row");
    const focusState = await page.locator(".queue-row").first().evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        focused: node === document.activeElement,
        focusVisible: node.matches(":focus-visible"),
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(focusState.focused).toBe(true);
    expect(focusState.focusVisible).toBe(true);
    expect(focusState.outlineStyle).not.toBe("none");
    expect(focusState.outlineWidth).not.toBe("0px");
  });

  test("[MDA-088][RM-014] queue outcome, list error and detail error banners receive keyboard focus", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(page, "system_admin", "/queue?status=pending");
    const approvedRequests = await changeRequests(page, "approved");
    expect(approvedRequests.length).toBeGreaterThan(0);
    const approvedRequest = approvedRequests[0];

    // Outcome banner after an approval redirect.
    await visit(
      page,
      `/queue?status=approved&decided=approve&request=${approvedRequest.id}`,
    );
    const resultBanner = page.locator("#queue-result");
    await expect(resultBanner).toBeVisible();
    await expect(resultBanner).toHaveAttribute("role", "status");
    await expect(resultBanner).toHaveAttribute("tabindex", "-1");
    await expect(resultBanner).toBeFocused();
    await expect(resultBanner).toContainText("approved.");
    if (approvedRequest.requester_phone) {
      await expect(resultBanner).toContainText("Requester notified:");
      await expect(resultBanner).not.toContainText(
        approvedRequest.requester_phone,
      );
    }
    const centreLinkId =
      approvedRequest.duplicate_of_centre_id ?? approvedRequest.centre_id;
    if (centreLinkId) {
      await expect(
        resultBanner.locator("a", { hasText: "Open centre record" }),
      ).toHaveAttribute("href", `/centres/${centreLinkId}`);
    }

    // Query validation errors on the queue list.
    const errorCases: Array<{ query: Record<string, string>; message: string }> = [
      { query: { kind: "bogus" }, message: "Choose a valid request type filter." },
      {
        query: { q: "a".repeat(101) },
        message: "Search must be 100 characters or fewer.",
      },
      {
        query: { centre_id: "not-a-uuid" },
        message: "Centre filter must be a valid centre ID (UUID).",
      },
      { query: { order: "bogus" }, message: "Choose oldest or newest order." },
    ];
    for (const entry of errorCases) {
      const search = new URLSearchParams({ status: "pending", ...entry.query });
      await visit(page, `/queue?${search.toString()}`);
      const banner = page.locator('.banner-error[role="alert"]').first();
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute("tabindex", "-1");
      await expect(banner).toContainText(entry.message);
      await expect(banner).toBeFocused();
    }

    // Reset filters link recovers from the list error.
    await visit(page, "/queue?status=pending&kind=bogus");
    await page.getByRole("link", { name: "Reset filters" }).click();
    await expect(page).toHaveURL(/\/queue\?status=pending&order=oldest$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator('.banner-error[role="alert"]')).toHaveCount(0);

    // Detail error banner focus and detail timestamp tooltip.
    await visit(
      page,
      `/queue/${approvedRequest.id}?error=${encodeURIComponent("Decision could not be saved.")}`,
    );
    const detailError = page.locator('.banner-error[role="alert"]');
    await expect(detailError).toContainText("Decision could not be saved.");
    await expect(detailError).toHaveAttribute("tabindex", "-1");
    await expect(detailError).toBeFocused();
    const detailTime = page.locator("time").first();
    await expect(detailTime).toHaveAttribute("title", /^UTC: /);
    await expect(page.locator("form.decision-form")).toHaveCount(0);
  });

  test("[MDA-088][RM-014] queue role access, status tabs and empty-state copy are correct", async ({
    page,
  }) => {
    for (const role of [
      "system_admin",
      "reporting_manager",
      "master_data_admin",
    ] as const) {
      skipIfRoleUnavailable(role);
      await applyRoleContext(page, role);
      await visit(page, "/queue");
      await expect(page.locator("h1")).toHaveText("Centre approvals");
      await expect(page).not.toHaveURL(/\/no-access/);
      await expect(
        page.locator('nav.filters[aria-label="Change request status"]'),
      ).toBeVisible();
      await expect(
        page.locator('form[aria-label="Filter approval queue"]'),
      ).toBeVisible();
    }

    for (const role of ["inventory_user", "website_admin", "field_visitor"] as const) {
      skipIfRoleUnavailable(role);
      await applyRoleContext(page, role);
      await visit(page, "/queue");
      await expect(page, `${role} queue denial`).toHaveURL(
        /\/no-access\?required=/,
      );
      await expect(page.locator("h1")).toHaveText("No access to this page");
    }

    skipIfRoleUnavailable("system_admin");
    await applyRoleContext(page, "system_admin");
    const definitions: Array<{
      status: string;
      label: string;
      emptyTitle: string;
    }> = [
      {
        status: "pending",
        label: "Pending",
        emptyTitle: "Queue is clear — you're all caught up",
      },
      { status: "approved", label: "Approved", emptyTitle: "" },
      {
        status: "returned",
        label: "Returned",
        emptyTitle: "Nothing returned for correction",
      },
      {
        status: "rejected",
        label: "Rejected",
        emptyTitle: "No rejected requests yet",
      },
    ];
    const expectations = [];
    for (const entry of definitions) {
      expectations.push({
        ...entry,
        rows: (await changeRequests(page, entry.status)).length,
      });
    }
    for (const entry of expectations) {
      await visit(page, `/queue?status=${entry.status}`);
      const statusNav = page.locator(
        'nav.filters[aria-label="Change request status"]',
      );
      const current = statusNav.locator('a[aria-current="page"]');
      await expect(current).toHaveCount(1);
      await expect(current).toContainText(entry.label);
      for (const other of ["Pending", "Approved", "Returned", "Rejected"]) {
        if (other === entry.label) continue;
        await expect(
          statusNav.locator("a", { hasText: other }).first(),
        ).not.toHaveAttribute("aria-current", "page");
      }
      await expect(page.locator(".queue-row")).toHaveCount(entry.rows);
      if (entry.rows === 0 && entry.emptyTitle) {
        await expect(page.locator(".empty")).toContainText(entry.emptyTitle);
      }
    }
  });

  test("[MDA-088][RM-014] queue list and status tabs fit 390/768/1440px with no serious axe issues", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await applyRoleContext(page, "system_admin");
    const approvedCount = (await changeRequests(page, "approved")).length;
    expect(approvedCount).toBeGreaterThan(0);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/queue?status=approved");
      await expect(page.locator(".queue-row")).toHaveCount(approvedCount);
      await expectNoHorizontalOverflow(page);
      const statusNavLocator = page.locator(
        'nav.filters[aria-label="Change request status"]',
      );
      await expect(statusNavLocator).toBeVisible();
      const statusNav = await statusNavLocator.boundingBox();
      expect(statusNav, `status nav at ${width}px`).not.toBeNull();
      expect(statusNav!.x).toBeGreaterThanOrEqual(0);
      expect(statusNav!.x + statusNav!.width).toBeLessThanOrEqual(width + 1);
      const violations = await seriousAxeViolations(page);
      expect(
        violations,
        `queue axe at ${width}px: ${JSON.stringify(violations)}`,
      ).toEqual([]);
    }
  });

  test("[MDA-288] reports tabs, filter form, presets, apply and clear work in the browser", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(page, "system_admin", "/reports?tab=visits");
    const visitCount = (await reportItems(page, "visits")).length;
    const materialCount = (await reportItems(page, "materials")).length;

    const tabs = page.locator('nav.report-tabs[aria-label="Report tabs"]');
    await expect(tabs).toBeVisible();
    await expect(tabs.locator('a[aria-current="page"]')).toHaveText("Visits");
    await tabs.getByRole("link", { name: "Materials" }).click();
    await expect(page).toHaveURL(/tab=materials/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(tabs.locator('a[aria-current="page"]')).toHaveText("Materials");
    await expect(
      page.locator('.report-summary[aria-label="Material quantity totals by unit"]'),
    ).toContainText("Quantity totals by unit");
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      materialCount,
    );

    await tabs.getByRole("link", { name: "Visits" }).click();
    await expect(page).toHaveURL(/tab=visits/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    const form = page.locator(
      'form.report-filter-form[action="/reports"][method="get"][aria-label="Filter report"]',
    );
    await expect(form).toBeVisible();
    await expect(
      form.locator("fieldset > legend", { hasText: "Date range (UTC calendar days)" }),
    ).toBeVisible();
    await expect(page.locator("#date_from")).toBeVisible();
    await expect(page.locator("#date_to")).toBeVisible();
    await expect(
      page.locator('.report-presets[aria-label="Date presets"]'),
    ).toContainText("All time");
    await expect(
      page.locator('.report-presets[aria-label="Date presets"]'),
    ).toContainText("Last 7 days");

    const districtOptions = await page
      .locator("#report-district option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
    const district = districtOptions.find((value) => value);
    expect(district).toBeTruthy();
    await page.locator("#report-district").selectOption(district!);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("district"))
      .toBe(district);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator(".report-active-filters")).toBeVisible();
    await expect(page.locator(".report-active-filters")).toContainText(
      "District:",
    );
    await expect(
      page.locator('.report-export-bar a', { hasText: "Export CSV" }),
    ).toHaveAttribute("href", /district=/);

    await page
      .getByRole("link", { name: "Clear all filters" })
      .first()
      .click();
    await expect
      .poll(() => new URL(page.url()).searchParams.has("district"))
      .toBe(false);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator(".report-table tbody tr")).toHaveCount(
      visitCount,
    );
  });

  test("[MDA-288] invalid report filters show inline validation and disable export links", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(
      page,
      "system_admin",
      "/reports?tab=visits&date_from=2026-12-20&date_to=2026-12-01",
    );
    const summary = page.locator(
      "#report-validation-summary.banner.banner-error.report-validation",
    );
    await expect(summary).toHaveAttribute("role", "alert");
    await expect(summary).toContainText("Some filters are not valid.");
    await expect(page.locator("#report-date-range-error")).toContainText(
      "From date must be on or before To date.",
    );
    await expect(page.getByRole("button", { name: "Clear dates" })).toBeVisible();
    await expect(page.locator(".report-export-bar a")).toHaveCount(0);
    const disabledButtons = page.locator(".report-export-bar button");
    await expect(disabledButtons).toHaveCount(2);
    await expect(disabledButtons.nth(0)).toBeDisabled();
    await expect(disabledButtons.nth(1)).toBeDisabled();
    await expect(page.locator(".report-table")).toHaveCount(0);

    const invalidCases: Array<{ path: string; message: RegExp }> = [
      {
        path: "/reports?tab=visits&status=__invalid__",
        message: /Status '__invalid__' is not valid for visits/,
      },
      {
        path: "/reports?tab=visits&centre_id=00000000-0000-4000-8000-000000000000",
        message: /Selected centre is not available in your scope/,
      },
    ];
    for (const entry of invalidCases) {
      await visit(page, entry.path);
      await expect(page.locator("#report-validation-summary")).toBeVisible();
      await expect(page.locator(".field-error").first()).toContainText(
        entry.message,
      );
      await expect(page.locator(".report-export-bar a")).toHaveCount(0);
      await expect(
        page.locator(".report-export-bar button", { hasText: "Export CSV" }),
      ).toBeDisabled();
      await expect(page.locator(".report-table")).toHaveCount(0);
    }
  });

  test("[MDA-288] authenticated CSV/JSON downloads carry export columns, headers and metadata", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(page, "system_admin", "/reports?tab=visits");
    const visitCount = (await reportItems(page, "visits")).length;
    const materialCount = (await reportItems(page, "materials")).length;
    expect(visitCount).toBeGreaterThan(0);
    expect(materialCount).toBeGreaterThan(0);

    const csvLink = page.locator(".report-export-bar a", {
      hasText: "Export CSV",
    });
    const jsonLink = page.locator(".report-export-bar a", {
      hasText: "Export JSON",
    });
    const csvHref = await csvLink.getAttribute("href");
    const jsonHref = await jsonLink.getAttribute("href");
    expect(csvHref).toBeTruthy();
    expect(jsonHref).toBeTruthy();

    const [csvDownload] = await Promise.all([
      page.waitForEvent("download"),
      csvLink.click(),
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(/visits.*\.csv$/);
    const csvDownloadPath = await csvDownload.path();
    expect(csvDownloadPath).toBeTruthy();
    const csvFile = fs.readFileSync(csvDownloadPath!, "utf8");
    const csvFileHeader = csvFile.split(/\r?\n/)[0].split(",");
    expect(csvFileHeader).toContain("approval_state");
    expect(csvFileHeader).toContain("completed_at");
    expect(csvFileHeader).toContain("ticket_code");

    const csvResponse = await page.request.get(csvHref!);
    expect(csvResponse.status()).toBe(200);
    const csvHeaders = csvResponse.headers();
    expect(csvHeaders["content-type"]).toContain("text/csv");
    expect(csvHeaders["content-disposition"]).toMatch(
      /attachment; filename="[^"]*\.csv"/,
    );
    expect(csvHeaders["cache-control"]).toContain("private");
    expect(csvHeaders["cache-control"]).toContain("no-store");
    expect(csvHeaders["x-content-type-options"]).toBe("nosniff");
    expect(csvHeaders["x-export-truncated"]).toBe("false");
    expect(csvHeaders["x-export-row-count"]).toBe(String(visitCount));
    expect(csvHeaders["x-export-row-cap"]).toBe("10000");
    expect(csvHeaders["x-export-scope"]).toBe("all");
    expect(csvHeaders["x-export-scope-label"]).toBe("All centres");

    await visit(page, "/reports?tab=materials");
    const materialCsvHref = await page
      .locator(".report-export-bar a", { hasText: "Export CSV" })
      .getAttribute("href");
    const materialCsvResponse = await page.request.get(materialCsvHref!);
    expect(materialCsvResponse.status()).toBe(200);
    const materialCsvHeader = (await materialCsvResponse.text())
      .split(/\r?\n/)[0]
      .split(",");
    expect(materialCsvHeader).toContain("approved_at");
    expect(materialCsvHeader).toContain("count_session_id");

    const materialJsonHref = await page
      .locator(".report-export-bar a", { hasText: "Export JSON" })
      .getAttribute("href");
    const materialJsonResponse = await page.request.get(materialJsonHref!);
    expect(materialJsonResponse.status()).toBe(200);
    const jsonHeaders = materialJsonResponse.headers();
    expect(jsonHeaders["content-type"]).toContain("application/json");
    expect(jsonHeaders["cache-control"]).toContain("private");
    expect(jsonHeaders["cache-control"]).toContain("no-store");
    expect(jsonHeaders["x-content-type-options"]).toBe("nosniff");
    const jsonBody = await materialJsonResponse.json();
    expect(jsonBody.items).toHaveLength(materialCount);
    expect(jsonBody.row_count).toBe(materialCount);
    expect(jsonBody.row_cap).toBe(10000);
    expect(jsonBody.truncated).toBe(false);
    expect(jsonBody.scope).toEqual({ code: "all", label: "All material transactions" });

    const [jsonDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(".report-export-bar a", { hasText: "Export JSON" }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/materials.*\.json$/);
    const jsonDownloadPath = await jsonDownload.path();
    expect(jsonDownloadPath).toBeTruthy();
    const downloadedJson = JSON.parse(
      fs.readFileSync(jsonDownloadPath!, "utf8"),
    );
    expect(downloadedJson.row_count).toBe(materialCount);
    expect(downloadedJson.items).toHaveLength(materialCount);
  });

  test("[MDA-288] reports role scope labels match each role on visits and materials", async ({
    page,
  }) => {
    const expected: Record<
      string,
      { visits: string; materials: string }
    > = {
      system_admin: {
        visits: "Visits scope: All centres.",
        materials: "Materials scope: All material transactions.",
      },
      master_data_admin: {
        visits: "Visits scope: All centres.",
        materials: "Materials scope: All material transactions.",
      },
      reporting_manager: {
        visits: "Visits scope: Your records, managed tickets and team visits.",
        materials:
          "Materials scope: Material transactions you or your team recorded.",
      },
      inventory_user: {
        visits: "Visits scope: Your records.",
        materials: "Materials scope: All material transactions.",
      },
    };
    for (const [role, labels] of Object.entries(expected)) {
      skipIfRoleUnavailable(role as any);
      await applyRoleContext(page, role as any);
      await visit(page, "/reports?tab=visits");
      await expect(
        page.locator('.report-scope-note[role="note"] .report-active-scope'),
      ).toContainText(labels.visits);
      await visit(page, "/reports?tab=materials");
      await expect(
        page.locator('.report-scope-note[role="note"] .report-active-scope'),
      ).toContainText(labels.materials);
      await expect(page.locator('a[href*="/no-access"]')).toHaveCount(0);
    }
  });

  test("[MDA-288] report tables are keyboard-scrollable, semantic and fit 390/768/1440px with no serious axe issues", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await applyRoleContext(page, "system_admin");
    const visitCount = (await reportItems(page, "visits")).length;
    const materialCount = (await reportItems(page, "materials")).length;

    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/reports?tab=visits");
      await expect(page.locator(".report-table tbody tr")).toHaveCount(
        visitCount,
      );
      await expectNoHorizontalOverflow(page);

      const wrap = page.locator(
        '.report-table-wrap[role="region"][aria-label="Visits report table, horizontally scrollable"]',
      );
      await expect(wrap).toBeVisible();
      await expect(wrap).toHaveAttribute("tabindex", "0");
      await expect(wrap.locator("table.report-table caption")).toHaveText(
        "Visit report rows matching the selected filters",
      );
      await expect(wrap.locator("thead th[scope='col']")).toHaveCount(8);
      await wrap.focus();
      await expect(wrap).toBeFocused();
      const scroll = await wrap.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
        scrollLeft: node.scrollLeft,
      }));
      if (scroll.scrollWidth > scroll.clientWidth) {
        await page.keyboard.press("ArrowRight");
        await expect
          .poll(() => wrap.evaluate((node) => node.scrollLeft))
          .toBeGreaterThan(scroll.scrollLeft);
      }
      const visitAxe = await seriousAxeViolations(page);
      expect(
        visitAxe,
        `visits report axe at ${width}px: ${JSON.stringify(visitAxe)}`,
      ).toEqual([]);

      await visit(page, "/reports?tab=materials");
      await expect(page.locator(".report-table tbody tr")).toHaveCount(
        materialCount,
      );
      await expectNoHorizontalOverflow(page);
      const materialWrap = page.locator(
        '.report-table-wrap[role="region"][aria-label="Materials report table, horizontally scrollable"]',
      );
      await expect(materialWrap).toBeVisible();
      await expect(materialWrap.locator("table.report-table caption")).toHaveText(
        "Material usage report rows matching the selected filters",
      );
      await expect(materialWrap.locator("thead th[scope='col']")).toHaveCount(10);
      const materialAxe = await seriousAxeViolations(page);
      expect(
        materialAxe,
        `materials report axe at ${width}px: ${JSON.stringify(materialAxe)}`,
      ).toEqual([]);
    }
  });
});
