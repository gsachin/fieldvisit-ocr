import { expect, test } from "playwright/test";

import {
  applyRoleContext,
  expectNoHorizontalOverflow,
  seriousAxeViolations,
  skipIfRoleUnavailable,
  visit,
} from "./helpers/qa-auth";

/**
 * Flow 03 row 10: shared top bar with role-safe breadcrumbs, notification bell
 * and user menu (single sign-out). Live page checks at 375/768/1440 with axe.
 */
test.describe("Flow 03 row 10 top bar and breadcrumbs", () => {
  test("renders role-safe breadcrumbs, bell and user menu with axe-clean states", async ({
    page,
  }) => {
    skipIfRoleUnavailable("reporting_manager");
    await applyRoleContext(page, "reporting_manager");

    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/queue");

      const topbar = page.locator("header.topbar");
      await expect(topbar).toHaveCount(1);
      const crumb = topbar.locator('nav[aria-label="Breadcrumb"]');
      await expect(crumb.locator('a[href="/"]')).toHaveText("Home");
      await expect(crumb.locator('[aria-current="page"]')).toHaveText(
        "Centre approvals",
      );
      await expect(
        topbar.locator('a[href="/notifications"]'),
      ).toHaveAttribute("aria-label", /^Notifications(, \d+ unread notifications?)?$/);

      const summary = page.locator(".queue-priority-summary");
      await expect(summary).toHaveCount(1);
      await expect(summary.locator(".priority-summary-card")).toHaveCount(2);
      await expect(summary).toContainText("Pending approvals");
      await expect(summary).toContainText("Returned awaiting new submission");
      await expect(summary).not.toContainText("Oldest waiting");
      await expect(summary).not.toContainText("possible duplicate");

      const menu = topbar.locator("details.topbar-user");
      await menu.locator("summary").click();
      await expect(menu).toHaveAttribute("open", "");
      await expect(menu.locator(".topbar-user-name")).toHaveText(/.+/);
      await expect(menu.locator(".topbar-user-roles")).toContainText(
        "Reporting manager",
      );
      await expect(menu.locator("button.logout")).toHaveText("Sign out");
      await expectNoHorizontalOverflow(page);

      const violations = await seriousAxeViolations(page);
      expect(
        violations,
        `reporting_manager /queue ${width}px axe: ${JSON.stringify(violations)}`,
      ).toEqual([]);
      await menu.locator("summary").click();
    }
  });

  test("shows the error banner state with the top bar and no axe violations", async ({
    page,
  }) => {
    skipIfRoleUnavailable("reporting_manager");
    await applyRoleContext(page, "reporting_manager");
    await page.setViewportSize({ width: 768, height: 900 });
    await visit(page, "/queue?error=The%20approval%20queue%20could%20not%20load.");

    await expect(page.locator('header.topbar nav[aria-label="Breadcrumb"]')).toContainText(
      "Centre approvals",
    );
    await expect(page.locator('.banner-error[role="alert"]')).toContainText(
      "The approval queue could not load.",
    );
    const violations = await seriousAxeViolations(page);
    expect(violations).toEqual([]);
  });

  test("keeps the top bar on detail routes without duplicating page breadcrumbs", async ({
    page,
  }) => {
    skipIfRoleUnavailable("reporting_manager");
    await applyRoleContext(page, "reporting_manager");
    await page.setViewportSize({ width: 1440, height: 900 });
    await visit(page, "/tickets");

    await expect(page.locator("header.topbar")).toHaveCount(1);
    await expect(
      page.locator('header.topbar nav[aria-label="Breadcrumb"]'),
    ).toContainText("Service tickets");
    await expect(page.locator(".topbar-user summary")).toHaveCount(1);
  });
});
