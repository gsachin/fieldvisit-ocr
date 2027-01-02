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

async function apiItems<T = any>(page: Page, path: string): Promise<T[]> {
  const response = (await backendGet(page, path)) as {
    status: number;
    body: { items?: T[] } | null;
  };
  expect(response.status, `GET ${path}`).toBe(200);
  return response.body?.items ?? [];
}

test.describe("Category E inventory authenticated verification", () => {
  test("[IU-002] inventory user sees accessible stock metric definitions beside the summary", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await openAs(page, "inventory_user", "/inventory");

    const summary = page.locator(
      '.stock-summary[aria-label="Stock threshold summary"]',
    );
    await expect(summary).toBeVisible();

    // No minimum set card explains the status and is not a stockout cue.
    await expect(
      summary.locator(".stock-summary-card", { hasText: "No minimum set" }),
    ).toContainText("No threshold configured — not a stockout indicator");

    const help = page.locator("#stock-metric-help");
    await expect(help).toBeVisible();
    await expect(help).toHaveAttribute("role", "note");
    await expect(help).toHaveAttribute(
      "aria-labelledby",
      "stock-metric-help-title",
    );
    await expect(page.locator("#stock-metric-help-title")).toHaveText(
      "How to read stock metrics",
    );

    const definitions = help.locator("dl.stock-metric-definitions");
    const terms = await definitions.locator("dt").allTextContents();
    expect(terms).toEqual([
      "On hand",
      "Available",
      "Proposed",
      "Held",
      "Reorder / Reorder total",
      "Below minimum count",
      "Out of stock",
      "Below threshold only",
      "In stock",
      "No minimum set",
    ]);
    const descriptions = await definitions.locator("dd").allTextContents();
    expect(descriptions).toHaveLength(terms.length);
    expect(descriptions.join(" ")).toContain("never below zero");
    expect(descriptions.join(" ")).toContain(
      "includes both Out of stock and Below threshold only",
    );
    expect(descriptions.join(" ")).toContain("not a stockout indicator");
    expect(descriptions.join(" ")).toContain("excluded from low-stock counts");

    // Definitions follow the summary cards visually and in DOM order.
    const summaryBox = await summary.boundingBox();
    const helpBox = await help.boundingBox();
    expect(summaryBox).not.toBeNull();
    expect(helpBox).not.toBeNull();
    expect(helpBox!.y).toBeGreaterThan(summaryBox!.y);
    const follows = await summary.evaluate(
      (node) =>
        Boolean(
          node.compareDocumentPosition(
            document.getElementById("stock-metric-help")!,
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
    );
    expect(follows).toBe(true);
  });

  test("[IU-002] stock metric definitions wrap and remain accessible at 390/768/1440px", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");

    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/inventory");

      await expectNoHorizontalOverflow(page);
      const help = page.locator("#stock-metric-help");
      await expect(help).toBeVisible();
      const box = await help.boundingBox();
      expect(box, `help box at ${width}px`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      expect(await help.locator("dt").count()).toBe(10);

      const violations = await seriousAxeViolations(page);
      expect(
        violations,
        `axe serious violations at ${width}px: ${JSON.stringify(violations)}`,
      ).toEqual([]);
    }
  });

  test("[IU-011] pure field_visitor is denied internal dashboard routes but can open notifications", async ({
    page,
  }) => {
    skipIfRoleUnavailable("field_visitor");
    await openAs(page, "field_visitor", "/notifications");

    // Confirm this is the pure field_visitor seeded account, not a dual-role one.
    await expect(page.locator(".sidebar-user .roles")).toHaveText(
      "Field visitor",
    );

    const deniedRoutes = [
      "/inventory",
      "/inventory/materials",
      "/inventory/materials/new",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/transfers/new",
      "/inventory/locations",
      "/centres",
      "/reports",
      "/queue",
      "/tickets",
    ];
    for (const route of deniedRoutes) {
      await visit(page, route);
      await expect(page, `route ${route}`).toHaveURL(/\/no-access\?required=/);
    }
  });

  test("[IU-011] pure field_visitor keeps scoped read APIs but is denied inventory management APIs", async ({
    page,
  }) => {
    skipIfRoleUnavailable("field_visitor");
    await openAs(page, "field_visitor", "/notifications");

    const get = (path: string) =>
      backendGet(page, path) as Promise<{ status: number; body: any }>;

    const listed = await get("/v1/materials");
    expect(listed.status).toBe(200);
    expect(Array.isArray(listed.body.items)).toBe(true);
    expect(listed.body.items.length).toBeGreaterThan(0);
    for (const item of listed.body.items) {
      expect(item.price_visible).toBe(false);
      expect(item.cost_visible).toBe(false);
      expect(item.unit_price_minor).toBeNull();
      expect(item.gst_rate_bp).toBeNull();
    }

    for (const path of [
      "/v1/stock-locations",
      "/v1/inventory/availability",
    ]) {
      const allowed = await get(path);
      expect(allowed.status, `allowed scoped read ${path}`).toBe(200);
    }

    const deniedReads = [
      "/v1/inventory/transactions",
      "/v1/inventory/stock-summary",
      "/v1/inventory/balances",
      "/v1/inventory/holds",
      "/v1/inventory/pending-summary",
      "/v1/inventory/receipts",
      "/v1/inventory/transfers",
      "/v1/inventory/counts",
    ];
    for (const path of deniedReads) {
      const denied = await get(path);
      expect(denied.status, `denied read ${path}`).toBe(403);
      expect(denied.body?.code, `denied read code ${path}`).toBe("FORBIDDEN");
    }
  });

  test("[IU-029][IU-049] transfer wizard structure, focus order, searchable pickers and validation summary", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await openAs(page, "inventory_user", "/inventory/transfers/new");

    await expect(page.locator("h1")).toHaveText("New stock transfer");
    await expect(page.locator(".panel-title")).toContainText(
      "Transfer details",
    );
    const steps = page.locator('ol.transfer-steps[aria-label="Transfer steps"]');
    await expect(steps.locator("li")).toHaveText([
      "1. Source & destination",
      "2. Transfer lines",
      "3. Reason & dispatch",
    ]);

    const form = page.locator("form.transfer-wizard-form");
    await expect(form).toBeVisible();
    expect(
      await form.evaluate((node) => (node as HTMLFormElement).noValidate),
    ).toBe(true);
    await expect(page.locator('label[for="transfer-source"]')).toHaveText(
      "Source location (required)",
    );
    await expect(page.locator('label[for="transfer-destination"]')).toHaveText(
      "Destination location (required)",
    );
    await expect(page.locator('label[for="transfer-reason"]')).toHaveText(
      "Reason (required, 10–500 characters)",
    );
    await expect(form).toContainText("cannot be undone");
    await expect(form).toContainText("stays in transit until the destination");
    await expect(form).toContainText("cancelled before receipt");
    await expect(form).toContainText(
      "After receipt, corrections use an adjustment or a transfer back.",
    );

    // Source-first initial focus; material scan is not auto-focused.
    await expect(page.locator("#transfer-source")).toBeFocused();
    const order = await form.evaluate((node) => {
      const ids = [
        "transfer-source",
        "transfer-source-search",
        "transfer-destination",
        "transfer-destination-search",
        "transfer-material-search",
      ];
      const elements = Array.from(
        node.querySelectorAll("input, select, textarea, button, a"),
      );
      return ids.map((id) => {
        const element = document.getElementById(id);
        return element ? elements.indexOf(element) : -1;
      });
    });
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));

    // Location pickers report status, filter case-insensitively by code/name/
    // kind, and keep a selected location selectable after a no-match search.
    await expect(page.locator("#transfer-source-search-status")).toHaveText(
      "Showing all 1 source locations.",
    );
    await expect(page.locator("#transfer-destination-search-status")).toHaveText(
      "Showing all 1 destination locations.",
    );
    await expect(
      page.locator("#transfer-source option", {
        hasText: "Central store · Central store (stores)",
      }),
    ).toHaveCount(1);

    const sourceSearch = page.locator("#transfer-source-search");
    await expect(sourceSearch).toHaveAttribute(
      "aria-label",
      "Search source locations by code, name, kind, owner or warehouse",
    );
    await expect(sourceSearch).toHaveAttribute(
      "aria-controls",
      "transfer-source",
    );
    await expect(sourceSearch).toHaveAttribute(
      "aria-describedby",
      "transfer-source-search-status",
    );

    await sourceSearch.fill("CENTRAL");
    await expect(page.locator("#transfer-source-search-status")).toHaveText(
      "Showing 1 of 1 source locations.",
    );
    await sourceSearch.fill("stores");
    await expect(page.locator("#transfer-source-search-status")).toHaveText(
      "Showing 1 of 1 source locations.",
    );

    await sourceSearch.fill("");
    await page.locator("#transfer-source").selectOption({ index: 1 });
    const selectedSource = await page.locator("#transfer-source").inputValue();
    await sourceSearch.fill("zzz");
    await expect(page.locator("#transfer-source-search-status")).toHaveText(
      'No locations match "zzz". Selected location kept.',
    );
    const keptOptions = await page
      .locator("#transfer-source option")
      .evaluateAll((options) =>
        options.map((option) => ({
          value: (option as HTMLOptionElement).value,
          text: option.textContent?.trim(),
        })),
      );
    expect(keptOptions.some((option) => option.value === selectedSource)).toBe(
      true,
    );
    await expect(page.locator("#transfer-source")).toHaveValue(selectedSource);
    // Searching source does not cross-filter destination.
    await expect(page.locator("#transfer-destination-search-status")).toHaveText(
      "Showing all 1 destination locations.",
    );
    await sourceSearch.fill("");
    await expect(page.locator("#transfer-material-search")).not.toBeFocused();

    // Material search is explicit: results appear first, line is added on click.
    const materialSearch = page.locator("#transfer-material-search");
    await expect(materialSearch).toHaveAttribute(
      "aria-label",
      "Scan barcode or search material by code, name or part number",
    );
    await materialSearch.fill("ZZZ-NOPE");
    await page.getByRole("button", { name: "Add scanned line" }).click();
    await expect(page.getByText(/No active material matches "ZZZ-NOPE"/)).toBeVisible();
    await expect(page.locator(".transfer-line-card")).toHaveCount(0);

    await materialSearch.fill("fuse");
    await page.getByRole("button", { name: "Search materials" }).click();
    const results = page.locator(
      '.transfer-material-result-list[aria-label="Material search results"]',
    );
    await expect(results.locator("button")).toHaveCount(1);
    await expect(results).toContainText("MAT-DEMO-001 · X-ray tube fuse 5A");
    await expect(page.locator(".transfer-line-card")).toHaveCount(0);
    await results.locator("button").first().click();
    await expect(page.locator(".transfer-line-card")).toHaveCount(1);
    await expect(page.locator(".transfer-line-card")).toContainText(
      "MAT-DEMO-001 · X-ray tube fuse 5A",
    );
    await expect(page.locator("#transfer-line-0-qty")).toHaveValue("1");
    await expect(
      page.locator('[aria-label="Remove line 1: MAT-DEMO-001"]'),
    ).toBeVisible();

    // Replace the demo line with a material that has available stock at the
    // selected source (the local DB may have pending proposals consuming the
    // fuse quantity). This keeps the line unblocked so dispatch opens local
    // validation for destination + reason instead of being disabled.
    await page.locator('[aria-label="Remove line 1: MAT-DEMO-001"]').click();
    await expect(page.locator(".transfer-line-card")).toHaveCount(0);
    const sourceId = await page.locator("#transfer-source").inputValue();
    const materials = await apiItems<{
      id: string;
      code: string;
      name: string;
      active: boolean;
    }>(page, "/v1/materials?limit=200");
    let transferable: { id: string; code: string; name: string } | null = null;
    for (const material of materials.filter((item) => item.active)) {
      const availability = await apiItems<{
        location_id: string;
        available: number;
        new_quantity?: number | null;
        used_collected_quantity?: number | null;
      }>(
        page,
        `/v1/inventory/availability?material_id=${material.id}&limit=200&include_inactive=true`,
      );
      const row = availability.find(
        (item) =>
          item.location_id === sourceId &&
          Number(item.available) >= 1 &&
          Number(item.new_quantity ?? 0) >= 1,
      );
      if (row) {
        transferable = material;
        break;
      }
    }
    expect(
      transferable,
      "at least one active material has available new stock at the source",
    ).toBeTruthy();
    await materialSearch.fill(transferable!.code);
    await page.getByRole("button", { name: "Search materials" }).click();
    const transferableResult = results.locator("button", {
      hasText: transferable!.code,
    });
    await expect(transferableResult).toHaveCount(1);
    await transferableResult.click();
    await expect(page.locator(".transfer-line-card")).toHaveCount(1);
    const dispatch = page.locator(".transfer-wizard-actions button");
    await expect(dispatch).toBeEnabled();

    // Inline validation summary is focusable, lists fields and moves focus.
    await dispatch.click();
    const summary = page.locator(
      '.transfer-error-summary[aria-label="Validation errors"]',
    );
    await expect(summary).toBeVisible();
    await expect(summary).toHaveAttribute("role", "alert");
    await expect(summary).toBeFocused();
    await expect(summary).toContainText("Fix 2 highlighted fields:");
    await expect(summary).toContainText("Destination location:");
    await expect(summary).toContainText("Reason must be at least 10 characters.");
    expect(
      await page.locator("dialog.confirm-dialog").evaluate((node) => {
        return (node as HTMLDialogElement).open;
      }),
    ).toBe(false);
    await expect(page.locator("#transfer-destination")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.locator("#transfer-destination")).toHaveAttribute(
      "aria-describedby",
      "transfer-destination-error",
    );
    await expect(page.locator("#transfer-reason")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.locator("#transfer-reason")).toHaveAttribute(
      "aria-describedby",
      /transfer-reason-error$/,
    );
    await summary.locator("button").first().click();
    await expect(page.locator("#transfer-destination")).toBeFocused();

    // Confirm dialog markup remains present and labelled; opening it needs a
    // second active location (the seed has only Central store).
    const dialog = page.locator("dialog.confirm-dialog");
    await expect(dialog).toHaveAttribute(
      "aria-labelledby",
      "transfer-dispatch-confirm-title",
    );
    await expect(dialog.locator("h2")).toHaveText("Confirm transfer dispatch");
    // A closed <dialog> hides its descendants from the accessibility tree, so
    // assert the labelled button markup is attached in the DOM.
    await expect(
      dialog.locator("button", { hasText: /^Confirm dispatch$/ }),
    ).toHaveCount(1);
    await expect(dialog.locator("button", { hasText: /^Cancel$/ })).toHaveCount(1);

    const callout = page.locator(".callout", { hasText: "Dispatch summary" });
    await expect(callout).toHaveAttribute("role", "status");
    await expect(callout).toContainText("cannot be undone");
    await expect(callout).toContainText("stays in transit until the destination");
    await expect(callout).toContainText("cancelled before receipt");
    await expect(callout).toContainText("After receipt, corrections use an adjustment");
  });

  test("[IU-029] transfer action bar is sticky at <=1100px and pages fit 390/768/1440px", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");

    for (const width of [390, 768, 1100, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/inventory/transfers/new");
      await expect(page.locator("h1")).toHaveText("New stock transfer");
      await expectNoHorizontalOverflow(page);

      const barStyle = await page
        .locator(".transfer-wizard-actions")
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return {
            position: style.position,
            backgroundColor: style.backgroundColor,
            borderTopWidth: style.borderTopWidth,
            paddingBottom: Number.parseFloat(style.paddingBottom),
          };
        });
      if (width <= 1100) {
        expect(barStyle, `action bar at ${width}px`).toMatchObject({
          position: "sticky",
          borderTopWidth: "1px",
        });
        expect(barStyle.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
        expect(barStyle.paddingBottom).toBeGreaterThanOrEqual(10);
      } else {
        expect(barStyle.position).toBe("static");
      }
      await expect(page.locator(".transfer-steps li")).toHaveCount(3);
      await expect(page.locator("#transfer-source")).toBeVisible();

      if (width !== 1100) {
        const violations = await seriousAxeViolations(page);
        expect(
          violations,
          `transfer axe at ${width}px: ${JSON.stringify(violations)}`,
        ).toEqual([]);
      }
    }
  });

  test("[IU-053] receipts records search label/placeholder names widened fields and forwards filter_q", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await openAs(page, "inventory_user", "/inventory/receipts");

    await expect(page.locator(".empty")).toContainText("No supplier receipts yet");
    await expect(
      page.locator('label[for="filter-reference"]'),
    ).toHaveText(
      "Search records (supplier, GRN, invoice or material code)",
    );
    const filterInput = page.locator('#filter-reference[name="filter_q"]');
    await expect(filterInput).toHaveAttribute(
      "placeholder",
      "Search supplier, GRN line, invoice or material code",
    );

    await filterInput.fill("ZZZ-NO-MATCH");
    await page.getByRole("button", { name: "Filter receipts" }).click();
    await expect(page).toHaveURL(/filter_q=ZZZ-NO-MATCH/);
    await page.locator("#main-content").waitFor({ state: "visible" });

    await expect(page.locator("#filter-reference")).toHaveValue("ZZZ-NO-MATCH");
    await expect(page.locator(".empty")).toContainText(
      "No receipts match these filters",
    );
    await expect(page.locator(".empty")).toContainText(
      "Widen the filters to see more supplier receipts.",
    );
  });

  test("[IU-054] inventory user sees receipt steps, grouped fieldsets, reference hint and hidden cost", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await openAs(page, "inventory_user", "/inventory/receipts");

    await expect(page.locator("h1")).toHaveText("Supplier receipts");
    await expect(page.locator(".page-head")).toContainText(
      "Record stock received from a supplier against a GRN or invoice. Posts to stock immediately — no approval or sales order needed.",
    );
    const steps = page.locator('ol.receipt-steps[aria-label="Receipt steps"]');
    await expect(steps.locator("li")).toHaveText([
      "1. Find material",
      "2. Supplier + GRN/invoice",
      "3. Check impact & save",
    ]);

    const picker = page.locator(
      '.receipt-picker[role="table"][aria-label="Active materials available for supplier receipts"]',
    );
    await expect(picker).toBeVisible();
    const activeMaterials = await apiItems<{ active: boolean }>(
      page,
      "/v1/materials?limit=200",
    );
    const activeCount = activeMaterials.filter(
      (material) => material.active,
    ).length;
    expect(activeCount).toBeGreaterThan(0);
    await expect(picker.locator(".ledger-row")).toHaveCount(activeCount);
    await picker.locator("a.receipt-row-link").first().click();
    await expect(page).toHaveURL(/material_id=/);
    await page.locator("#main-content").waitFor({ state: "visible" });

    await expect(page.locator(".panel-title", { hasText: "Record a receipt" })).toBeVisible();
    const form = page.locator("form.receipt-form");
    await expect(form).toBeVisible();
    const legends = await form
      .locator("fieldset.receipt-form-section > legend")
      .allTextContents();
    expect(legends).toEqual([
      "Material & location",
      "Quantity",
      "Supplier & document reference",
      "Optional",
    ]);

    await expect(
      form.locator(
        'fieldset:has(legend:text-is("Material & location")) #receipt-location',
      ),
    ).toBeVisible();
    await expect(
      form.locator('fieldset:has(legend:text-is("Quantity")) #receipt-quantity'),
    ).toBeVisible();
    const supplierFieldset = form.locator(
      'fieldset:has(legend:text-is("Supplier & document reference"))',
    );
    await expect(supplierFieldset.locator("#receipt-supplier")).toBeVisible();
    await expect(supplierFieldset.locator("#receipt-grn")).toBeVisible();
    await expect(supplierFieldset.locator("#receipt-invoice")).toBeVisible();
    await expect(supplierFieldset.locator("#receipt-ref-hint")).toHaveText(
      "Enter a GRN or invoice reference — at least one is required.",
    );
    await expect(
      form.locator('fieldset:has(legend:text-is("Optional")) #receipt-note'),
    ).toBeVisible();

    await expect(page.locator('label[for="receipt-location"]')).toContainText(
      "Stock location (required)",
    );
    await expect(page.locator('label[for="receipt-supplier"]')).toHaveText(
      "Supplier name (required)",
    );
    await expect(page.locator('label[for="receipt-grn"]')).toHaveText(
      "GRN reference (one of GRN or invoice required)",
    );
    await expect(page.locator('label[for="receipt-invoice"]')).toHaveText(
      "Invoice reference (one of GRN or invoice required)",
    );

    await expect(page.locator("#receipt-cost")).toHaveCount(0);
    await expect(form.locator('input[name="includeCost"]')).toHaveValue("0");
    await expect(
      page.getByText(
        "Received cost is hidden for your role; valuation uses the material standard cost unless an authorised cost role enters a receipt cost.",
      ),
    ).toBeVisible();
    await expect(form.getByRole("button", { name: "Save receipt" })).toBeVisible();
    await expect(
      form.getByRole("button", { name: "Save & add another" }),
    ).toBeVisible();

    const actionsStyle = await form
      .locator(".decision-actions")
      .evaluate((node) => getComputedStyle(node).position);
    expect(actionsStyle).toBe("sticky");
  });

  test("[IU-054][MDA-179] master_data_admin sees the tailored read-only receipts page", async ({
    page,
  }) => {
    skipIfRoleUnavailable("master_data_admin");
    await openAs(page, "master_data_admin", "/inventory/receipts");

    await expect(page.locator("h1")).toHaveText("Supplier receipts");
    await expect(page.locator(".page-head")).toContainText(
      "Review recorded supplier receipts and cost/valuation fields. Only an inventory user or system admin can post a new receipt.",
    );
    await expect(page.locator(".receipt-steps")).toHaveCount(0);
    await expect(page.locator("form.receipt-form")).toHaveCount(0);
    await expect(page.locator(".receipt-picker")).toHaveCount(0);

    const callout = page.locator(".callout", {
      hasText: "Read-only receipts list",
    });
    await expect(callout).toBeVisible();
    await expect(callout).toContainText("cost/valuation fields");
    await expect(callout).toContainText("cannot record new receipts");
    await expect(callout).toContainText(
      "Only a system admin can both post a receipt and enter a received cost price",
    );
    await expect(
      page.locator(".panel-title", { hasText: "Recorded receipts" }),
    ).toBeVisible();
    await expect(page.locator(".empty")).toContainText("No supplier receipts yet");
    await expect(
      page.locator('label[for="filter-reference"]'),
    ).toBeVisible();
  });

  test("[IU-054][MDA-179] system_admin receipts form shows cost field and Enter advances focus", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await openAs(page, "system_admin", "/inventory/receipts");

    await expect(page.locator(".receipt-steps li")).toHaveCount(3);
    await page.locator(".receipt-picker a.receipt-row-link").first().click();
    await expect(page).toHaveURL(/material_id=/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    const form = page.locator("form.receipt-form");
    await expect(form).toBeVisible();
    await expect(form.locator('input[name="includeCost"]')).toHaveValue("1");
    await expect(page.locator("#receipt-cost")).toBeVisible();
    await expect(page.locator('label[for="receipt-cost"]')).toHaveText(
      "Received cost price (₹, optional)",
    );
    await expect(page.locator("#receipt-cost-hint")).toHaveText(
      "Leave blank to snapshot the material standard cost for valuation.",
    );
    await expect(
      page.getByText("Received cost is hidden for your role", { exact: false }),
    ).toHaveCount(0);

    // Enter in a form control advances to the next control instead of posting.
    await page.locator("#receipt-supplier").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#receipt-grn")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#receipt-invoice")).toBeFocused();

    // Keyboard shortcut submission with empty required fields is safely
    // blocked by native validation; nothing is posted in this verification.
    const urlBefore = page.url();
    await page.locator("#receipt-supplier").focus();
    await page.keyboard.press("Control+Enter");
    await expect(page).toHaveURL(urlBefore);
    await expect(page.locator(".banner-ok")).toHaveCount(0);
  });

  test("[IU-054] reporting_manager is denied at the receipts page gate (role-matrix discrepancy recorded)", async ({
    page,
  }) => {
    skipIfRoleUnavailable("reporting_manager");
    await openAs(page, "reporting_manager", "/inventory/receipts");
    await expect(page).toHaveURL(/\/no-access\?required=/);
    await expect(page.locator("h1")).toHaveText("No access to this page");
  });

  test("[IU-053][IU-054][MDA-179] receipts list/form and read-only layout fit 390/768/1440px with no serious axe issues", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");

    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/inventory/receipts");
      await expectNoHorizontalOverflow(page);
      await expect(page.locator(".receipt-steps")).toBeVisible();
      const listAxe = await seriousAxeViolations(page);
      expect(
        listAxe,
        `receipts list axe at ${width}px: ${JSON.stringify(listAxe)}`,
      ).toEqual([]);

      await page.locator(".receipt-picker a.receipt-row-link").first().click();
      await expect(page).toHaveURL(/material_id=/);
      await page.locator("#main-content").waitFor({ state: "visible" });
      await expect(page.locator("form.receipt-form")).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expect(page.locator("form.receipt-form fieldset")).toHaveCount(4);
      const formAxe = await seriousAxeViolations(page);
      expect(
        formAxe,
        `receipts form axe at ${width}px: ${JSON.stringify(formAxe)}`,
      ).toEqual([]);
    }
  });

  test("[MDA-148] inventory_user sees sale pricing read-only and no cost or valuation", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await openAs(page, "inventory_user", "/inventory/materials");

    const firstCard = page.locator(".material-card").first();
    await expect(firstCard).toContainText("Non-chargeable · ₹0.00 · GST");
    await expect(firstCard).not.toContainText("Cost not set");
    await expect(firstCard).not.toContainText("Valuation unavailable");
    await expect(firstCard).not.toContainText("Stock valuation");

    await firstCard.locator("a.table-title").click();
    await expect(page).toHaveURL(/\/inventory\/materials\/[0-9a-f-]+$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    const pricing = page.locator(".panel", { hasText: "Pricing & tax" });
    await expect(pricing).toContainText("Non-chargeable");
    await expect(pricing).toContainText("Sale price");
    await expect(pricing).toContainText("₹0.00");
    await expect(pricing).toContainText("GST rate");
    await expect(pricing).toContainText("HSN/SAC");
    await expect(pricing).not.toContainText("Cost price");
    await expect(pricing).not.toContainText("Stock valuation");
    await expect(page.getByText("Commercial pricing is hidden for your role.")).toHaveCount(0);

    await page.locator('a[href$="/edit"]').first().click();
    await expect(page).toHaveURL(/\/edit$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(
      page.locator("h3.form-section-title", { hasText: "Pricing & tax" }),
    ).toBeVisible();
    await expect(page.locator('input[id$="-sale_price"]')).toBeDisabled();
    await expect(page.locator('input[id$="-gst_rate_percent"]')).toBeDisabled();
    await expect(page.locator('input[id$="-hsn_sac"]')).toBeDisabled();
    await expect(page.locator('input[id$="-chargeable"]')).toBeDisabled();
    await expect(page.locator('input[id$="-cost_price"]')).toHaveCount(0);
    await expect(page.locator('label[for$="-sale_price"]')).toContainText(
      "· Locked",
    );
    await expect(
      page.getByText(
        "Only master-data or system admins can edit commercial pricing. Your role can update stock fields.",
      ),
    ).toBeVisible();
    await expect(page.locator('input[id$="-name"]')).toBeEnabled();
  });

  test("[MDA-148] master_data_admin sees cost/valuation and can edit commercial pricing", async ({
    page,
  }) => {
    skipIfRoleUnavailable("master_data_admin");
    await openAs(page, "master_data_admin", "/inventory/materials");

    const firstCard = page.locator(".material-card").first();
    await expect(firstCard).toContainText(
      "Cost not set · Valuation unavailable — set cost price",
    );
    await expect(firstCard).toContainText("Non-chargeable · ₹0.00 · GST");

    await firstCard.locator("a.table-title").click();
    await expect(page).toHaveURL(/\/inventory\/materials\/[0-9a-f-]+$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    const pricing = page.locator(".panel", { hasText: "Pricing & tax" });
    await expect(pricing).toContainText("Sale price");
    await expect(pricing).toContainText("Cost price");
    await expect(pricing).toContainText("Not set");
    await expect(pricing).toContainText("Stock valuation");
    await expect(pricing).toContainText("Valuation unavailable — set cost price");
    await expect(page.getByText("Commercial pricing is hidden for your role.")).toHaveCount(0);

    await page.locator('a[href$="/edit"]').first().click();
    await expect(page).toHaveURL(/\/edit$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator('input[id$="-chargeable"]')).toBeEnabled();
    await expect(page.locator('input[id$="-sale_price"]')).toBeEnabled();
    await expect(page.locator('input[id$="-gst_rate_percent"]')).toBeEnabled();
    await expect(page.locator('input[id$="-hsn_sac"]')).toBeEnabled();
    await expect(page.locator('input[id$="-cost_price"]')).toBeEnabled();
    await expect(page.locator('label[for$="-sale_price"]')).not.toContainText(
      "· Locked",
    );
    await expect(
      page.getByText("Only master-data or system admins can edit commercial pricing."),
    ).toHaveCount(0);
  });

  test("[MDA-148] field_visitor and website_admin have no inventory/material nav links and are denied routes", async ({
    page,
  }) => {
    for (const role of ["field_visitor", "website_admin"] as const) {
      skipIfRoleUnavailable(role);
      await applyRoleContext(page, role);
      await visit(page, "/notifications");
      for (const href of [
        "/inventory",
        "/inventory/materials",
        "/centres",
        "/reports",
      ]) {
        await expect(
          page.locator(`nav.nav a[href="${href}"]`),
          `${role} nav ${href}`,
        ).toHaveCount(0);
      }
      await visit(page, "/inventory/materials");
      await expect(page, `${role} materials route`).toHaveURL(
        /\/no-access\?required=/,
      );
      await visit(page, "/inventory");
      await expect(page, `${role} inventory route`).toHaveURL(
        /\/no-access\?required=/,
      );
    }
  });

  test("[MDA-148] materials list/detail/edit fit 390/768/1440px with no serious axe issues", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");

    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/inventory/materials");
      await expectNoHorizontalOverflow(page);
      await expect(page.locator(".material-card").first()).toBeVisible();
      const listAxe = await seriousAxeViolations(page);
      expect(
        listAxe,
        `materials list axe at ${width}px: ${JSON.stringify(listAxe)}`,
      ).toEqual([]);

      await page.locator(".material-card a.table-title").first().click();
      await expect(page).toHaveURL(/\/inventory\/materials\/[0-9a-f-]+$/);
      await page.locator("#main-content").waitFor({ state: "visible" });
      await expectNoHorizontalOverflow(page);
      await expect(
        page.locator(".panel", { hasText: "Pricing & tax" }),
      ).toBeVisible();

      await page.locator('a[href$="/edit"]').first().click();
      await expect(page).toHaveURL(/\/edit$/);
      await page.locator("#main-content").waitFor({ state: "visible" });
      await expectNoHorizontalOverflow(page);
      await expect(
        page.locator("form").filter({ hasText: "Stock rules" }),
      ).toBeVisible();
      const editAxe = await seriousAxeViolations(page);
      expect(
        editAxe,
        `material edit axe at ${width}px: ${JSON.stringify(editAxe)}`,
      ).toEqual([]);
    }
  });
});
