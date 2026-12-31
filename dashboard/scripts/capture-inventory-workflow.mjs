import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3000";
const SHOTS = path.resolve("..", "Testing_doc_manual", "inventory_screenshots");
const FACTS = path.resolve("..", "Testing_doc_manual", "inventory_screenshots", "workflow-facts.json");
await mkdir(SHOTS, { recursive: true });

const INV = { phone: "+447700900004", password: "InventoryDevPassw0rd!" };
const MDA = { phone: "+447700900003", password: "MasterDataDevPassw0rd!" };

const facts = {};
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("Failed to load resource")) console.log("CONSOLE:", m.text());
});

async function shot(name, { fullPage = true, locator = null } = {}) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(300);
  if (locator) {
    await locator.screenshot({ path: path.join(SHOTS, name) });
  } else {
    await page.screenshot({ path: path.join(SHOTS, name), fullPage });
  }
  console.log("shot", name, "url=", page.url(), "h1=", await page.locator("h1").first().textContent().catch(() => ""));
}

async function login(creds) {
  await context.clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill('input[name="phone"]', creds.phone);
  await page.fill('input[name="password"]', creds.password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForLoadState("networkidle");
}

async function settleAction(trigger, { timeout = 20000 } = {}) {
  const responsePromise = page
    .waitForResponse(
      (r) => r.request().method() === "POST" && r.url().startsWith(BASE),
      { timeout },
    )
    .catch(() => null);
  await trigger();
  const response = await responsePromise;
  const redirectHeader = response?.headers()?.["x-action-redirect"] ?? null;
  if (redirectHeader) {
    const target = redirectHeader.split(";")[0];
    await page.waitForTimeout(250);
    await page.goto(`${BASE}${target}`, { waitUntil: "networkidle" });
    return target;
  }
  await page.waitForTimeout(1000);
  await page.waitForLoadState("networkidle").catch(() => {});
  return null;
}

function selectContaining(selector, text) {
  return page.locator(`${selector} option`, { hasText: text }).first().getAttribute("value");
}

async function selectLocation(selector, text) {
  const value = await selectContaining(selector, text);
  if (!value) throw new Error(`No option containing ${text} in ${selector}`);
  await page.selectOption(selector, value);
  return value;
}

async function openMovementFor(code) {
  await page.goto(`${BASE}/inventory/new?q=${encodeURIComponent(code)}`, { waitUntil: "networkidle" });
  await page.locator("a.queue-row", { hasText: code }).first().click();
  await page.waitForSelector("#stock-location");
  await page.waitForLoadState("networkidle");
}

async function openReceiptFor(code) {
  await page.goto(`${BASE}/inventory/receipts?q=${encodeURIComponent(code)}`, { waitUntil: "networkidle" });
  if ((await page.locator("#receipt-location").count()) === 0) {
    await page.getByRole("link", { name: "Receive this material" }).first().click();
  }
  await page.waitForSelector("#receipt-location");
  await page.waitForLoadState("networkidle");
}

async function createTransfer({ materialCode, quantity, serials = "", reason, source = "CENTRAL-STORE", destination = "VAN-01" }) {
  await page.goto(`${BASE}/inventory/transfers/new`, { waitUntil: "networkidle" });
  await selectLocation("#transfer-source", source);
  await selectLocation("#transfer-destination", destination);
  await page.fill("#transfer-material-search", materialCode);
  await page.getByRole("button", { name: "Add scanned line" }).click();
  await page.waitForSelector("#transfer-line-0-qty");
  await page.fill("#transfer-line-0-qty", String(quantity));
  if (serials) {
    await page.waitForSelector("#transfer-line-0-serials");
    await page.fill("#transfer-line-0-serials", serials);
  }
  await page.fill("#transfer-reason", reason);
  // Wait for the availability preview action to settle and dispatch to enable.
  await page
    .waitForFunction(
      () => {
        const button = Array.from(document.querySelectorAll("button")).find(
          (b) => b.textContent?.includes("Dispatch transfer"),
        );
        return button instanceof HTMLButtonElement && !button.disabled;
      },
      null,
      { timeout: 20000 },
    )
    .catch(() => {});
  await page.waitForTimeout(350);
}

// ---------------------------------------------------------------------------
// 1. Opening stock
// ---------------------------------------------------------------------------
await login(INV);
await page.goto(`${BASE}/inventory/new?q=INV-001`, { waitUntil: "networkidle" });
await shot("12-opening-stock-select-material.png", { fullPage: false });
await page.locator("a.queue-row", { hasText: "INV-001" }).first().click();
await page.waitForSelector("#stock-location");
await page.waitForLoadState("networkidle");
await selectLocation("#stock-location", "CENTRAL-STORE");
await page.fill("#stock-quantity", "20");
await page.fill("#stock-reason", "Opening stock at go-live");
await shot("13-opening-stock-form-filled.png");
const openingRedirect = await settleAction(() =>
  page.getByRole("button", { name: "Record opening stock" }).click(),
);
facts.openingUrl = openingRedirect;
await shot("14-opening-stock-success.png");

// Additional opening stock to support later workflows.
await openMovementFor("INV-002");
await selectLocation("#stock-location", "CENTRAL-STORE");
await page.fill("#stock-quantity", "8");
await page.fill("#stock-reason", "Opening stock at go-live");
const opening2 = await settleAction(() =>
  page.getByRole("button", { name: "Record opening stock" }).click(),
);
console.log("INV-002 opening", opening2);

await openMovementFor("INV-SER-001");
await selectLocation("#stock-location", "CENTRAL-STORE");
await page.fill("#stock-quantity", "1");
await page.fill("#stock-serial", "SN-OPEN-001");
await page.fill("#stock-reason", "Opening stock at go-live");
const opening3 = await settleAction(() =>
  page.getByRole("button", { name: "Record opening stock" }).click(),
);
console.log("INV-SER-001 opening", opening3);

// ---------------------------------------------------------------------------
// 2. Supplier receipts (non-serialised and serialised qty=1 rule)
// ---------------------------------------------------------------------------
await openReceiptFor("INV-001");
await selectLocation("#receipt-location", "CENTRAL-STORE");
await page.fill("#receipt-quantity", "5");
await page.fill("#receipt-supplier", "MedSupply India");
await page.fill("#receipt-grn", "GRN-2026-1001");
await page.fill("#receipt-invoice", "INV-2026-1001");
await page.fill("#receipt-note", "Received against GRN-2026-1001.");
await shot("15-receipt-form-filled.png");
const receipt1 = await settleAction(() =>
  page.getByRole("button", { name: "Save receipt" }).click(),
);
facts.receipt1Url = receipt1;
await shot("16-receipt-success.png");

await openReceiptFor("INV-SER-001");
await selectLocation("#receipt-location", "CENTRAL-STORE");
await page.fill("#receipt-quantity", "2");
await page.fill("#receipt-serial", "SN-DET-001");
await page.fill("#receipt-supplier", "MedSupply India");
await page.fill("#receipt-grn", "GRN-2026-1002");
await page.fill("#receipt-line-no", "1");
await page.fill("#receipt-note", "Serialised detector panel receipt.");
await page.getByRole("button", { name: "Save receipt" }).click();
await page.waitForSelector("#receipt-quantity-error", { timeout: 15000 });
await shot("17-serialised-receipt-qty-error.png");
await page.fill("#receipt-quantity", "1");
await shot("18-serialised-receipt-form-filled.png");
const receipt2 = await settleAction(() =>
  page.getByRole("button", { name: "Save receipt" }).click(),
);
facts.receipt2Url = receipt2;
await shot("19-serial-receipt-success.png");

await page.goto(`${BASE}/inventory/receipts`, { waitUntil: "networkidle" });
await shot("20-receipts-list.png");

// ---------------------------------------------------------------------------
// 3. Stock transfers (dispatch/receive and SERIAL_NOT_AT_SOURCE)
// ---------------------------------------------------------------------------
await createTransfer({
  materialCode: "INV-001",
  quantity: 3,
  reason: "Van restock for field visit week 01",
});
await shot("21-transfer-wizard-filled.png");
await page.getByRole("button", { name: "Dispatch transfer" }).click();
await page.waitForSelector("dialog[open]");
await shot("22-transfer-confirm-dialog.png", { fullPage: false });
const transfer1 = await settleAction(() =>
  page.getByRole("button", { name: "Confirm dispatch" }).click(),
);
facts.transfer1Url = transfer1;
await shot("23-transfer-dispatched.png");
const transferId = transfer1.match(/\/inventory\/transfers\/([0-9a-f-]{36})/)?.[1];
facts.transfer1Id = transferId;

await page.getByRole("button", { name: "Receive transfer" }).click();
await page.waitForSelector("dialog[open]");
const transferReceived = await settleAction(() =>
  page.getByRole("button", { name: "Confirm receive" }).click(),
);
facts.transferReceivedRedirect = transferReceived;
if (transferId) {
  await page.goto(`${BASE}/inventory/transfers/${transferId}?received=1`, { waitUntil: "networkidle" });
}
facts.transferReceivedUrl = `/inventory/transfers/${transferId}?received=1`;
await shot("24-transfer-received.png");

// Serialised transfer with a serial not present at source -> SERIAL_NOT_AT_SOURCE
await createTransfer({
  materialCode: "INV-SER-001",
  quantity: 1,
  serials: "SN-WRONG-999",
  reason: "Serial validation demonstration transfer",
});
await page.getByRole("button", { name: "Dispatch transfer" }).click();
await page.waitForSelector("dialog[open]");
await settleAction(() =>
  page.getByRole("button", { name: "Confirm dispatch" }).click(),
);
await page.waitForTimeout(1400);
await shot("25-transfer-serial-error.png");

// ---------------------------------------------------------------------------
// 4. Adjustments (propose / second-person approve and reject)
// ---------------------------------------------------------------------------
await openMovementFor("INV-001");
await page.locator('input[name="movementKindUi"][value="adjustment_increase"]').check();
await selectLocation("#stock-location", "CENTRAL-STORE");
await page.fill("#stock-quantity", "2");
await page.fill("#stock-reason", "Physical count correction");
await shot("26-adjustment-form-filled.png");
const adjustment1 = await settleAction(() =>
  page.getByRole("button", { name: "Submit increase for approval" }).click(),
);
facts.adjustment1Url = adjustment1;
const adjustment1Id = adjustment1.match(/\/inventory\/([0-9a-f-]{36})/)?.[1];
facts.adjustment1Id = adjustment1Id;
await shot("27-adjustment-submitted.png");

// Approver view as Master Data Admin
await login(MDA);
await page.goto(`${BASE}/inventory/${adjustment1Id}`, { waitUntil: "networkidle" });
await page.fill("#movement-approval-note", "Count sheet verified against physical stock.");
await shot("28-adjustment-approver-view.png");
const approvedRedirect = await settleAction(() =>
  page.getByRole("button", { name: "Approve movement" }).click(),
);
facts.adjustmentApprovedRedirect = approvedRedirect;
await page.goto(`${BASE}/inventory/${adjustment1Id}`, { waitUntil: "networkidle" });
await shot("29-adjustment-approved-detail.png");

// Submit a decrease as Inventory User, then reject with reason as Master Data Admin.
await login(INV);
await openMovementFor("INV-001");
await page.locator('input[name="movementKindUi"][value="adjustment_decrease"]').check();
await selectLocation("#stock-location", "CENTRAL-STORE");
await page.fill("#stock-quantity", "2");
await page.fill("#stock-reason", "Damaged or lost stock");
const adjustment2 = await settleAction(() =>
  page.getByRole("button", { name: "Submit decrease for approval" }).click(),
);
facts.adjustment2Url = adjustment2;
const adjustment2Id = adjustment2.match(/\/inventory\/([0-9a-f-]{36})/)?.[1];
facts.adjustment2Id = adjustment2Id;
console.log("decrease submitted", adjustment2Id);

await login(MDA);
await page.goto(`${BASE}/inventory/${adjustment2Id}`, { waitUntil: "networkidle" });
await page.fill("#movement-reject-reason", "Wrong quantity counted");
const rejectedRedirect = await settleAction(() =>
  page.getByRole("button", { name: "Reject movement" }).click(),
);
facts.adjustmentRejectedRedirect = rejectedRedirect;
await page.goto(`${BASE}/inventory/${adjustment2Id}`, { waitUntil: "networkidle" });
await shot("30-adjustment-rejected-detail.png");

// ---------------------------------------------------------------------------
// 5. Holds (create, stock reserved, insufficient block, release)
// ---------------------------------------------------------------------------
await login(INV);
await page.goto(`${BASE}/inventory/holds?q=INV-001`, { waitUntil: "networkidle" });
await selectLocation("#hold-material", "INV-001");
await selectLocation("#hold-location", "CENTRAL-STORE");
await page.fill("#hold-quantity", "4");
await page.fill("#hold-source-note", "Quotation Q-2026-1042");
await shot("31-hold-form-filled.png");
const holdCreated = await settleAction(() =>
  page.getByRole("button", { name: "Create hold" }).click(),
);
facts.holdCreatedUrl = holdCreated;
await shot("32-hold-created.png");

await page.goto(`${BASE}/inventory`, { waitUntil: "networkidle" });
const stockPanel = page.locator(".panel", { hasText: "Stock on hand" }).first();
await shot("33-hold-stock-reserved.png", { locator: stockPanel });

await page.goto(`${BASE}/inventory/holds?q=INV-001`, { waitUntil: "networkidle" });
await selectLocation("#hold-material", "INV-001");
await selectLocation("#hold-location", "CENTRAL-STORE");
await page.fill("#hold-quantity", "999");
const holdError = await settleAction(() =>
  page.getByRole("button", { name: "Create hold" }).click(),
);
facts.holdErrorUrl = holdError;
await shot("34-hold-error-insufficient.png");

// Release the active hold.
await page.locator('input[name="reason"]').first().fill("No longer needed");
const holdReleased = await settleAction(() =>
  page.getByRole("button", { name: "Release" }).first().click(),
);
facts.holdReleasedUrl = holdReleased;
await shot("35-hold-released.png");

// ---------------------------------------------------------------------------
// 6. Cycle count (blind count, variance proposal, second-person approval)
// ---------------------------------------------------------------------------
await page.goto(`${BASE}/inventory/cycle-counts/new`, { waitUntil: "networkidle" });
await selectLocation("#count-location", "CENTRAL-STORE");
await page.selectOption("#count-scope", "materials");
await page.waitForSelector("#count-material-search");
await page.fill("#count-material-search", "INV-001");
await page
  .locator("label.count-material-option", { hasText: "INV-001" })
  .locator('input[type="checkbox"]')
  .check();
await page.fill("#count-note", "Quarterly stock verification count");
await page
  .waitForFunction(() => document.body.innerText.includes("1 material"), null, { timeout: 15000 })
  .catch(() => {});
await page.waitForTimeout(500);
await shot("36-cycle-count-setup-filled.png");
await page.locator("#count-confirm-review").check();
await page.waitForFunction(
  () => {
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Start count",
    );
    return button instanceof HTMLButtonElement && !button.disabled;
  },
  null,
  { timeout: 15000 },
);
const countRedirect = await settleAction(() =>
  page.getByRole("button", { name: "Start count" }).click(),
);
facts.countUrl = countRedirect;
const countId = countRedirect.match(/\/inventory\/cycle-counts\/([0-9a-f-]{36})/)?.[1];
facts.countId = countId;
await page.waitForSelector(".count-line-card", { timeout: 20000 });

// Blind sheet before counting.
const newQty = page.getByLabel(/Counted new quantity for INV-001/i);
const usedQty = page.getByLabel(/Counted used \/ collected quantity for INV-001/i);
await newQty.fill("21");
await newQty.press("Enter");
await page.waitForTimeout(1800);
await usedQty.fill("0");
await usedQty.press("Enter");
await page.waitForTimeout(1800);
await shot("37-cycle-count-blind-sheet.png");
await page.waitForFunction(
  () => {
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Submit count" && b.offsetParent !== null,
    );
    return button instanceof HTMLButtonElement && !button.disabled;
  },
  null,
  { timeout: 15000 },
);
await page.getByRole("button", { name: "Submit count" }).first().click();
await page.waitForSelector("dialog[open]");
await shot("38-cycle-count-submit-dialog.png", { fullPage: false });
await page.locator("dialog[open]").getByRole("button", { name: "Submit count" }).click();
await page.waitForFunction(() => document.body.innerText.includes("Awaiting approval"), null, {
  timeout: 25000,
});
await page.waitForTimeout(500);
await shot("39-cycle-count-submitted.png");

// Approve the cycle-count variance adjustment as Master Data Admin.
await login(MDA);
await page.goto(`${BASE}/inventory?count=${countId}`, { waitUntil: "networkidle" });
const countAdjustmentHref = await page
  .locator("#pending-approvals a.queue-row")
  .first()
  .getAttribute("href")
  .catch(() => null);
console.log("count adjustment href", countAdjustmentHref);
if (countAdjustmentHref) {
  await page.goto(`${BASE}${countAdjustmentHref}`, { waitUntil: "networkidle" });
  const approveCountAdjustment = await settleAction(() =>
    page.getByRole("button", { name: "Approve movement" }).click(),
  );
  facts.countAdjustmentApprovedRedirect = approveCountAdjustment;
}
if (countId) {
  await page.goto(`${BASE}/inventory/cycle-counts/${countId}`, { waitUntil: "networkidle" });
}
await shot("40-cycle-count-closed.png");

// Restore Inventory User and capture the populated dashboard and lists.
await login(INV);
await page.goto(`${BASE}/inventory`, { waitUntil: "networkidle" });
await shot("41-inventory-dashboard-with-stock.png");
await page.goto(`${BASE}/inventory?type=opening`, { waitUntil: "networkidle" });
await shot("42-ledger-filter-opening.png", { fullPage: false });
await page.goto(`${BASE}/inventory/transfers`, { waitUntil: "networkidle" });
await shot("43-transfers-list.png");
await page.goto(`${BASE}/inventory/cycle-counts`, { waitUntil: "networkidle" });
await shot("44-cycle-counts-list.png");

await writeFile(FACTS, JSON.stringify(facts, null, 2), "utf8");
console.log("FACTS", JSON.stringify(facts, null, 2));
await browser.close();
console.log("DONE workflow");
