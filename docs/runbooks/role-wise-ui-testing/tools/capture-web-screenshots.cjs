/*
 * Capture role-wise dashboard screenshots for the manual testing guide.
 *
 * Run from anywhere (Node 18+):
 *   node docs/runbooks/role-wise-ui-testing/tools/capture-web-screenshots.cjs
 *
 * Requires the local stack at http://127.0.0.1:3000 (dashboard) and
 * http://127.0.0.1:18010 (backend), and dashboard/node_modules/playwright.
 * Override targets with DASHBOARD_URL / API_URL / PLAYWRIGHT_CHROME.
 */
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../../../..");
const { chromium } = require(path.join(repoRoot, "dashboard/node_modules/playwright"));

const DASHBOARD = process.env.DASHBOARD_URL || "http://127.0.0.1:3000";
const API = process.env.API_URL || "http://127.0.0.1:18010";
const OUT = path.resolve(__dirname, "../screenshots/web");
const CHROME =
  process.env.PLAYWRIGHT_CHROME ||
  "C:/Program Files/Google/Chrome/Application/chrome.exe";

const USERS = {
  field_visitor: ["+919876543210", "FieldDevPassw0rd!"],
  reporting_manager: ["+919700000001", "ManagerDevPassw0rd!"],
  master_data_admin: ["+447700900003", "MasterDataDevPassw0rd!"],
  inventory_user: ["+447700900004", "InventoryDevPassw0rd!"],
  website_admin: ["+447700900005", "WebsiteDevPassw0rd!"],
  system_admin: ["+919812345678", "LocalDevPassw0rd!"],
};

async function apiLogin(phone, password) {
  const res = await fetch(`${API}/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, password }),
  });
  if (!res.ok) throw new Error(`API login failed for ${phone}: ${res.status}`);
  return (await res.json()).access_token;
}

async function apiGet(token, p) {
  const res = await fetch(`${API}${p}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`GET ${p} failed: ${res.status}`);
  return res.json();
}

async function main() {
  const adminToken = await apiLogin(...USERS.system_admin);
  const centres = (await apiGet(adminToken, "/v1/centres?limit=200")).items;
  const centreId = centres[0].id;
  const pendingTickets = (
    await apiGet(adminToken, "/v1/tickets?status=pending_approval&limit=100")
  ).items;
  const pendingTicketId =
    pendingTickets[0]?.id || process.env.PENDING_TICKET_ID;
  const proposed = (
    await apiGet(adminToken, "/v1/inventory/transactions?status=proposed&limit=100")
  ).items;
  const proposedTxnId = proposed[0]?.id || process.env.PROPOSED_TXN_ID;
  const changeRequestId =
    process.env.CHANGE_REQUEST_ID || "0d60693d-3cc6-5011-9b03-e69b265c3a1a";

  const roles = {
    field_visitor: [{ name: "no-access", path: "/no-access" }],
    reporting_manager: [
      { name: "centre-approvals-queue", path: "/queue" },
      { name: "centre-approval-detail", path: `/queue/${changeRequestId}` },
      { name: "tickets-list", path: "/tickets" },
      { name: "ticket-decision", path: `/tickets/${pendingTicketId}` },
      { name: "commercial", path: "/commercial" },
      { name: "commercial-approvals", path: "/commercial/approvals" },
      { name: "commercial-finance-export", path: "/commercial/finance-export" },
      { name: "centres", path: "/centres" },
      { name: "centre-detail", path: `/centres/${centreId}` },
      { name: "reports-visits", path: "/reports?tab=visits" },
    ],
    master_data_admin: [
      { name: "centre-approvals-queue", path: "/queue" },
      { name: "centre-approval-detail", path: `/queue/${changeRequestId}` },
      { name: "commercial", path: "/commercial" },
      { name: "commercial-approvals", path: "/commercial/approvals" },
      { name: "commercial-finance-export", path: "/commercial/finance-export" },
      { name: "inventory", path: "/inventory" },
      { name: "inventory-movement", path: `/inventory/${proposedTxnId}` },
      { name: "inventory-holds", path: "/inventory/holds" },
      { name: "inventory-locations", path: "/inventory/locations" },
      { name: "centres", path: "/centres" },
      { name: "centre-detail", path: `/centres/${centreId}` },
      { name: "reports-visits", path: "/reports?tab=visits" },
      { name: "reports-materials", path: "/reports?tab=materials" },
      { name: "equipment-model-review", path: "/equipment/review" },
      { name: "admin-materials", path: "/admin/materials" },
      { name: "admin-models", path: "/admin/models" },
      { name: "admin-service-types", path: "/admin/service-types" },
    ],
    inventory_user: [
      { name: "inventory", path: "/inventory" },
      { name: "inventory-movement", path: `/inventory/${proposedTxnId}` },
      { name: "inventory-holds", path: "/inventory/holds" },
      { name: "inventory-locations", path: "/inventory/locations" },
      { name: "centres", path: "/centres" },
      { name: "centre-detail", path: `/centres/${centreId}` },
      { name: "reports-visits", path: "/reports?tab=visits" },
      { name: "reports-materials", path: "/reports?tab=materials" },
    ],
    website_admin: [
      { name: "centres", path: "/centres" },
      { name: "centre-detail", path: `/centres/${centreId}` },
      { name: "no-access-tickets", path: "/tickets" },
    ],
    system_admin: [
      { name: "centre-approvals-queue", path: "/queue" },
      { name: "centre-approval-detail", path: `/queue/${changeRequestId}` },
      { name: "tickets-list", path: "/tickets" },
      { name: "ticket-decision", path: `/tickets/${pendingTicketId}` },
      { name: "commercial", path: "/commercial" },
      { name: "commercial-approvals", path: "/commercial/approvals" },
      { name: "commercial-finance-export", path: "/commercial/finance-export" },
      { name: "inventory", path: "/inventory" },
      { name: "inventory-movement", path: `/inventory/${proposedTxnId}` },
      { name: "inventory-holds", path: "/inventory/holds" },
      { name: "inventory-locations", path: "/inventory/locations" },
      { name: "centres", path: "/centres" },
      { name: "centre-detail", path: `/centres/${centreId}` },
      { name: "reports-visits", path: "/reports?tab=visits" },
      { name: "reports-materials", path: "/reports?tab=materials" },
      { name: "equipment-model-review", path: "/equipment/review" },
      { name: "admin-materials", path: "/admin/materials" },
      { name: "admin-models", path: "/admin/models" },
      { name: "admin-service-types", path: "/admin/service-types" },
      { name: "admin-users", path: "/admin/users" },
      { name: "admin-teams", path: "/admin/teams" },
      { name: "admin-config", path: "/admin/config" },
    ],
  };

  const browser = await chromium.launch({ headless: true, executablePath: CHROME });

  // Shared login screen screenshot.
  fs.mkdirSync(path.join(OUT, "common"), { recursive: true });
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${DASHBOARD}/login`, { waitUntil: "domcontentloaded" });
    await page.screenshot({ path: path.join(OUT, "common/login.png"), fullPage: true });
    await context.close();
  }

  for (const [role, pages] of Object.entries(roles)) {
    const dir = path.join(OUT, role);
    fs.mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const [phone, password] = USERS[role];
    await page.goto(`${DASHBOARD}/login`, { waitUntil: "domcontentloaded" });
    await page.fill("#phone", phone);
    await page.fill("#password", password);
    await page.click('button:has-text("Sign in")');
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
      timeout: 20000,
    });

    for (const item of pages) {
      await page.goto(`${DASHBOARD}${item.path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(900);
      const finalUrl = page.url();
      await page.screenshot({
        path: path.join(dir, `${item.name}.png`),
        fullPage: true,
      });
      console.log(`${role}/${item.name}: ${item.path} -> ${finalUrl}`);
    }
    await context.close();
  }

  await browser.close();
  console.log(`Web screenshots written to ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
