import { describe, expect, it } from "vitest";

import {
  AUDIT_HISTORY_LIMIT,
  AUDIT_MDA_ENTITIES,
  auditActorLabel,
  auditActorRolesText,
  auditEntityLabel,
  auditEventEntityLink,
  auditEventTicket,
  auditHistoryQuery,
  auditPayloadText,
  auditTimestampTitle,
  buildAuditExportHref,
  buildAuditPageHref,
  filterAuditExportParams,
  parseAuditFilters,
} from "./audit";

const TXN_ID = "2b1f5a3c-9a44-4d3e-8f21-1c0f0b7d9a11";
const TICKET_ID = "3c2f5a3c-9a44-4d3e-8f21-1c0f0b7d9a12";
const CURSOR = Buffer.from(
  `2026-12-20T10:00:00+00:00|${TXN_ID}`,
).toString("base64url");

describe("MW-11/MW-14 audit helpers", () => {
  it("derives entity links for material, movement, holds, locations, transfers, imports and admin entities", () => {
    expect(
      auditEventEntityLink({ entity: "material", entity_id: TXN_ID }),
    ).toEqual({ href: `/inventory/materials/${TXN_ID}`, label: "View material" });
    expect(
      auditEventEntityLink({ entity: "inventory_transaction", entity_id: TXN_ID }),
    ).toEqual({ href: `/inventory/${TXN_ID}`, label: "View movement" });
    expect(
      auditEventEntityLink({ entity: "inventory_hold", entity_id: TXN_ID })?.href,
    ).toBe("/inventory/holds");
    expect(
      auditEventEntityLink({ entity: "stock_location", entity_id: TXN_ID })?.href,
    ).toBe("/inventory/locations");
    expect(
      auditEventEntityLink({ entity: "stock_transfer", entity_id: TXN_ID })?.href,
    ).toBe(`/inventory/transfers/${TXN_ID}`);
    expect(
      auditEventEntityLink({ entity: "stock_count_session", entity_id: TXN_ID }),
    ).toEqual({
      href: `/inventory/cycle-counts/${TXN_ID}`,
      label: "View cycle count",
    });
    expect(
      auditEventEntityLink({ entity: "import_batch", entity_id: TXN_ID })?.href,
    ).toBe("/admin/import");
    expect(
      auditEventEntityLink({ entity: "ticket", entity_id: TXN_ID })?.href,
    ).toBe(`/tickets/${TXN_ID}`);
    expect(
      auditEventEntityLink({ entity: "centre", entity_id: TXN_ID })?.href,
    ).toBe(`/centres/${TXN_ID}`);
    expect(
      auditEventEntityLink({ entity: "user", entity_id: TXN_ID })?.href,
    ).toBe("/admin/users");
    expect(
      auditEventEntityLink({ entity: "model", entity_id: TXN_ID })?.href,
    ).toBe("/admin/models");
    expect(
      auditEventEntityLink({ entity: "equipment", entity_id: TXN_ID }),
    ).toEqual({ href: `/equipment/${TXN_ID}`, label: "View equipment" });
    expect(
      auditEventEntityLink({ entity: "quotation", entity_id: TXN_ID }),
    ).toEqual({
      href: `/commercial/quotations/${TXN_ID}`,
      label: "View quotation",
    });
    expect(
      auditEventEntityLink({ entity: "change_request", entity_id: TXN_ID }),
    ).toEqual({ href: `/queue/${TXN_ID}`, label: "View change request" });
    expect(
      auditEventEntityLink({ entity: "attachment", entity_id: TXN_ID }),
    ).toEqual({
      href: `/api/attachments/${TXN_ID}`,
      label: "View attachment",
    });
    expect(
      auditEventEntityLink({ entity: "report", entity_id: TXN_ID })?.href,
    ).toBe("/reports");
    expect(
      auditEventEntityLink({
        entity: "commercial_finance_export",
        entity_id: TXN_ID,
      })?.href,
    ).toBe("/commercial/finance-export");
    expect(
      auditEventEntityLink({ entity: "unknown", entity_id: "not-a-uuid" }),
    ).toBeNull();
    // MDA-306: unmapped/balance entities never fall back to a material page.
    expect(
      auditEventEntityLink({ entity: "unknown", entity_id: TXN_ID }),
    ).toBeNull();
    for (const entity of [
      "inventory_balance",
      "parts_release",
      "commercial_release",
      "approval_rule",
      "approval_decision",
      "approval_delegation",
      "service_report",
      "verification_code",
    ]) {
      expect(auditEventEntityLink({ entity, entity_id: TXN_ID })).toBeNull();
    }
  });

  it("extracts ticket references from before/after payloads", () => {
    expect(
      auditEventTicket({
        before: null,
        after: { ticket_id: TICKET_ID, ticket_code: "TKT-1" },
      }),
    ).toEqual({ id: TICKET_ID, code: "TKT-1" });
    expect(
      auditEventTicket({
        before: { ticket_id: TICKET_ID },
        after: { ticket_code: "TKT-2" },
      }),
    ).toEqual({ id: TICKET_ID, code: "TKT-2" });
    expect(
      auditEventTicket({ before: null, after: { ticket_id: "invalid" } }),
    ).toBeNull();
    expect(auditEventTicket({ before: null, after: null })).toBeNull();
  });

  it("formats actor labels, roles, entity labels, UTC tooltips and payloads", () => {
    expect(auditActorLabel({ actor_name: "Meera Joshi" })).toBe("Meera Joshi");
    expect(auditActorLabel({ actor_name: null })).toBe("System");
    expect(
      auditActorRolesText({ actor_roles: ["inventory_user", "system_admin"] }),
    ).toBe("Inventory user, System admin");
    expect(auditEntityLabel("inventory_transaction")).toBe("Inventory Transaction");
    expect(auditTimestampTitle("2026-12-20T10:00:00Z")).toBe(
      "UTC: 2026-12-20T10:00:00.000Z",
    );
    expect(auditPayloadText(null)).toBe("—");
    expect(auditPayloadText({ a: 1 })).toContain('"a": 1');
    expect(auditHistoryQuery()).toBe(`limit=${AUDIT_HISTORY_LIMIT}`);
    expect(auditHistoryQuery("abc")).toBe(
      `limit=${AUDIT_HISTORY_LIMIT}&cursor=abc`,
    );
  });

  it("parses bookmarkable audit filters and expands UTC date boundaries", () => {
    const parsed = parseAuditFilters({
      entity: " material ",
      entity_id: TXN_ID,
      action: "material",
      actor: "Meera",
      reason: " damaged packaging ",
      date_from: "2026-12-01",
      date_to: "2026-12-31",
      limit: "200",
      cursor: CURSOR,
    });
    expect(parsed.error).toBeNull();
    expect(parsed.active).toBe(true);
    expect(parsed.filters).toEqual({
      entity: "material",
      entity_id: TXN_ID,
      action: "material",
      actor: "Meera",
      reason: "damaged packaging",
      date_from: "2026-12-01",
      date_to: "2026-12-31",
      limit: 200,
      cursor: CURSOR,
    });
    const api = new URLSearchParams(parsed.query);
    expect(api.get("entity")).toBe("material");
    expect(api.get("entity_id")).toBe(TXN_ID);
    expect(api.get("action")).toBe("material");
    expect(api.get("actor")).toBe("Meera");
    expect(api.get("reason")).toBe("damaged packaging");
    expect(api.get("date_from")).toBe("2026-12-01T00:00:00Z");
    expect(api.get("date_to")).toBe("2026-12-31T23:59:59.999999Z");
    expect(api.get("limit")).toBe("200");
    expect(api.get("cursor")).toBe(CURSOR);

    const defaults = parseAuditFilters();
    expect(defaults.error).toBeNull();
    expect(defaults.active).toBe(false);
    expect(defaults.filters.limit).toBe(50);
    expect(defaults.query).toBe("limit=50");

    expect(parseAuditFilters({ limit: "75" }).filters.limit).toBe(50);
  });

  it("rejects invalid audit filters and disallowed MDA entities", () => {
    expect(parseAuditFilters({ entity_id: "bad" }).error).toContain("UUID");
    expect(parseAuditFilters({ date_from: "2026-13-99" }).error).toContain(
      "YYYY-MM-DD",
    );
    expect(
      parseAuditFilters({ date_from: "2026-12-10", date_to: "2026-12-01" }).error,
    ).toBe("The start date must be on or before the end date.");
    expect(parseAuditFilters({ cursor: "bad" }).error).toContain("cursor");
    expect(parseAuditFilters({ reason: "x".repeat(201) }).error).toBe(
      "The reason filter must be 200 characters or fewer.",
    );
    expect(parseAuditFilters({ reason: "  reason  " }).active).toBe(true);
    expect(
      parseAuditFilters(
        { entity: "user" },
        { allowedEntities: AUDIT_MDA_ENTITIES },
      ).error,
    ).toBe("This audit entity is not available for your role.");
    expect(
      parseAuditFilters(
        { entity: "material" },
        { allowedEntities: AUDIT_MDA_ENTITIES },
      ).error,
    ).toBeNull();
  });

  it("builds page/export links and allow-lists BFF export params", () => {
    const { filters } = parseAuditFilters({
      entity: "material",
      action: "material",
      date_from: "2026-12-01",
      limit: "100",
      cursor: CURSOR,
    });
    expect(buildAuditPageHref(filters)).toBe(
      `/audit?entity=material&action=material&date_from=2026-12-01&limit=100&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(buildAuditPageHref(filters, { cursor: null })).toBe(
      "/audit?entity=material&action=material&date_from=2026-12-01&limit=100",
    );
    expect(buildAuditExportHref(filters)).toBe(
      "/api/audit/export?entity=material&action=material&date_from=2026-12-01T00%3A00%3A00Z",
    );
    expect(buildAuditExportHref(parseAuditFilters().filters)).toBe(
      "/api/audit/export",
    );
    const filtered = filterAuditExportParams(
      new URLSearchParams(
        "entity=material&actor=Meera&reason=damaged&cursor=abc&limit=200&evil=1",
      ),
    );
    expect(filtered).toBe("entity=material&actor=Meera&reason=damaged");
    expect(
      buildAuditExportHref(
        parseAuditFilters({ reason: "damaged" }).filters,
      ),
    ).toBe("/api/audit/export?reason=damaged");
  });
});
