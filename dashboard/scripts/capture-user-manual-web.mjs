// Captures fresh screenshots for the full User Manual & SOP from the local
// dev stack (http://127.0.0.1:3000). Run from dashboard/:
//   node scripts/capture-user-manual-web.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "..", "..");
const OUT = path.join(REPO, "User_Manual", "screenshots", "web");
const NOTES_DIR = path.join(REPO, "User_Manual", "scripts");
const NOTES = path.join(NOTES_DIR, "capture-web-notes.json");
await mkdir(OUT, { recursive: true });
await mkdir(NOTES_DIR, { recursive: true });

const BASE = "http://127.0.0.1:3000";
const API = "http://127.0.0.1:18010";

const ACCOUNTS = {
  field_visitor: { phone: "+919876543210", password: "FieldDevPassw0rd!" },
  reporting_manager: { phone: "+919700000001", password: "ManagerDevPassw0rd!" },
  master_data_admin: { phone: "+447700900003", password: "MasterDataDevPassw0rd!" },
  inventory_user: { phone: "+447700900004", password: "InventoryDevPassw0rd!" },
  website_admin: { phone: "+447700900005", password: "WebsiteDevPassw0rd!" },
  accounts: { phone: "+447700900006", password: "AccountsDevPassw0rd!" },
  system_admin: { phone: "+919812345678", password: "LocalDevPassw0rd!" },
};

async function api(pathname, token, method = "GET", body = undefined) {
  const res = await fetch(API + pathname, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`API ${method} ${pathname} -> ${res.status}`);
  return res.json();
}

const adminAuth = await api("/v1/auth/login", null, "POST", {
  phone: ACCOUNTS.system_admin.phone,
  password: ACCOUNTS.system_admin.password,
});
const token = adminAuth.access_token;

const [changeRequests, register, tickets, centres, materials, txns, equipment] =
  await Promise.all([
    api("/v1/change-requests?limit=50", token),
    api("/v1/commercial/register?limit=50", token),
    api("/v1/tickets?limit=200", token),
    api("/v1/centres?limit=200", token),
    api("/v1/materials?limit=200&include_inactive=true", token),
    api("/v1/inventory/transactions?limit=50", token),
    api("/v1/equipment?limit=200", token),
  ]);

const crCreate = changeRequests.items.find((c) => c.kind === "create");
const crUpdate = changeRequests.items.find((c) => c.kind === "update");
const ticket1 = tickets.items.find((t) => t.code === "TKT-DEMO-0001");
const ticket2 = tickets.items.find((t) => t.code === "TKT-DEMO-0002");
const ticket3 = tickets.items.find((t) => t.code === "TKT-DEMO-0003");
const centre1 = centres.items.find((c) => c.centre_code === "CTR-DEMO-001") ?? centres.items[0];
const centre2 = centres.items.find((c) => c.centre_code === "CTR-DEMO-002") ?? centres.items[0];
const materialInv1 = materials.items.find((m) => m.code === "INV-001") ?? materials.items[0];
const txn1 = txns.items[0];
const equip1 = equipment.items[0];
const qPending = register.items.find((q) => q.status === "pending_approval");
const qDraft = register.items.find((q) => q.status === "draft") ?? register.items[0];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));

const notes = [];

async function shot(name, fullPage = true) {
  try {
    await page.waitForLoadState("networkidle", { timeout: 15000 });
  } catch {
    // Some pages keep a polling request open; continue with the rendered DOM.
  }
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });
  const title = await page.locator("h1").first().textContent().catch(() => "");
  const text = await page.evaluate(() => document.body.innerText).catch(() => "");
  notes.push({ name, url: page.url(), title: title?.trim(), text: text.slice(0, 14000) });
  console.log("shot", name, "|", title?.trim() ?? "");
}

async function goto(pathname, name, fullPage = true) {
  await page.goto(`${BASE}${pathname}`, { waitUntil: "domcontentloaded" });
  await shot(name, fullPage);
}

async function login(role) {
  const creds = ACCOUNTS[role];
  await context.clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="phone"]', creds.phone);
  await page.fill('input[name="password"]', creds.password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForLoadState("networkidle").catch(() => {});
}

// ---------- Public / logged-out ----------
await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await shot("common-01-login-page");

// ---------- Field visitor (mobile role, web landing) ----------
await login("field_visitor");
await goto("/", "role-01-field-visitor-home");
await goto("/queue", "common-03-no-access");
await goto("/notifications", "notifications-01-inbox-field-visitor");

// ---------- Website admin ----------
await login("website_admin");
await goto("/", "role-02-website-admin-home");

// ---------- Reporting manager ----------
await login("reporting_manager");
await goto("/", "role-03-reporting-manager-home-queue");
if (crCreate) await goto(`/queue/${crCreate.id}`, "work-02-queue-change-create");
if (crUpdate) await goto(`/queue/${crUpdate.id}`, "work-03-queue-change-update");
await goto("/tickets", "ticket-01-list-manager-scope");
await goto("/centres", "work-04-centres-directory");
if (centre1) await goto(`/centres/${centre1.id}`, "work-05-centre-detail");
if (centre2) await goto(`/centres/${centre2.id}`, "work-06-centre-detail-second");
await goto("/reports", "reports-01-visits");
await goto("/reports?tab=materials", "reports-02-materials");
await goto("/commercial", "commercial-01-register");
await goto("/commercial/quotations/new", "commercial-02-new-quotation");
if (qPending) await goto(`/commercial/quotations/${qPending.id}`, "commercial-03-quotation-detail-pending");
if (qDraft) await goto(`/commercial/quotations/${qDraft.id}`, "commercial-04-quotation-detail-draft");
await goto("/commercial/approvals", "commercial-05-approvals-manager-empty");
await goto("/commercial/finance-export", "commercial-06-finance-export-manager");
await goto("/notifications", "notifications-01-inbox-manager");

// ---------- Master data admin ----------
await login("master_data_admin");
await goto("/", "role-06-master-data-home-queue");
await goto("/admin/models", "master-01-catalogue-models");
await goto("/admin/service-types", "master-02-service-types");
await goto("/admin/services", "master-03-services");
await goto("/equipment/review", "master-04-model-review");
if (equip1) await goto(`/equipment/${equip1.id}`, "master-05-equipment-history");
await goto("/admin/import", "master-06-bulk-import");
await goto("/centres", "work-04-centres-directory-master-data");
await goto("/audit", "master-07-audit");
await goto("/inventory", "inventory-01-dashboard-master-data");
if (materialInv1) await goto(`/inventory/materials/${materialInv1.id}`, "inventory-04-material-detail-master-data");

// ---------- Inventory user ----------
await login("inventory_user");
await goto("/", "role-05-inventory-user-home");
await goto("/inventory/materials", "inventory-02-materials-list");
await goto("/inventory/materials/new", "inventory-03-material-new");
if (materialInv1) {
  await goto(`/inventory/materials/${materialInv1.id}`, "inventory-04-material-detail");
  await goto(`/inventory/materials/${materialInv1.id}/edit`, "inventory-05-material-edit");
}
await goto("/inventory/locations", "inventory-06-stock-locations");
await goto("/inventory/new", "inventory-07-record-stock");
if (txn1) await goto(`/inventory/${txn1.id}`, "inventory-08-movement-detail");
await goto("/inventory/receipts", "inventory-09-receipts");
await goto("/inventory/transfers", "inventory-10-transfers");
await goto("/inventory/transfers/new", "inventory-11-transfer-new");
await goto("/inventory/holds", "inventory-12-holds");
await goto("/inventory/cycle-counts", "inventory-13-cycle-counts");
await goto("/inventory/cycle-counts/new", "inventory-14-cycle-count-new");
await goto("/reports", "reports-03-visits-inventory");
await goto("/reports?tab=materials", "reports-04-materials-inventory");

// ---------- Accounts ----------
await login("accounts");
await goto("/", "role-04-accounts-home-approvals");
await goto("/commercial", "commercial-07-accounts-approvals");
await goto("/commercial/quotations/new", "commercial-08-new-quotation-accounts-restricted");
if (qPending) await goto(`/commercial/quotations/${qPending.id}`, "commercial-09-quotation-detail-accounts");
await goto("/commercial/finance-export", "commercial-10-finance-export-accounts");

// ---------- System admin ----------
await login("system_admin");
await goto("/", "role-07-system-admin-home-queue");
await goto("/tickets", "ticket-01-list");
if (ticket1) await goto(`/tickets/${ticket1.id}`, "ticket-02-detail-pending-approval");
if (ticket2) await goto(`/tickets/${ticket2.id}`, "ticket-03-detail-in-progress");
if (ticket3) await goto(`/tickets/${ticket3.id}`, "ticket-04-detail-completed");
await goto("/admin/users", "admin-01-users");
await goto("/admin/teams", "admin-02-teams");
await goto("/admin/config", "admin-03-configuration");
await goto("/admin/models", "master-01-models-system-admin");
await goto("/audit", "master-07-audit-system-admin");
await goto("/notifications", "notifications-02-system-admin");
await goto("/queue", "work-01-queue-list");
await goto("/commercial", "commercial-01-register-system-admin");
await goto("/commercial/approvals", "commercial-05-approvals-system-admin");
await goto("/inventory", "inventory-01-dashboard");

await writeFile(NOTES, JSON.stringify(notes, null, 2), "utf8");
await browser.close();
console.log("DONE web screenshots:", notes.length);
