import fs from "node:fs";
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
 * Flow 01 live row verification. Set FLOW01_ROW, FLOW01_ROUTE, FLOW01_ROLE,
 * optional FLOW01_EXPECTS (||-separated copy), FLOW01_ABSENT_SELECTORS,
 * FLOW01_SLUG, FLOW01_QUERY. Captures 375/768/1440 screenshots and runs axe.
 */
const row = process.env.FLOW01_ROW ?? "unknown";
const rawRoute = process.env.FLOW01_ROUTE ?? "/inventory";
const route = rawRoute.startsWith("/")
  ? rawRoute
  : rawRoute.includes("/")
    ? `/${rawRoute}`
    : `/inventory/${rawRoute}`;
const role = (process.env.FLOW01_ROLE ?? "inventory_user") as QaRole;
const expects = (process.env.FLOW01_EXPECTS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const absentSelectors = (process.env.FLOW01_ABSENT_SELECTORS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const slug = process.env.FLOW01_SLUG ?? "page";
const query = process.env.FLOW01_QUERY ?? "";
const selectors = (process.env.FLOW01_SELECTORS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const afterClickExpects = (process.env.FLOW01_AFTER_CLICK_EXPECTS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const afterClickSelectors = (process.env.FLOW01_AFTER_CLICK_SELECTORS ?? "")
  .split("||")
  .map((value) => value.trim())
  .filter(Boolean);
const clickSelectors = [
  process.env.FLOW01_CLICK_SELECTOR ?? "",
  ...(process.env.FLOW01_CLICK_SELECTORS ?? "").split("||"),
]
  .map((value) => value.trim())
  .filter(Boolean);
const shotDir = path.resolve(
  process.cwd(),
  "../docs/flows/flow-01/evidence/screenshots",
);

test(`Flow 01 row ${row} live check ${slug}`, async ({ page }) => {
  test.skip(
    !expects.length && route === "",
    "No route configured for live row check.",
  );
  skipIfRoleUnavailable(role);
  await applyRoleContext(page, role);
  fs.mkdirSync(shotDir, { recursive: true });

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
    for (const selector of selectors) {
      await expect(page.locator(selector).first()).toBeAttached();
    }
    const mutating =
      process.env.FLOW01_ONCE === "1" ||
      clickSelectors.some(
        (selector) =>
          selector.includes(".decision-actions .btn-primary") ||
          selector.includes(".btn-danger-solid"),
      );
    const shouldClick =
      clickSelectors.length > 0 && (!mutating || width === 375);
    if (shouldClick) {
      for (const selector of clickSelectors) {
        await page.locator(selector).first().click();
      }
    }
    if (clickSelectors.length > 0) {
      if (shouldClick) {
        for (const text of afterClickExpects) {
          await expect(main).toContainText(text);
        }
        for (const selector of afterClickSelectors) {
          await expect(page.locator(selector).first()).toBeVisible();
        }
      } else if (mutating && afterClickExpects.length > 0) {
        for (const text of afterClickExpects) {
          await expect(main).toContainText(text);
        }
      }
    }
    await expectNoHorizontalOverflow(page);
    const violations = await seriousAxeViolations(page);
    expect(
      violations,
      `flow-01 row ${row} ${route}${query} ${width}px axe: ${JSON.stringify(violations)}`,
    ).toEqual([]);
    await page.screenshot({
      path: path.join(shotDir, `row-${row}-${slug}-${width}.png`),
      fullPage: true,
    });
  }
});
