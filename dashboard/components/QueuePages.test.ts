// @vitest-environment jsdom
/**
 * G09 queue list/detail pages (MDA-073..078, MDA-090/096/097/099/100):
 * scoped tab counts, cursor pager, returnTo context, named outcome banner,
 * readiness checklist, duplicate warning and previous-requests panel.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  session: {
    userId: "user-1",
    name: "Master Data",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  },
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
  requireRole: async () => mocks.session,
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
  mocks.session.roles = ["master_data_admin"];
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
      if (path === "/v1/change-requests?status=pending&order=oldest&limit=50") {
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

    const evidenceHeader = container.querySelector(".page-meta");
    expect(evidenceHeader?.querySelector(".queue-meta-count")?.textContent).toBe(
      "12",
    );
    expect(evidenceHeader?.querySelector(".meta-label")?.textContent).toBe(
      "pending approvals",
    );
    expect(evidenceHeader?.textContent).not.toContain("1 pending");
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
      `returnTo=${encodeURIComponent("/queue?status=pending&order=oldest")}`,
    );
    const pagerLinks = Array.from(container.querySelectorAll(".ledger-pager a"));
    expect(
      pagerLinks.some(
        (link) =>
          link.getAttribute("href") ===
          "/queue?status=pending&order=oldest&cursor=cursor-2",
      ),
    ).toBe(true);
    expect(container.textContent).toContain("1 shown of 12");
  });

  it("renders priority cards from existing counts without unavailable metrics or extra calls", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/change-requests?status=pending&order=oldest&limit=50") {
        return {
          items: [pendingCreate],
          next_cursor: null,
          counts: { pending: 12, approved: 3, returned: 4, rejected: 1 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);
    expect(mocks.apiGet).toHaveBeenCalledTimes(1);
    const summary = container.querySelector(".queue-priority-summary");
    expect(summary).not.toBeNull();
    const cards = Array.from(summary?.querySelectorAll(".priority-summary-card") ?? []);
    expect(cards).toHaveLength(2);
    expect(cards[0]?.textContent).toContain("Pending approvals");
    expect(cards[0]?.querySelector(".priority-summary-value")?.textContent).toBe(
      "12",
    );
    expect(cards[1]?.textContent).toContain(
      "Returned awaiting new submission",
    );
    expect(cards[1]?.querySelector(".priority-summary-value")?.textContent).toBe(
      "4",
    );
    expect(cards[1]?.textContent).toContain(
      "Field team must submit a fresh request",
    );
    // Metrics the backend does not return stay omitted (approved Q3 option A).
    expect(summary?.textContent).not.toContain("Oldest waiting");
    expect(summary?.textContent).not.toContain("possible duplicate");
    expect(container.querySelector("a.queue-row")).not.toBeNull();
  });

  it("shows zero priority card counts when counts are absent", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [],
      next_cursor: null,
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);
    const values = Array.from(
      container.querySelectorAll(".priority-summary-value"),
    ).map((node) => node.textContent);
    expect(values).toEqual(["0", "0"]);
  });

  it("shows Newest first when paging with a cursor", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (
        path ===
        "/v1/change-requests?status=approved&order=newest&cursor=cur-1&limit=50"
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
        (link) =>
          link.getAttribute("href") ===
          "/queue?status=approved&order=newest",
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
      if (path === "/v1/change-requests?status=pending&order=oldest&limit=50") {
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
    expect(banner?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(banner);
    expect(container.textContent).toContain("How decisions work");
    expect(container.textContent).toContain(
      "Centre proposals and updates are reviewed here.",
    );
    expect(banner?.textContent).toContain("New Clinic");
    expect(banner?.textContent).toContain("approved");
    expect(banner?.textContent).toContain("Requester notified:");
    expect(banner?.textContent).toContain("+91 ******3210");
    expect(banner?.textContent).not.toContain("+919876543210");
    expect(banner?.textContent).toContain("Back to pending (5 left)");
    const links = Array.from(banner?.querySelectorAll("a") ?? []);
    expect(
      links.some((link) => link.getAttribute("href") === "/centres/centre-1"),
    ).toBe(true);
  });

  it("focuses the queue error banner with a programmatic tab stop", async () => {
    mocks.apiGet.mockRejectedValue(new Error("Queue unavailable"));
    const element = (await QueuePage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);
    const banner = container.querySelector('.banner-error[role="alert"]');
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(banner);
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
    expect(container.textContent).toContain("What each decision does");
    expect(container.textContent).toContain(
      "Return for correction: requires a note",
    );
    const approve = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Approve",
    ) as HTMLButtonElement | undefined;
    expect(approve).toBeDefined();
    expect(approve?.disabled).toBe(true);
  });

  it("shows pending queue position and Next pending request action (MDA-083)", async () => {
    const positioned: ChangeRequest = {
      ...pendingCreate,
      queue_position: 3,
      queue_total: 12,
      next_pending_request_id: REQ_UPDATE_ID,
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === `/v1/change-requests/${REQ_CREATE_ID}`) {
        return positioned;
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await RequestPage({
      params: Promise.resolve({ id: REQ_CREATE_ID }),
      searchParams: Promise.resolve({ returnTo: "/queue?status=pending" }),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain("Queue 3 of 12");
    expect(container.textContent).toContain("3 of 12 pending");
    const nextLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.includes("Next pending request"),
    );
    expect(nextLink?.getAttribute("href")).toBe(
      `/queue/${REQ_UPDATE_ID}?returnTo=${encodeURIComponent(
        "/queue?status=pending",
      )}`,
    );
  });

  it("treats the final pending request as having no next item (MDA-083)", async () => {
    const last: ChangeRequest = {
      ...pendingCreate,
      queue_position: 12,
      queue_total: 12,
      next_pending_request_id: null,
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === `/v1/change-requests/${REQ_CREATE_ID}`) {
        return last;
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await RequestPage({
      params: Promise.resolve({ id: REQ_CREATE_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain("Queue 12 of 12");
    expect(container.textContent).toContain(
      "This is the last request in the pending queue.",
    );
    expect(
      Array.from(container.querySelectorAll("a")).some((anchor) =>
        anchor.textContent?.includes("Next pending request"),
      ),
    ).toBe(false);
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

describe("G09 queue P1 filters, row facts, empty states and detail context", () => {
  it("forwards filters/order, shows chips and row facts including 48h cue", async () => {
    const oldDate = new Date(Date.now() - 50 * 3600 * 1000).toISOString();
    const agedUpdate: ChangeRequest = {
      ...pendingUpdate,
      created_at: oldDate,
      age_hours: 50,
      evidence_count: 2,
      previous_values: {
        centre: { centre_name: "Shree Diagnostics", centre_code: "SHREE-01" },
        address: {},
        centre_version: 1,
      },
      proposed_values: {
        changes: {
          centre_name: "Renamed Centre",
          phones: ["+919876543210"],
        },
        address: { pin: "411002" },
      },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (
        path ===
        "/v1/change-requests?status=pending&order=oldest&kind=update&q=Shree&requester_phone=%2B919876543210&limit=50"
      ) {
        return {
          items: [agedUpdate],
          next_cursor: null,
          counts: { pending: 1, approved: 0, returned: 0, rejected: 0 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({
        status: "pending",
        kind: "update",
        q: "Shree",
        requester_phone: "+919876543210",
      }),
    })) as ReactElement;
    await renderElement(element);
    expect(container.textContent).toContain(
      "Update: Shree Diagnostics (SHREE-01)",
    );
    expect(container.textContent).toContain("Phones");
    expect(container.textContent).toContain("Centre name");
    expect(container.textContent).toContain("Evidence: 2");
    expect(container.textContent).toContain(">48h old");
    expect(container.querySelector(".queue-age-old")).not.toBeNull();
    const time = container.querySelector(".queue-age time") as HTMLTimeElement;
    expect(time.getAttribute("title")).toContain("UTC:");
    const chips = Array.from(
      container.querySelectorAll(".queue-active-filters .filter-chip"),
    ).map((chip) => chip.textContent?.trim());
    expect(chips).toEqual([
      "Type: Update ×",
      "Search: Shree ×",
      "Requester: +919876543210 ×",
    ]);
    const clear = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Clear all",
    );
    expect(clear?.getAttribute("href")).toBe("/queue?status=pending&order=oldest");
  });

  it("shows status-specific empty states without new-proposal copy on approved", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/change-requests?status=approved&order=newest&limit=50") {
        return {
          items: [],
          next_cursor: null,
          counts: { pending: 0, approved: 0, returned: 0, rejected: 0 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({ status: "approved" }),
    })) as ReactElement;
    await renderElement(element);
    expect(container.textContent).toContain("No approved requests yet");
    expect(container.textContent).not.toContain("New centre proposals arrive here");
    expect(container.textContent).not.toContain("waiting for a decision");
    expect(container.textContent).toContain(
      "Centre proposals and updates approved by reviewers.",
    );
    expect(
      container.querySelector('nav[aria-label="Change request status"]'),
    ).not.toBeNull();
    expect(
      Array.from(container.querySelectorAll("a")).some(
        (anchor) => anchor.getAttribute("href") === "/queue?status=pending",
      ),
    ).toBe(true);
  });

  it("shows returned loop state, return note, decided-by and Received header", async () => {
    const returnedRequest: ChangeRequest = {
      ...previousApproved,
      status: "returned",
      reviewer_name: "Meera Joshi",
      decision_comment: "Fix the working hours format.",
      decided_at: "2026-12-04T10:00:00Z",
      superseded_by_request_id: "44444444-4444-4444-8444-444444444444",
      previous_values: {
        centre: { centre_name: "Shree Diagnostics", centre_code: "SHREE-01" },
        address: {},
        centre_version: 1,
      },
      proposed_values: {
        changes: { working_hours: "8 AM to 8 PM" },
      },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/change-requests?status=returned&order=newest&limit=50") {
        return {
          items: [returnedRequest],
          next_cursor: null,
          counts: { pending: 0, approved: 0, returned: 1, rejected: 0 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await QueuePage({
      searchParams: Promise.resolve({ status: "returned" }),
    })) as ReactElement;
    await renderElement(element);
    expect(container.querySelector(".queue-head")?.textContent).toContain(
      "Received",
    );
    expect(container.textContent).toContain("New proposal received");
    expect(container.textContent).toContain("Return note: Fix the working hours format.");
    expect(container.textContent).toContain("Decided by Meera Joshi");
    const related = Array.from(container.querySelectorAll(".queue-row-related a"));
    expect(
      related.some((link) =>
        link.getAttribute("href")?.startsWith("/queue/44444444-4444-4444-8444-444444444444"),
      ),
    ).toBe(true);
  });

  it("identifies pending updates, links the centre and shows tax/mandatory labels", async () => {
    const updateWithTax: ChangeRequest = {
      ...pendingUpdate,
      previous_values: {
        centre: {
          centre_name: "Shree Diagnostics",
          centre_code: "SHREE-01",
          gstin: "GSTIN-MASKED-27",
          pan_masked: "ABCDE****F",
          pan_present: true,
        },
        address: {},
        centre_version: 1,
      },
      proposed_values: {
        changes: {
          gstin: "GSTIN-MASKED-27",
          pan_masked: "ABCDE****F",
          pan_present: true,
          centre_name: "Renamed Centre",
        },
        address: { district: "Pune", pin: "411001" },
      },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === `/v1/change-requests/${REQ_UPDATE_ID}`) return updateWithTax;
      if (path === "/v1/centres/centre-1") return centreRecord;
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    mocks.apiPost.mockResolvedValue({ threshold: 0.55, candidates: [] });
    const element = (await RequestPage({
      params: Promise.resolve({ id: REQ_UPDATE_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);
    expect(container.querySelector(".page-title")?.textContent).toBe(
      "Update: Shree Diagnostics (SHREE-01)",
    );
    expect(
      Array.from(container.querySelectorAll("a")).some(
        (anchor) => anchor.getAttribute("href") === "/centres/centre-1",
      ),
    ).toBe(true);
    expect(container.textContent).toContain("District");
    expect(container.textContent).toContain("Pune");
    expect(container.textContent).toContain("GSTIN");
    expect(container.textContent).toContain("PAN (masked)");
    expect(container.textContent).toContain("ABCDE****F");
    expect(container.textContent).toContain(
      "No other close matches in the approved master for this update.",
    );
    expect(container.textContent).not.toContain("This looks like a new centre.");
    expect(
      container.querySelector(".queue-panel-evidence"),
    ).not.toBeNull();
  });
});

describe("MDA-311 queue header meta typography", () => {
  const cssPath = [
    resolve(process.cwd(), "app", "globals.css"),
    resolve(process.cwd(), "dashboard", "app", "globals.css"),
  ].find((candidate) => existsSync(candidate));
  if (!cssPath) throw new Error("globals.css not found from the test cwd");
  const css = readFileSync(cssPath, "utf8");

  it("styles the queue count larger and darker than its label", () => {
    expect(css).toMatch(
      /\.queue-meta-count\s*\{[^}]*color:\s*var\(--ink\)[^}]*font-size:\s*17px[^}]*font-weight:\s*600/,
    );
    expect(css).toMatch(
      /\.page-meta \.queue-meta-count \+ \.meta-label\s*\{[^}]*font-size:\s*11\.5px/,
    );
  });
});

describe('G09 queue decision summary enrichment (MDA-087/MDA-104/MDA-105)', () => {
  it("enriches an approved decision summary with version, phone verification note, audit link and masked requester", async () => {
    mocks.session.roles = ["system_admin"];
    const approvedPhoneUpdate: ChangeRequest = {
      ...pendingUpdate,
      requester_phone: "+919812345678",
      status: "approved",
      reviewer_name: "Meera Joshi",
      decision_comment: "Approved new phone.",
      decided_at: "2026-12-04T10:00:00Z",
      readiness: null,
      previous_values: {
        centre: {
          centre_name: "Shree Diagnostics",
          phones: ["+919876543210"],
        },
        address: {},
        centre_version: 1,
      },
      proposed_values: {
        changes: { phones: ["+919700000001"] },
      },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === `/v1/change-requests/${REQ_UPDATE_ID}`) {
        return approvedPhoneUpdate;
      }
      if (path === "/v1/centres/centre-1") return centreRecord;
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [approvedPhoneUpdate], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await RequestPage({
      params: Promise.resolve({ id: REQ_UPDATE_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);
    const summary = container.querySelector(".decision-summary") as HTMLElement;
    expect(summary.textContent).toContain("Resulting centre version");
    expect(summary.textContent).toContain("v2");
    expect(summary.textContent).toContain(
      "Phone numbers changed in this approved update",
    );
    expect(summary.textContent).toContain("Requester notified");
    expect(summary.textContent).toContain("+91 ******5678");
    expect(summary.textContent).not.toContain("+919812345678");
    expect(
      summary.querySelector(
        `a[href="/audit?entity=change_request&entity_id=${REQ_UPDATE_ID}"]`,
      ),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("+919812345678");
  });
});
