// @vitest-environment jsdom
/**
 * G09 queue list/detail pages (MDA-073..078, MDA-090/096/097/099/100):
 * scoped tab counts, cursor pager, returnTo context, named outcome banner,
 * readiness checklist, duplicate warning and previous-requests panel.
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 404;
    code = "NOT_FOUND";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  AUDIT_ROLES: ["master_data_admin", "system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Master Data",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  }),
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound called");
  },
}));

vi.mock("@/app/(app)/queue/[id]/actions", () => ({
  decideAction: vi.fn(async () => ({
    error: null,
    fieldErrors: {},
    code: null,
  })),
}));

import type { ChangeRequest } from "@/domain/types";
import RequestPage from "../app/(app)/queue/[id]/page";
import QueuePage from "../app/(app)/queue/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const REQ_CREATE_ID = "11111111-1111-4111-8111-111111111111";
const REQ_UPDATE_ID = "22222222-2222-4222-8222-222222222222";
const PREV_REQUEST_ID = "33333333-3333-4333-8333-333333333333";

const pendingCreate: ChangeRequest = {
  id: REQ_CREATE_ID,
  centre_id: null,
  kind: "create",
  status: "pending",
  previous_values: null,
  proposed_values: {
    centre: { centre_name: "New Clinic", phones: ["+919876543210"] },
    address: { line1: "1 Road", district: "Pune", pin: "411001" },
  },
  reason: "New centre.",
  requester_user_id: "u-field",
  requester_name: "Rahul Sharma",
  requester_phone: "+919876543210",
  submission_id: null,
  reviewer_user_id: null,
  reviewer_name: null,
  decision_comment: null,
  created_at: "2026-12-01T09:00:00Z",
  decided_at: null,
  duplicate_candidate_id: null,
  duplicate_of_centre_id: null,
  readiness: {
    ready: false,
    blockers: ["CENTRE_CODE_EXISTS"],
    checks: [
      {
        key: "mandatory_fields",
        label: "Mandatory fields",
        status: "ok",
        detail: "All mandatory fields are present.",
      },
      {
        key: "centre_code",
        label: "Centre code",
        status: "blocked",
        detail: "Centre code NEW-01 already exists.",
      },
      {
        key: "duplicates",
        label: "Possible duplicates",
        status: "ok",
        detail: "No existing centre matches this proposal above the threshold.",
      },
    ],
    duplicates: [],
    duplicate_candidate_id: null,
    current_centre_version: null,
    expected_centre_version: null,
  },
};

const pendingUpdate: ChangeRequest = {
  ...pendingCreate,
  id: REQ_UPDATE_ID,
  centre_id: "centre-1",
  kind: "update",
  previous_values: {
    centre: { centre_name: "Shree Diagnostics" },
    address: {},
    centre_version: 1,
  },
  proposed_values: { changes: { centre_name: "Renamed Centre" } },
  readiness: {
    ready: false,
    blockers: ["STALE_CHANGE_REQUEST"],
    checks: [
      {
        key: "centre_version",
        label: "Centre version",
        status: "blocked",
        detail: "Centre is now version 2; this request was prepared for version 1.",
      },
    ],
    duplicates: [],
    duplicate_candidate_id: null,
    current_centre_version: 2,
    expected_centre_version: 1,
  },
};

const previousApproved: ChangeRequest = {
  ...pendingCreate,
  id: PREV_REQUEST_ID,
  centre_id: "centre-1",
  kind: "update",
  status: "approved",
  reason: "Rename.",
  reviewer_user_id: "admin-1",
  reviewer_name: "Meera Joshi",
  decision_comment: "Approved rename.",
  decided_at: "2026-12-04T10:00:00Z",
  readiness: null,
};

const centreRecord = {
  id: "centre-1",
  centre_name: "Shree Diagnostics",
  centre_code: "SHREE-01",
  owner_name: "Dr. A. Kulkarni",
  contact_name: null,
  phones: ["+919876543210"],
  services: ["CT scan"],
  working_hours: "9 AM to 8 PM",
  status: "active",
  version: 2,
  latitude: 18.5,
  longitude: 73.8,
  approved_at: "2026-12-05T10:00:00Z",
  address: {
    id: "addr-1",
    line1: "12 MG Road",
    line2: null,
    locality: "Shivajinagar",
    district: "Pune",
    state: "Maharashtra",
    pin: "411001",
    post_office: "Pune City",
    post_office_name: "Pune City",
    latitude: null,
    longitude: null,
    verification_status: "confirmed",
  },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiPost.mockReset();
  mocks.apiPost.mockResolvedValue({ threshold: 0.55, candidates: [] });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderElement(element: ReactElement) {
  await act(async () => {
    root.render(element);
  });
}

describe("G09 queue list page", () => {
  it("shows scoped tab counts, truthful header, returnTo links and cursor pager", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/change-requests?status=pending&limit=50") {
        return {
          items: [pendingCreate],
          next_cursor: "cursor-2",
          counts: { pending: 12, approved: 3, returned: 1, rejected: 2 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);

    const headerMeta = container.querySelector(".page-header-meta")?.textContent;
    expect(headerMeta ?? container.textContent).toContain("12");
    expect(container.textContent).not.toContain("1 pending");
    const tabs = Array.from(container.querySelectorAll(".filters a")).map(
      (anchor) => anchor.textContent?.trim(),
    );
    expect(tabs).toEqual([
      "Pending (12)",
      "Approved (3)",
      "Returned (1)",
      "Rejected (2)",
    ]);
    const row = container.querySelector("a.queue-row");
    expect(row?.getAttribute("href")).toContain(
      `returnTo=${encodeURIComponent("/queue?status=pending")}`,
    );
    const pagerLinks = Array.from(container.querySelectorAll(".ledger-pager a"));
    expect(
      pagerLinks.some(
        (link) =>
          link.getAttribute("href") ===
          "/queue?status=pending&cursor=cursor-2",
      ),
    ).toBe(true);
    expect(container.textContent).toContain("1 shown of 12");
  });

  it("shows Newest first when paging with a cursor", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (
        path === "/v1/change-requests?status=approved&limit=50&cursor=cur-1"
      ) {
        return {
          items: [previousApproved],
          next_cursor: null,
          counts: { pending: 0, approved: 1, returned: 0, rejected: 0 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({ status: "approved", cursor: "cur-1" }),
    })) as ReactElement;
    await renderElement(element);
    const links = Array.from(container.querySelectorAll(".ledger-pager a"));
    expect(
      links.some(
        (link) => link.getAttribute("href") === "/queue?status=approved",
      ),
    ).toBe(true);
  });

  it("names the decided request with centre/request links and pending count", async () => {
    const approvedRequest: ChangeRequest = {
      ...pendingCreate,
      status: "approved",
      centre_id: "centre-1",
      duplicate_of_centre_id: null,
      readiness: null,
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/change-requests?status=pending&limit=50") {
        return {
          items: [],
          next_cursor: null,
          counts: { pending: 5, approved: 1, returned: 0, rejected: 0 },
        };
      }
      if (path === `/v1/change-requests/${REQ_CREATE_ID}`) {
        return approvedRequest;
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({
        decided: "approve",
        request: REQ_CREATE_ID,
      }),
    })) as ReactElement;
    await renderElement(element);
    const banner = container.querySelector("#queue-result");
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain("New Clinic");
    expect(banner?.textContent).toContain("approved");
    expect(banner?.textContent).toContain("Back to pending (5 left)");
    const links = Array.from(banner?.querySelectorAll("a") ?? []);
    expect(
      links.some((link) => link.getAttribute("href") === "/centres/centre-1"),
    ).toBe(true);
  });
});

describe("G09 queue detail page", () => {
  it("renders the readiness checklist and disables Approve on red blockers", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === `/v1/change-requests/${REQ_CREATE_ID}`) {
        return pendingCreate;
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await RequestPage({
      params: Promise.resolve({ id: REQ_CREATE_ID }),
      searchParams: Promise.resolve({
        returnTo: "/queue?status=approved&cursor=cur-1",
      }),
    })) as ReactElement;
    await renderElement(element);

    const crumb = container.querySelector(".crumb a");
    expect(crumb?.getAttribute("href")).toBe(
      "/queue?status=approved&cursor=cur-1",
    );
    expect(container.textContent).toContain("Approval readiness");
    expect(container.textContent).toContain("Blocked");
    expect(container.textContent).toContain("Centre code NEW-01 already exists.");
    const approve = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Approve",
    ) as HTMLButtonElement | undefined;
    expect(approve).toBeDefined();
    expect(approve?.disabled).toBe(true);
  });

  it("shows stored duplicate candidate, centre version, last approved change and audit link", async () => {
    const updateWithDuplicate = {
      ...pendingUpdate,
      duplicate_candidate_id: "centre-existing",
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === `/v1/change-requests/${REQ_UPDATE_ID}`) {
        return updateWithDuplicate;
      }
      if (path === "/v1/centres/centre-1") return centreRecord;
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return {
          items: [pendingUpdate, previousApproved],
          next_cursor: null,
          counts: {},
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    mocks.apiPost.mockResolvedValue({ threshold: 0.55, candidates: [] });
    const element = (await RequestPage({
      params: Promise.resolve({ id: REQ_UPDATE_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain("Previous requests for this centre");
    expect(container.textContent).toContain("v2 · this request prepared for v1");
    expect(container.textContent).toContain("Stale — centre is now v2");
    expect(container.textContent).toContain("Approved rename.");
    expect(container.textContent).toContain("Requester flagged a possible duplicate");
    const links = Array.from(container.querySelectorAll("a"));
    expect(
      links.some(
        (link) =>
          link.getAttribute("href") ===
          "/audit?entity=centre&entity_id=centre-1",
      ),
    ).toBe(true);
  });
});
