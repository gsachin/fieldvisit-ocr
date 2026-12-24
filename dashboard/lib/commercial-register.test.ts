import { describe, expect, it } from "vitest";

import {
  PO_STATUS_OPTIONS,
  activeCommercialFilters,
  buildCommercialRegisterHref,
  commercialKpiCards,
  formatConversionPercent,
  mismatchLabel,
  parseCommercialRegisterFilters,
  pdfStatusLabel,
  quoteAgeLabel,
  quoteIdentifier,
  quoteRevisionFromLabel,
  quoteSupersededByLabel,
  quoteValidityLabel,
  quoteVersionLabel,
} from "./commercial-register";
import type { CommercialRegisterSummary } from "../domain/types";

const CURSOR = Buffer.from(
  "2026-12-01T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
).toString("base64url");
const CENTRE_ID = "22222222-2222-4222-8222-222222222222";
const ENGINEER_ID = "33333333-3333-4333-8333-333333333333";

describe("G12 commercial register helpers", () => {
  it("parses all filter fields into API and summary queries", () => {
    const parsed = parseCommercialRegisterFilters({
      q: "  Anita PO ",
      status: "pending_approval",
      po_status: "approved",
      centre_id: CENTRE_ID,
      engineer_id: ENGINEER_ID,
      from_date: "2026-12-01",
      to_date: "2026-12-31",
      min_value: "1000.50",
      max_value: "5000",
    });
    expect(parsed.error).toBeNull();
    expect(parsed.filters).toMatchObject({
      q: "Anita PO",
      status: "pending_approval",
      po_status: "approved",
      centre_id: CENTRE_ID,
      engineer_id: ENGINEER_ID,
      from_date: "2026-12-01",
      to_date: "2026-12-31",
      min_value: "1000.50",
      max_value: "5000",
      cursor: "",
    });
    expect(parsed.query).toContain("q=Anita+PO");
    expect(parsed.query).toContain("status=pending_approval");
    expect(parsed.query).toContain("po_status=approved");
    expect(parsed.query).toContain("from_date=2026-12-01");
    expect(parsed.query).toContain("min_value=100050");
    expect(parsed.query).toContain("max_value=500000");
    expect(parsed.query).toContain("limit=50");
    expect(parsed.summaryQuery).toContain("min_value=100050");
    expect(parsed.summaryQuery).not.toContain("limit=");
    expect(parsed.summaryQuery).not.toContain("cursor=");
  });

  it("accepts all/empty compatibility values and validates bad filters", () => {
    const legacy = parseCommercialRegisterFilters({
      status: "all",
      po_status: "all",
    });
    expect(legacy.error).toBeNull();
    expect(legacy.filters.status).toBe("");
    expect(legacy.filters.po_status).toBe("");
    expect(legacy.query).toBe("limit=50");
    expect(legacy.summaryQuery).toBe("");

    expect(
      parseCommercialRegisterFilters({ status: "bogus" }).error,
    ).toContain("valid quotation status");
    expect(
      parseCommercialRegisterFilters({ po_status: "bogus" }).error,
    ).toContain("valid PO status");
    expect(
      parseCommercialRegisterFilters({ centre_id: "not-a-uuid" }).error,
    ).toContain("centre ID");
    expect(
      parseCommercialRegisterFilters({ engineer_id: "nope" }).error,
    ).toContain("engineer ID");
    expect(
      parseCommercialRegisterFilters({ from_date: "2026-02-31" }).error,
    ).toContain("From date");
    expect(
      parseCommercialRegisterFilters({
        from_date: "2026-12-10",
        to_date: "2026-12-01",
      }).error,
    ).toContain("on or before");
    expect(
      parseCommercialRegisterFilters({ min_value: "abc" }).error,
    ).toContain("minimum value");
    expect(
      parseCommercialRegisterFilters({
        min_value: "200",
        max_value: "100",
      }).error,
    ).toContain("Minimum value");
    expect(
      parseCommercialRegisterFilters({ cursor: "bad" }).error,
    ).toContain("cursor is not valid");
  });

  it("builds hrefs preserving filters and resetting cursor for filter changes", () => {
    const parsed = parseCommercialRegisterFilters({
      q: "Anita",
      status: "accepted",
      cursor: CURSOR,
    });
    expect(parsed.filters.cursor).toBe(CURSOR);
    const filters = parsed.filters;
    expect(buildCommercialRegisterHref(filters)).toBe(
      `/commercial?q=Anita&status=accepted&cursor=${encodeURIComponent(CURSOR)}`,
    );
    expect(buildCommercialRegisterHref(filters, { status: "issued" })).toBe(
      "/commercial?q=Anita&status=issued",
    );
    expect(buildCommercialRegisterHref(filters, { cursor: "" })).toBe(
      "/commercial?q=Anita&status=accepted",
    );
    expect(buildCommercialRegisterHref(filters, { cursor: CURSOR })).toContain(
      `cursor=${encodeURIComponent(CURSOR)}`,
    );
  });

  it("lists applied filter chips with names and removal hrefs", () => {
    const parsed = parseCommercialRegisterFilters({
      q: "Anita",
      status: "accepted",
      po_status: "approved",
      centre_id: CENTRE_ID,
      engineer_id: ENGINEER_ID,
      from_date: "2026-12-01",
      to_date: "2026-12-31",
      min_value: "100",
      max_value: "500",
    });
    const chips = activeCommercialFilters(parsed.filters, {
      centreNames: { [CENTRE_ID]: "Shree Diagnostics" },
    });
    expect(chips.map((chip) => [chip.key, chip.label, chip.value])).toEqual([
      ["q", "Search", "Anita"],
      ["status", "Quotation status", "Accepted"],
      ["po_status", "PO status", "PO approved"],
      ["centre_id", "Centre", "Shree Diagnostics"],
      ["engineer_id", "Engineer", ENGINEER_ID],
      ["from_date", "From", "2026-12-01"],
      ["to_date", "To", "2026-12-31"],
      ["min_value", "Min value", "₹100"],
      ["max_value", "Max value", "₹500"],
    ]);
    const statusChip = chips.find((chip) => chip.key === "status");
    expect(statusChip?.href).toBe(
      `/commercial?q=Anita&po_status=approved&centre_id=${CENTRE_ID}&engineer_id=${ENGINEER_ID}&from_date=2026-12-01&to_date=2026-12-31&min_value=100&max_value=500`,
    );
  });

  it("labels pending/amended quotes and versions accurately", () => {
    expect(
      quoteIdentifier({ number: "Q-2026-001", status: "issued", version: 1 }),
    ).toBe("Q-2026-001");
    expect(
      quoteIdentifier({ number: null, status: "pending_approval", version: 1 }),
    ).toBe("Pending approval · no number yet");
    expect(
      quoteIdentifier({ number: null, status: "draft", version: 2 }),
    ).toBe("Amended draft · no number yet");
    expect(
      quoteIdentifier({ number: null, status: "draft", version: 1 }),
    ).toBe("Draft · no number yet");
    expect(quoteVersionLabel(3)).toBe("v3");
    expect(formatConversionPercent(6250)).toBe("63%");
    expect(formatConversionPercent(10000)).toBe("100%");
    expect(formatConversionPercent(null)).toBe("—");
  });

  it("formats KPI cards from the summary", () => {
    const summary: CommercialRegisterSummary = {
      quotation_count: 4,
      accepted_count: 2,
      accepted_value_paise: 500000,
      po_approved_count: 1,
      po_approved_value_paise: 250000,
      accepted_with_po_count: 1,
      converted_bp: 5000,
      mismatch_count: 1,
      mismatch_total_paise: 2500,
      expiring_7d_count: 2,
      as_of_date: "2026-12-24",
    };
    const cards = commercialKpiCards(summary);
    expect(cards.map((card) => card.key)).toEqual([
      "accepted",
      "po-approved",
      "converted",
      "mismatches",
      "expiring",
    ]);
    expect(cards[0].value).toBe("₹5,000.00");
    expect(cards[0].detail).toBe("2 accepted quotations");
    expect(cards[1].value).toBe("₹2,500.00");
    expect(cards[2].value).toBe("50%");
    expect(cards[2].detail).toBe("1 of 2 accepted with an approved PO");
    expect(cards[3].value).toBe("1");
    expect(cards[3].detail).toContain("₹25.00");
    expect(cards[4].value).toBe("2");
    expect(cards[4].detail).toBe("As of 2026-12-24");
    const none = commercialKpiCards({
      ...summary,
      accepted_count: 0,
      accepted_value_paise: 0,
      converted_bp: null,
      accepted_with_po_count: 0,
      mismatch_count: 0,
      mismatch_total_paise: 0,
    });
    expect(none[2].value).toBe("—");
    expect(none[2].detail).toBe("No accepted quotations in this scope");
    expect(none[3].detail).toBe("PO values match quotations");
  });

  it("supports no-PO and pending_approval filters and direction-aware mismatch labels", () => {
    expect(PO_STATUS_OPTIONS.map((option) => option.value)).toContain("none");
    const parsed = parseCommercialRegisterFilters({
      po_status: "none",
      status: "issued",
    });
    expect(parsed.error).toBeNull();
    expect(parsed.filters.po_status).toBe("none");
    const chips = activeCommercialFilters(parsed.filters);
    expect(chips.find((chip) => chip.key === "po_status")?.value).toBe(
      "No PO yet",
    );
    expect(mismatchLabel(null)).toBeNull();
    expect(mismatchLabel(0)).toBe("Matches quotation");
    expect(mismatchLabel(2500)).toBe("PO higher by ₹25.00");
    expect(mismatchLabel(-2500)).toBe("PO lower by ₹25.00");
    expect(pdfStatusLabel("not_generated")).toBe("PDF not generated");
  });

  it("formats quote validity countdown/overdue and issued-anchored age", () => {
    const now = new Date("2026-12-24T10:00:00Z");
    expect(quoteValidityLabel(null, "issued", now)).toBeNull();
    const expired = quoteValidityLabel("2026-12-20", "expired", now);
    expect(expired?.label).toContain("Expired");
    expect(expired?.overdue).toBe(true);
    const overdue = quoteValidityLabel("2026-12-20", "issued", now);
    expect(overdue?.overdue).toBe(true);
    const today = quoteValidityLabel("2026-12-24", "accepted", now);
    expect(today?.label).toContain("Expires today");
    expect(today?.expiring).toBe(true);
    const soon = quoteValidityLabel("2026-12-29", "issued", now);
    expect(soon?.label).toContain("Expires in 5 days");
    const later = quoteValidityLabel("2027-01-31", "issued", now);
    expect(later?.label).toBe("Valid until 31 Jan 2027");

    expect(
      quoteAgeLabel(
        { issued_at: "2026-12-20T10:00:00Z", created_at: "2026-12-01T10:00:00Z" },
        now,
      ),
    ).toBe("Issued 20 Dec 2026 · 4 days old");
    expect(
      quoteAgeLabel(
        { issued_at: null, created_at: "2026-12-24T08:00:00Z" },
        now,
      ),
    ).toBe("Created 24 Dec 2026 · today");
  });
});

describe("MDA-113 quotation revision labels", () => {
  it("builds revised-from and superseded-by labels with safe fallbacks", () => {
    expect(
      quoteRevisionFromLabel({
        parent_quotation_id: "11111111-1111-4111-8111-111111111111",
        parent_number: "QTN-2026-0001",
        parent_version: 1,
      }),
    ).toBe("Revised from QTN-2026-0001 (v1)");
    expect(
      quoteRevisionFromLabel({
        parent_quotation_id: "11111111-1111-4111-8111-111111111111",
        parent_number: null,
        parent_version: null,
      }),
    ).toBe("Revised from quotation 11111111");
    expect(
      quoteRevisionFromLabel({
        parent_quotation_id: null,
        parent_number: null,
        parent_version: null,
      }),
    ).toBeNull();
    expect(
      quoteSupersededByLabel({
        superseded_by_quotation_id: "22222222-2222-4222-8222-222222222222",
        superseded_by_version: 2,
      }),
    ).toBe("Superseded by v2");
    expect(
      quoteSupersededByLabel({
        superseded_by_quotation_id: "22222222-2222-4222-8222-222222222222",
        superseded_by_version: null,
      }),
    ).toBe("Superseded by a newer version");
    expect(
      quoteSupersededByLabel({
        superseded_by_quotation_id: null,
        superseded_by_version: null,
      }),
    ).toBeNull();
  });
});
