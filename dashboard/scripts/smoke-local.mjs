import { mkdir } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const PHONE = process.env.PHONE;
const PASSWORD = process.env.PASSWORD;
if (!PHONE || !PASSWORD) {
  console.error("Set PHONE and PASSWORD (the seeded local admin) before running.");
  process.exit(2);
}

const SHOTS = process.env.SHOT_DIR ?? path.resolve(process.cwd(), "..", "deploy", "local", "screenshots");
await mkdir(SHOTS, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

try {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.fill('input[name="phone"]', PHONE);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/queue", { timeout: 30_000 });
  await page.waitForLoadState("networkidle");

  const session = (await context.cookies()).find((cookie) => cookie.name === "anita_session");
  if (!session) throw new Error("Login did not set the anita_session cookie.");
  if (session.secure) {
    throw new Error(
      "The local session cookie is Secure; set SESSION_COOKIE_SECURE=false in the dev stack.",
    );
  }
  console.log("login: session cookie set (non-Secure for local HTTP)");

  const pages = [
    ["/queue", "queue"],
    ["/centres", "centres"],
    ["/tickets?status=all", "tickets"],
    ["/inventory", "inventory"],
  ];
  for (const [route, name] of pages) {
    await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
    const heading = page.locator("h1").first();
    if ((await heading.count()) === 0) {
      throw new Error(`${route} did not render an h1.`);
    }
    console.log(`${name}: ${(await heading.innerText()).trim()}`);
    await page.screenshot({
      path: path.join(SHOTS, `${name}.png`),
      fullPage: true,
    });
  }

  if (pageErrors.length > 0) {
    throw new Error(`Browser page errors:\n${pageErrors.join("\n")}`);
  }
  console.log("LOCAL DASHBOARD SMOKE PASSED");
} finally {
  await browser.close();
}
