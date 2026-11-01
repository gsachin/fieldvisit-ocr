import { mkdir } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const PHONE = process.env.PHONE;
const PASSWORD = process.env.PASSWORD;
if (!PHONE || !PASSWORD) {
  console.error("Set PHONE and PASSWORD for the dashboard test account.");
  process.exit(2);
}
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SHOTS = process.env.SHOT_DIR ?? "screenshots";

await mkdir(SHOTS, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
});
const consoleErrors = [];
const failedResponses = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400) {
    failedResponses.push(`${response.status()} ${response.url()}`);
  }
});

try {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.fill('input[name="phone"]', PHONE);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/queue");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(SHOTS, "queue.png"), fullPage: true });
  console.log("queue:", (await page.locator("h1").innerText()).trim());

  const createRow = page
    .locator('a.queue-row[href*="/queue/"]')
    .filter({ has: page.locator(".kind-create") })
    .first();
  const row =
    (await createRow.count()) > 0
      ? createRow
      : page.locator('a.queue-row[href*="/queue/"]').first();
  const centreName = (await row.locator(".queue-title").innerText()).trim();
  await row.click();
  await page.waitForURL("**/queue/**");
  await page.waitForLoadState("networkidle");
  const evidence = page.locator(".evidence-item img");
  if ((await evidence.count()) > 0) {
    await page.waitForFunction(() => {
      const image = document.querySelector(".evidence-item img");
      return (
        image instanceof HTMLImageElement &&
        image.complete &&
        image.naturalWidth > 0
      );
    });
  }
  await page.screenshot({
    path: path.join(SHOTS, "detail.png"),
    fullPage: true,
  });
  console.log("detail:", (await page.locator("h1").innerText()).trim());

  await page.fill(
    'textarea[name="comment"]',
    "Verified against the signboard photo.",
  );
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.waitForURL("**/queue?decided=approve");
  console.log("decision:", (await page.locator(".banner-ok").innerText()).trim());
  await page.screenshot({
    path: path.join(SHOTS, "queue-after.png"),
    fullPage: true,
  });

  await page.goto(`${BASE_URL}/centres`, { waitUntil: "networkidle" });
  const centres = await page.locator("body").innerText();
  if (!centres.includes(centreName)) {
    throw new Error(
      `The approved centre "${centreName}" is not visible in the centre master.`,
    );
  }
  await page.screenshot({
    path: path.join(SHOTS, "centres.png"),
    fullPage: true,
  });
  console.log("centres: approved record visible");

  if (failedResponses.length) {
    throw new Error(`Failed responses: ${failedResponses.join(" | ")}`);
  }
  if (consoleErrors.length) {
    throw new Error(`Console errors: ${consoleErrors.join(" | ")}`);
  }
  console.log("smoke passed");
} finally {
  await browser.close();
}
