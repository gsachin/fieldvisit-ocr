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

  it("shows the dedicated reason in AuditHistory rows", async () => {
    await act(async () => {
      root.render(createElement(AuditHistory, { events: [events[0]] }));
    });
    expect(container.textContent).toContain(
      "Reason: Damaged packaging on arrival",
    );
  });
});
