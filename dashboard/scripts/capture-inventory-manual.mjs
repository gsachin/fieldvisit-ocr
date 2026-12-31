import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3000";
const SHOTS = path.resolve("..", "Testing_doc_manual", "inventory_screenshots");
await mkdir(SHOTS, { recursive: true });

const INV_PHONE = "+447700900004";
const INV_PASSWORD = "InventoryDevPassw0rd!";
const ADMIN_PHONE = "+919812345678";
const ADMIN_PASSWORD = "LocalDevPassw0rd!";
const MDA_PHONE = "+447700900003";
const MDA_PASSWORD = "MasterDataDevPassw0rd!";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));

async function shot(name, fullPage = true) {
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(SHOTS, name), fullPage });
  console.log("shot", name, await page.locator("h1").first().textContent().catch(() => ""));
}

async function login(phone, password) {
  await context.clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill('input[name="phone"]', phone);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForLoadState("networkidle");
}

async function logout() {
  await context.clearCookies();
}

// 1. login page
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await shot("01-login.png");

// 2. baseline inventory pages as inventory_user
await login(INV_PHONE, INV_PASSWORD);
await page.goto(`${BASE}/inventory`, { waitUntil: "networkidle" });
await shot("02-inventory-dashboard.png");

await page.goto(`${BASE}/inventory/materials`, { waitUntil: "networkidle" });
await shot("03-materials-list.png");

await page.goto(`${BASE}/inventory/materials/new`, { waitUntil: "networkidle" });
await shot("04-new-material-form.png");

await page.goto(`${BASE}/inventory/locations`, { waitUntil: "networkidle" });
await shot("05-stock-locations.png");

await page.goto(`${BASE}/inventory/receipts`, { waitUntil: "networkidle" });
await shot("06-receipts-empty.png");

await page.goto(`${BASE}/inventory/transfers`, { waitUntil: "networkidle" });
await shot("07-transfers-empty.png");

await page.goto(`${BASE}/inventory/transfers/new`, { waitUntil: "networkidle" });
await shot("08-new-transfer-form.png");

await page.goto(`${BASE}/inventory/holds`, { waitUntil: "networkidle" });
await shot("09-stock-holds.png");

await page.goto(`${BASE}/inventory/cycle-counts`, { waitUntil: "networkidle" });
await shot("10-cycle-counts-list.png");

await page.goto(`${BASE}/inventory/cycle-counts/new`, { waitUntil: "networkidle" });
await shot("11-new-cycle-count-form.png");

await browser.close();
console.log("DONE baseline screenshots");
