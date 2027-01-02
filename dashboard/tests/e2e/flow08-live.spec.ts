import path from "node:path";

import { expect, test } from "playwright/test";

import {
  applyRoleContext,
  expectNoHorizontalOverflow,
  seriousAxeViolations,
  skipIfRoleUnavailable,
  visit,
  type QaRole,
} from "./helpers/qa-auth";

/**
 * Flow 08 live row verification: set FLOW08_ROW, FLOW08_ROUTE, FLOW08_ROLE,
 * and optional FLOW08_EXPECTS (||-separated copy) / FLOW08_SLUG when invoking
 * via tracker.py run. Captures 375/768/1440 screenshots and runs axe.
 */
const row = process.env.FLOW08_ROW ?? "unknown";
const route = process.env.FLOW08_ROUTE ?? "/admin/service-types";
const role = (process.env.FLOW08_ROLE ?? "master_data_admin") as QaRole;
const expects = (process.env.FLOW08_EXPECTS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const slug = process.env.FLOW08_SLUG ?? "page";
const query = process.env.FLOW08_QUERY ?? "";
const absentSelectors = (process.env.FLOW08_ABSENT_SELECTORS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const shotDir = path.resolve(
  process.cwd(),
  "../docs/flows/flow-08/evidence/screenshots",
);

test(`Flow 08 row ${row} live check ${slug}`, async ({ page }) => {
  test.skip(
    !expects.length && route === "",
    "No route configured for live row check.",
  );
  skipIfRoleUnavailable(role);
  await applyRoleContext(page, role);

  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await visit(page, `${route}${query}`);

    const main = page.locator("#main-content");
    await expect(main).toBeVisible();
    for (const text of expects) {
      await expect(main).toContainText(text);
    }
    for (const selector of absentSelectors) {
      await expect(page.locator(selector)).toHaveCount(0);
    }
    await expectNoHorizontalOverflow(page);
    const violations = await seriousAxeViolations(page);
    expect(
      violations,
      `flow-08 row ${row} ${route} ${width}px axe: ${JSON.stringify(violations)}`,
    ).toEqual([]);
    await page.screenshot({
      path: path.join(shotDir, `row-${row}-${slug}-${width}.png`),
      fullPage: true,
    });
  }
});
