// @vitest-environment jsdom
/**
 * G10 / MDA-026/301: read-only equipment & service history page linked from
 * the review queue, with role-gated ticket/attachment links and no raw IDs.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  notFound: vi.fn(),
  session: {
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["system_admin"],
  },
}));

vi.mock("next/navigation", () => ({
  notFound: () => mocks.notFound(),
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code = "UNKNOWN";
    constructor(message: string, status = 500) {
      super(message);
      this.status = status;
    }
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  MODEL_REVIEW_ROLES: ["master_data_admin", "system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import EquipmentHistoryPage from "../app/(app)/equipment/[id]/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const history = {
  equipment: {
    id: "eq-1",
    centre_id: "centre-1",
    centre_name: "Shree Diagnostics",
    make: "Anita",
    model_id: "m1",
    model_name: "Anita CT 64",
    model_code: "ANITA-CT-64",
    model_text: "Anita CT 64",
    serial_number: "ANITA-1",
    asset_ref: "AST-99",
    status: "active",
    install_date: "2024-04-12",
    warranty_until: "2027-04-11",
    nameplate_attachment_id: "att-nameplate",
    model_review_state: "approved",
    model_review_note: "Matched on the nameplate photo.",
    model_reviewed_by: "user-1",
    model_reviewed_by_name: "Meera Joshi",
    model_reviewed_at: "2026-12-20T10:00:00Z",
    created_by: "user-9",
    created_by_name: "Field Engineer",
    created_at: "2026-12-01T10:15:00Z",
  },
  tickets: [
    {
      id: "ticket-1",
      code: "TKT-100",
      status: "completed",
      service_type_code: "amc",
      service_type_label: "AMC",
      visitor_name: "Rahul Sharma",
      verification_status: "verified",
      job_outcome: "complete",
      feedback_rating: 5,
      feedback_text: "Great service.",
      completion_notes: "Replaced the filter.",
      created_at: "2026-12-02T09:00:00Z",
      completed_at: "2026-12-02T12:00:00Z",
      materials: [
        {
          id: "txn-1",
          material_code: "FILTER-01",
          material_name: "CT filter",
          transaction_type: "used",
          quantity: 1,
          unit: "pcs",
          status: "approved",
        },
      ],
      attachments: [
        {
          id: "att-1",
          kind: "completion_evidence",
          original_filename: "after.png",
        },
      ],
      events: [
        {
          id: "evt-1",
          event_type: "ticket.completed",
          from_status: "in_progress",
          to_status: "completed",
          comment: "Done",
          created_at: "2026-12-02T12:00:00Z",
        },
      ],
    },
  ],
  ticket_count: 1,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.notFound.mockReset();
  mocks.notFound.mockImplementation(() => {
    throw new Error("NEXT_NOT_FOUND");
  });
  mocks.session.roles = ["system_admin"];
  mocks.apiGet.mockResolvedValue(history);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderPage() {
  const element = (await EquipmentHistoryPage({
    params: Promise.resolve({ id: "eq-1" }),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

function text() {
  return container.textContent?.replace(/\s+/g, " ") ?? "";
}

describe("EquipmentHistoryPage G10", () => {
  it("renders equipment facts and linked service history with ticket links for ticket approvers", async () => {
    await renderPage();
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/equipment/eq-1/history",
      "+919812345678",
    );
    const pageText = text();
    expect(pageText).toContain("Equipment & service history");
    expect(pageText).toContain("Anita · Anita CT 64 · SN ANITA-1");
    expect(pageText).toContain("Shree Diagnostics");
    expect(pageText).toContain("AST-99");
    expect(pageText).toContain("Matched on the nameplate photo.");
    expect(pageText).toContain("Service history (1)");
    expect(pageText).toContain("TKT-100");
    expect(pageText).toContain("Replaced the filter.");
    expect(pageText).toContain("FILTER-01");
    expect(pageText).toContain("5/5");
    expect(pageText).toContain("Timeline (1 events)");
    expect(
      container.querySelector('a[href="/tickets/ticket-1"]')?.textContent,
    ).toBe("TKT-100");
    expect(
      container.querySelector('a[href="/api/attachments/att-1"]')?.textContent,
    ).toBe("after.png");
    expect(
      container.querySelector('a[href="/centres/centre-1"]')?.textContent,
    ).toBe("Shree Diagnostics");
    expect(
      container.querySelector('a[href="/api/attachments/att-nameplate"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('a[href="/equipment/review?equipment=eq-1"]'),
    ).not.toBeNull();
  });

  it("hides ticket and ticket-attachment links from master-data reviewers who cannot open tickets", async () => {
    mocks.session.roles = ["master_data_admin"];
    await renderPage();
    expect(container.querySelector('a[href^="/tickets/"]')).toBeNull();
    expect(container.querySelector('a[href="/api/attachments/att-1"]')).toBeNull();
    expect(text()).toContain("TKT-100");
    expect(text()).toContain("after.png");
    expect(
      container.querySelector('a[href="/api/attachments/att-nameplate"]'),
    ).not.toBeNull();
  });

  it("shows an empty history state when no linked tickets are visible", async () => {
    mocks.apiGet.mockResolvedValue({ ...history, tickets: [], ticket_count: 0 });
    await renderPage();
    expect(text()).toContain("No linked service tickets visible");
    expect(text()).toContain("Service history (0)");
  });

  it("calls notFound for a missing equipment record", async () => {
    const { ApiError } = await import("@/infrastructure/api");
    mocks.apiGet.mockRejectedValueOnce(
      new ApiError("Equipment not found", 404),
    );
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalled();
  });
});
