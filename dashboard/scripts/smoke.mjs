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

  let approvedCentreName = null;
  const createRow = page
    .locator('a.queue-row[href*="/queue/"]')
    .filter({ has: page.locator(".kind-create") })
    .first();
  const row =
    (await createRow.count()) > 0
      ? createRow
      : page.locator('a.queue-row[href*="/queue/"]').first();

  if ((await row.count()) > 0) {
    approvedCentreName = (await row.locator(".queue-title").innerText()).trim();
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
    console.log(
      "decision:",
      (await page.locator(".banner-ok").innerText()).trim(),
    );
    await page.screenshot({
      path: path.join(SHOTS, "queue-after.png"),
      fullPage: true,
    });
  } else {
    console.log("queue: no pending centre proposal; skipping decision");
  }

  await page.goto(`${BASE_URL}/centres`, { waitUntil: "networkidle" });
  const centres = await page.locator("body").innerText();
  if (approvedCentreName && !centres.includes(approvedCentreName)) {
    throw new Error(
      `The approved centre "${approvedCentreName}" is not visible in the centre master.`,
    );
  }
  await page.screenshot({
    path: path.join(SHOTS, "centres.png"),
    fullPage: true,
  });
  console.log(
    approvedCentreName
      ? "centres: approved record visible"
      : "centres: page rendered",
  );

  await page.goto(`${BASE_URL}/tickets?status=all`, {
    waitUntil: "networkidle",
  });
  await page.screenshot({
    path: path.join(SHOTS, "tickets.png"),
    fullPage: true,
  });
  const ticketRow = page.locator('a.queue-row[href*="/tickets/"]').first();
  if ((await ticketRow.count()) === 0) {
    throw new Error("No tickets are visible in the ticket queue.");
  }
  const ticketCode = (await ticketRow.locator(".ticket-code").innerText()).trim();
  await ticketRow.click();
  await page.waitForURL("**/tickets/**");
  await page.waitForLoadState("networkidle");
  await page.screenshot({
    path: path.join(SHOTS, "ticket-detail.png"),
    fullPage: true,
  });
  const ticketHeading = (await page.locator("h1").innerText()).trim();
  if (!ticketHeading.includes(ticketCode)) {
    throw new Error(
      `The ticket detail "${ticketHeading}" does not match "${ticketCode}".`,
    );
  }
  console.log("ticket:", ticketHeading);

  await page.goto(`${BASE_URL}/tickets?status=pending_approval`, {
    waitUntil: "networkidle",
  });
  const pendingTicket = page
    .locator('a.queue-row[href*="/tickets/"]')
    .first();
  if ((await pendingTicket.count()) > 0) {
    const pendingCode = (
      await pendingTicket.locator(".ticket-code").innerText()
    ).trim();
    await pendingTicket.click();
    await page.waitForURL("**/tickets/**");
    await page.waitForLoadState("networkidle");
    await page.fill(
      'textarea[name="comment"]',
      "Approved from the operations console.",
    );
    await page
      .getByRole("button", { name: "Approve visit", exact: true })
      .click();
    await page.waitForURL("**/tickets?decided=approve");
    console.log(
      "ticket decision:",
      pendingCode,
      (await page.locator(".banner-ok").innerText()).trim(),
    );
    await page.screenshot({
      path: path.join(SHOTS, "tickets-after.png"),
      fullPage: true,
    });
  } else {
    console.log("tickets: no pending ticket; skipping decision");
  }

  await page.goto(`${BASE_URL}/inventory`, { waitUntil: "networkidle" });
  await page.screenshot({
    path: path.join(SHOTS, "inventory.png"),
    fullPage: true,
  });
  console.log("inventory:", (await page.locator("h1").innerText()).trim());
  const pendingMaterial = page
    .locator('a.queue-row[href*="/inventory/"]')
    .first();
  if ((await pendingMaterial.count()) > 0) {
    await pendingMaterial.click();
    await page.waitForURL("**/inventory/**");
    await page.waitForLoadState("networkidle");
    await page.fill(
      'textarea[name="comment"]',
      "Checked the material slip against the movement.",
    );
    await page
      .getByRole("button", { name: "Approve movement", exact: true })
      .click();
    await page.waitForURL("**/inventory?decided=approve");
    console.log(
      "material decision:",
      (await page.locator(".banner-ok").innerText()).trim(),
    );
    await page.screenshot({
      path: path.join(SHOTS, "inventory-after.png"),
      fullPage: true,
    });
  } else {
    console.log("inventory: no pending material; skipping decision");
  }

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
