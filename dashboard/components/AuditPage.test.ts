// @vitest-environment jsdom
/**
 * MDA-306 (G14): audit viewer functional gaps.
 *
 * * Reason filter is forwarded to the API/export and a dedicated reason is
 *   shown in the viewer/history rows.
 * * Entity links never fall back to a material page; supported entities map to
 *   their real pages.
 * * Times render deterministically in IST (explicit timeZone; no SSR/browser
 *   hydration mismatch) with the UTC instant in the title.
 * * Retention copy states the documented 7-year policy without claiming an
 *   automated purge exists.
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  exportHrefs: [] as string[],
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  AUDIT_ROLES: ["master_data_admin", "system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919700000001",
    roles: ["system_admin"],
  }),
}));

vi.mock("@/components/AuditExportButton", () => ({
  AuditExportButton: (props: { href: string }) => {
    mocks.exportHrefs.push(props.href);
    return null;
  },
}));

import AuditPage from "../app/(app)/audit/page";
import { AuditHistory } from "./AuditHistory";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const MATERIAL_ID = "11111111-1111-4111-8111-111111111111";
const BALANCE_ID = "22222222-2222-4222-8222-222222222222";
const QUOTATION_ID = "33333333-3333-4333-8333-333333333333";

const events = [
  {
    id: "audit-1",
    created_at: "2026-12-20T21:19:00Z",
    entity: "material",
    entity_id: MATERIAL_ID,
    action: "material.updated",
    actor_user_id: "user-1",
    actor_name: "Meera Joshi",
    actor_phone_masked: "+91***78",
    actor_roles: ["system_admin"],
    before: { name: "Old filter" },
    after: { reason: "Damaged packaging on arrival" },
    request_id: "req-1",
    summary: "Material updated: name",
    reason: "Damaged packaging on arrival",
    price_visible: true,
    cost_visible: true,
  },
  {
    id: "audit-2",
    created_at: "2026-12-20T20:00:00Z",
    entity: "inventory_balance",
    entity_id: BALANCE_ID,
    action: "inventory_balance.missing",
    actor_user_id: null,
    actor_name: "System",
    actor_phone_masked: null,
    actor_roles: [],
    before: null,
    after: { ledger_on_hand: 2 },
    request_id: null,
    summary: "Balance row missing during approval check (ledger on hand 2)",
    reason: null,
    price_visible: true,
    cost_visible: true,
  },
  {
    id: "audit-3",
    created_at: "2026-12-20T19:00:00Z",
    entity: "quotation",
    entity_id: QUOTATION_ID,
    action: "quotation.created",
    actor_user_id: "user-1",
    actor_name: "Meera Joshi",
    actor_phone_masked: "+91***78",
    actor_roles: ["system_admin"],
    before: null,
    after: {},
    request_id: "req-3",
    summary: "Quotation created",
    reason: "Customer requested split billing",
    price_visible: true,
    cost_visible: true,
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.exportHrefs.length = 0;
  mocks.apiGet.mockResolvedValue({ items: events, next_cursor: null });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("MDA-306 audit viewer functional gaps", () => {
  it("forwards the reason filter to API/export, shows reason and fixes entity links and retention copy", async () => {
    const element = (await AuditPage({
      searchParams: Promise.resolve({ reason: " damaged " }),
    })) as ReactElement;
    await act(async () => root.render(element));

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/audit?reason=damaged&limit=50",
      "+919700000001",
    );
    expect(mocks.exportHrefs).toEqual(["/api/audit/export?reason=damaged"]);

    const reasonInput = container.querySelector(
      "#audit-reason",
    ) as HTMLInputElement | null;
    expect(reasonInput?.value).toBe("damaged");
    expect(container.textContent).toContain(
      "Reason: Damaged packaging on arrival",
    );
    expect(container.textContent).toContain(
      "Reason: Customer requested split billing",
    );

    // Deterministic IST time + UTC tooltip (explicit Asia/Kolkata timezone).
    const time = Array.from(container.querySelectorAll("time")).find(
      (node) => node.getAttribute("dateTime") === "2026-12-20T21:19:00Z",
    );
    expect(time?.textContent).toContain("21 Dec 2026");
    expect(time?.textContent).toContain("2:49 am");
    expect(time?.getAttribute("title")).toBe("UTC: 2026-12-20T21:19:00.000Z");

    // Correct entity links; balance/unknown entities never link to material.
    const hrefs = Array.from(container.querySelectorAll("a")).map((anchor) =>
      anchor.getAttribute("href"),
    );
    expect(hrefs).toContain(`/commercial/quotations/${QUOTATION_ID}`);
    expect(hrefs).toContain(`/inventory/materials/${MATERIAL_ID}`);
    expect(hrefs).not.toContain(`/inventory/materials/${BALANCE_ID}`);
    expect(hrefs).not.toContain(`/inventory/materials/${QUOTATION_ID}`);
    expect(container.textContent).toContain("Inventory Balance");

    // Retention wording is accurate (documented policy, no automated purge).
    expect(container.textContent).toContain(
      "documented retention policy is 7 years",
    );
    expect(container.textContent).toContain(
      "automated purge/archival is not yet implemented",
    );
    expect(container.textContent).not.toContain(
      "retained for 7 years (configurable)",
    );
    expect(container.textContent).toContain("IST with a UTC tooltip");
    expect(container.textContent).toContain("Reason matches");
  });

  it("shows filter controls/options, role-masking banner, table headers and right-aligned action codes", async () => {
    const element = (await AuditPage({
      searchParams: Promise.resolve({ entity: "material", date_from: "2026-12-01" }),
    })) as ReactElement;
    await act(async () => root.render(element));
    const form = container.querySelector("form.ledger-filters") as HTMLFormElement;
    expect(form).not.toBeNull();
    expect(form.querySelector("#audit-entity")).not.toBeNull();
    expect(form.querySelector("#audit-entity-id")).not.toBeNull();
    expect(form.querySelector("#audit-action")).not.toBeNull();
    expect(form.querySelector("#audit-actor")).not.toBeNull();
    expect(form.querySelector("#audit-reason")).not.toBeNull();
    expect(form.querySelector("#audit-date-from")).not.toBeNull();
    expect(form.querySelector("#audit-date-to")).not.toBeNull();
    const labels = Array.from(form.querySelectorAll("label")).map((label) =>
      label.textContent,
    );
    expect(labels).toEqual([
      "Entity",
      "Entity ID",
      "Action",
      "Actor",
      "Reason",
      "From date (UTC)",
      "To date (UTC)",
      "Rows per page",
    ]);
    expect(
      Array.from(form.querySelectorAll('select[name="entity"] option')).some(
        (option) => option.getAttribute("value") === "quotation",
      ),
    ).toBe(true);
    expect(form.textContent).toContain("Apply audit filters");
    expect(form.textContent).toContain("Reset filters");
    const banner = container.querySelector(".banner-info") as HTMLElement;
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain("Role-masked:");
    expect(banner.textContent).toContain(
      "the trail and CSV export apply the same role masking as the console",
    );
    expect(banner.textContent).toContain("Event times display in IST");
    expect(banner.textContent).toContain("filters use UTC dates");
    const headers = Array.from(container.querySelectorAll(".audit-table thead th")).map(
      (header) => header.textContent,
    );
    expect(headers).toEqual([
      "When (IST)",
      "Actor",
      "Action",
      "Entity",
      "Reason / note",
      "Request ID",
      "Details",
    ]);
    expect(container.querySelector(".audit-action-label")?.textContent).toBe(
      "material.updated",
    );
    expect(container.querySelector(".audit-table")?.textContent).toContain(
      "Reason: Damaged packaging on arrival",
    );
    expect(
      container.querySelector(".audit-summary-cell")?.textContent,
    ).toContain("Material updated: name");
  });

  it("shows read-only entity view with masked before/after details and copy controls", async () => {
    const element = (await AuditPage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await act(async () => root.render(element));
    const rows = container.querySelectorAll(".audit-table-row");
    expect(rows).toHaveLength(3);
    const detailRows = container.querySelectorAll<HTMLTableRowElement>(".audit-detail-row");
    expect(detailRows).toHaveLength(3);
    expect(detailRows[0].hidden).toBe(true);
    const detailsButton = rows[0].querySelector<HTMLButtonElement>(".audit-expand");
    expect(detailsButton?.textContent).toBe("Details");
    expect(detailsButton?.getAttribute("aria-expanded")).toBe("false");
    await act(async () => {
      detailsButton?.click();
    });
    expect(detailsButton?.textContent).toBe("Hide");
    expect(detailsButton?.getAttribute("aria-expanded")).toBe("true");
    expect(detailRows[0].hidden).toBe(false);
    const detailText = detailRows[0].textContent ?? "";
    expect(detailText).toContain("Before (masked)");
    expect(detailText).toContain("After (masked)");
    expect(detailText).toContain('"name": "Old filter"');
    expect(detailText).toContain("Raw action code:");
    expect(detailText).toContain("material.updated");
    expect(
      Array.from(detailRows[0].querySelectorAll("button")).some((button) =>
        /Copy/.test(button.textContent ?? ""),
      ),
    ).toBe(true);
    // No edit/delete controls in the audit entity view.
    const controls = Array.from(container.querySelectorAll("button")).map((button) =>
      (button.textContent ?? "").toLowerCase(),
    );
    expect(controls.some((label) => /delete|edit/.test(label))).toBe(false);
    const entityCell = rows[1].querySelector("td:nth-child(4)") as HTMLElement;
    expect(entityCell.textContent).toContain("Inventory Balance");
    expect(entityCell.querySelector("a")).toBeNull();
    const quotationCell = rows[2].querySelector("td:nth-child(4)") as HTMLElement;
    expect(quotationCell.querySelector('a[href="/commercial/quotations/33333333-3333-4333-8333-333333333333"]')).not.toBeNull();
  });

  it("shows the dedicated reason in AuditHistory rows", async () => {
    await act(async () => {
      root.render(createElement(AuditHistory, { events: [events[0]] }));
    });
    expect(container.textContent).toContain(
      "Reason: Damaged packaging on arrival",
    );
  });
});
