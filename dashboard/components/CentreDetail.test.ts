// @vitest-environment jsdom
/**
 * G09 centre detail (MDA-098/MDA-099): Propose correction form with current
 * vs proposed values and inline errors, contact-verification panel with
 * approver-only actions, version/last-approved/change-request history.
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  roles: ["master_data_admin"] as string[],
  proposeCorrectionAction: vi.fn(),
  issueContactVerificationAction: vi.fn(),
  verifyContactVerificationAction: vi.fn(),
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
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  CENTRE_ROLES: [
    "reporting_manager",
    "master_data_admin",
    "inventory_user",
    "system_admin",
  ],
  requireRole: async () => ({
    userId: "user-1",
    name: "Test User",
    phone: "+919700000001",
    roles: mocks.roles,
  }),
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound called");
  },
}));

vi.mock("@/app/(app)/centres/[id]/actions", () => ({
  proposeCorrectionAction: (...args: unknown[]) =>
    mocks.proposeCorrectionAction(...args),
  issueContactVerificationAction: (...args: unknown[]) =>
    mocks.issueContactVerificationAction(...args),
  verifyContactVerificationAction: (...args: unknown[]) =>
    mocks.verifyContactVerificationAction(...args),
}));

import { INITIAL_CONTACT_VERIFICATION_STATE } from "@/lib/centre-correction";
import CentrePage from "../app/(app)/centres/[id]/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const centre = {
  id: "centre-1",
  centre_name: "Shree Diagnostics",
  centre_code: "SHREE-01",
  owner_name: "Dr. A. Kulkarni",
  contact_name: "Reception",
  phones: ["+919876543210"],
  services: ["CT scan", "X-ray"],
  working_hours: "9 AM to 8 PM",
  gstin: "GSTIN-NOT-SET",
  pan_masked: "ABCDE****F",
  status: "active",
  version: 2,
  latitude: 18.5,
  longitude: 73.8,
  approved_at: "2026-12-05T10:00:00Z",
  updated_at: "2026-12-06T10:00:00Z",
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

const verificationPending = {
  centre_id: "centre-1",
  status: "pending",
  verified: false,
  masked_phone: "***3210",
  verified_at: null,
  expires_at: "2026-12-24T10:00:00Z",
  attempts_remaining: 4,
  allowed_actions: ["issue_contact_code", "view_centre"],
};

const previousRequest = {
  id: "33333333-3333-4333-8333-333333333333",
  centre_id: "centre-1",
  kind: "update",
  status: "approved",
  previous_values: null,
  proposed_values: {},
  reason: "Rename.",
  requester_user_id: "u-1",
  requester_name: "Rahul",
  requester_phone: "+919876543210",
  submission_id: null,
  reviewer_user_id: "admin-1",
  reviewer_name: "Meera Joshi",
  decision_comment: "Approved rename.",
  created_at: "2026-12-03T10:00:00Z",
  decided_at: "2026-12-04T10:00:00Z",
};

const pendingUpdateRequest = {
  ...previousRequest,
  id: "44444444-4444-4444-8444-444444444444",
  status: "pending",
  previous_values: {
    centre: { centre_name: "Shree Diagnostics" },
    address: { pin: "411001" },
    centre_version: 2,
  },
  proposed_values: {
    changes: { centre_name: "Shree Diagnostics & Imaging" },
    address: { pin: "411002" },
  },
  reason: "Signboard shows a new name and PIN.",
  reviewer_user_id: null,
  reviewer_name: null,
  decision_comment: null,
  created_at: "2026-12-06T10:00:00Z",
  decided_at: null,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.roles = ["master_data_admin"];
  mocks.apiGet.mockReset();
  mocks.apiPost.mockReset();
  mocks.proposeCorrectionAction.mockReset();
  mocks.issueContactVerificationAction.mockReset();
  mocks.verifyContactVerificationAction.mockReset();
  mocks.proposeCorrectionAction.mockResolvedValue({
    error: null,
    fieldErrors: {},
    code: null,
  });
  mocks.issueContactVerificationAction.mockResolvedValue({
    ...INITIAL_CONTACT_VERIFICATION_STATE,
  });
  mocks.verifyContactVerificationAction.mockResolvedValue({
    ...INITIAL_CONTACT_VERIFICATION_STATE,
  });
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path === "/v1/centres/centre-1") return centre;
    if (path === "/v1/centres/centre-1/contact-verification") {
      return verificationPending;
    }
    if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
      return { items: [previousRequest], next_cursor: null, counts: {} };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderPage(searchParams: Record<string, string> = {}) {
  const element = (await CentrePage({
    params: Promise.resolve({ id: "centre-1" }),
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

function input(id: string): HTMLInputElement {
  const found = container.querySelector(`#${id}`) as HTMLInputElement | null;
  if (!found) throw new Error(`missing input ${id}`);
  return found;
}

function buttonByText(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

async function typeInput(id: string, value: string) {
  const target = input(id);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function typeTextarea(id: string, value: string) {
  const target = container.querySelector(`#${id}`) as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("G09 centre detail page", () => {
  it("renders correction form, verification panel, version/history and banner", async () => {
    await renderPage({ correction: "1" });
    expect(container.textContent).toContain("Correction request submitted");
    expect(container.textContent).toContain("Propose correction");
    expect(input("correction-centre_name").value).toBe("Shree Diagnostics");
    expect(container.textContent).toContain("Current: Shree Diagnostics");
    expect(input("correction-pin").value).toBe("411001");
    expect(container.textContent).toContain("Contact verification");
    expect(container.textContent).toContain("Code pending");
    expect(input("contact-verify-phone").value).toBe("+919876543210");
    expect(container.textContent).toContain("v2");
    expect(container.textContent).toContain(
      "SHREE-01 · 12 MG Road · Pune · PIN 411001",
    );
    expect(container.textContent).toContain("Tax identity");
    expect(container.textContent).toContain("GSTIN");
    expect(container.textContent).toContain("GSTIN-NOT-SET");
    expect(container.textContent).toContain("PAN");
    expect(container.textContent).toContain("ABCDE****F");
    expect(container.textContent).toContain("Post Office");
    expect(container.textContent).not.toContain("Post office name");
    expect(container.textContent).toContain("Last approved");
    expect(container.textContent).toContain("Approved rename.");
    const auditLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) =>
        anchor.getAttribute("href") ===
        "/audit?entity=centre&entity_id=centre-1",
    );
    expect(auditLink).toBeTruthy();

    const terms = Array.from(container.querySelectorAll("dt"));
    const addressTerm = terms.find(
      (term) => term.textContent?.trim() === "Address verification",
    );
    expect(addressTerm).toBeTruthy();
    expect(addressTerm?.nextElementSibling?.textContent?.trim()).toBe(
      "Confirmed",
    );
    expect(terms.map((term) => term.textContent?.trim())).not.toContain(
      "Verification",
    );
  });

  it("renders actionable phones, map directions, verification help and readable service labels (WA-005)", async () => {
    await renderPage();
    const phoneLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.getAttribute("href") === "tel:+919876543210",
    );
    expect(phoneLink?.textContent?.trim()).toBe("+91 98765 43210");
    const directions = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.includes("Get directions"),
    );
    expect(directions?.getAttribute("href")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=18.5,73.8",
    );
    expect(directions?.getAttribute("target")).toBe("_blank");
    expect(directions?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(container.textContent).toContain(
      "Confirmed: the address was verified against centre evidence or an approved correction.",
    );
    expect(container.textContent).toContain("CT scan");
    expect(container.textContent).toContain("X-ray");
    expect(
      container.querySelector('ul[aria-label="Services offered"]'),
    ).toBeTruthy();
  });

  it("handles missing phones, coordinates, services and verification status gracefully (WA-005)", async () => {
    const sparseCentre = {
      ...centre,
      phones: [],
      services: [],
      latitude: null,
      longitude: null,
      address: {
        ...centre.address,
        latitude: null,
        longitude: null,
        verification_status: null,
      },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return sparseCentre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verificationPending;
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(
      Array.from(container.querySelectorAll("a")).some((anchor) =>
        (anchor.getAttribute("href") ?? "").startsWith("tel:"),
      ),
    ).toBe(false);
    expect(container.textContent).not.toContain("Get directions");
    expect(container.textContent).toContain("No services recorded.");
    expect(container.textContent).toContain(
      "No address verification status has been recorded.",
    );
  });

  it("shows a distinct Address verification label and separate contact verification status", async () => {
    mocks.roles = ["inventory_user"];
    const unverifiedCentre = {
      ...centre,
      address: { ...centre.address, verification_status: "unverified" },
    };
    const verifiedContact = {
      centre_id: "centre-1",
      status: "verified",
      verified: true,
      masked_phone: "***3210",
      verified_at: "2026-12-06T10:00:00Z",
      expires_at: null,
      attempts_remaining: null,
      allowed_actions: ["view_centre"],
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return unverifiedCentre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verifiedContact;
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();

    const terms = Array.from(container.querySelectorAll("dt"));
    const addressTerm = terms.find(
      (term) => term.textContent?.trim() === "Address verification",
    );
    expect(addressTerm?.nextElementSibling?.textContent?.trim()).toBe(
      "Unverified",
    );
    expect(terms.map((term) => term.textContent?.trim())).not.toContain(
      "Verification",
    );
    expect(container.textContent).toContain("Contact verification");
    expect(container.textContent).toContain("Verified");
    expect(container.textContent).toContain("***3210");
    expect(container.textContent).not.toContain("Send verification code");
    expect(container.textContent).not.toContain("unverified");
  });

  it("renders verified-at, masked phone, expiry and attempts for contact verification separately from address verification", async () => {
    await renderPage();

    const kvValue = (label: string) => {
      const term = Array.from(container.querySelectorAll("dt")).find(
        (item) => item.textContent?.trim() === label,
      );
      return term?.nextElementSibling?.textContent?.trim() ?? null;
    };
    expect(kvValue("Address verification")).toBe("Confirmed");
    expect(kvValue("Status")).toBe("Code pending");
    expect(kvValue("Verified phone")).toBe("***3210");
    expect(kvValue("Attempts remaining")).toBe("4");
    expect(kvValue("Code expires")).toContain("24 Dec 2026");
    expect(kvValue("Code expires")).toContain("3:30 pm");

    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return {
          ...verificationPending,
          status: "verified",
          verified: true,
          verified_at: "2026-12-06T10:00:00Z",
          expires_at: null,
          attempts_remaining: null,
        };
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(kvValue("Status")).toBe("Verified");
    expect(kvValue("Verified phone")).toBe("***3210");
    expect(kvValue("Verified")).toContain("6 Dec 2026");
    expect(kvValue("Verified")).toContain("3:30 pm");
    expect(kvValue("Code expires")).toBeNull();
    expect(kvValue("Attempts remaining")).toBeNull();
  });

  it("shows expired contact code status with resend but no verify form", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return {
          ...verificationPending,
          status: "expired",
          expires_at: "2026-12-01T10:00:00Z",
          attempts_remaining: null,
        };
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();

    expect(container.textContent).toContain("Code expired");
    expect(container.textContent).toContain("Send verification code");
    expect(container.textContent).not.toContain("Verify contact");
    expect(container.querySelector("#contact-verify-code")).toBeNull();
  });

  it("hides verification controls for non-approver roles but keeps status", async () => {
    mocks.roles = ["inventory_user"];
    await renderPage();
    expect(container.textContent).toContain("Code pending");
    expect(container.textContent).not.toContain("Send verification code");
    expect(container.textContent).toContain(
      "Only approval roles (reporting manager, master data or system admin) can issue or verify contact codes.",
    );
    // RM-058: inventory/managers read centre master only; correction form is
    // restricted to master-data/system-admin (backend returns 403 otherwise).
    expect(container.textContent).not.toContain("Propose correction");
    expect(container.querySelector("#correction-centre_name")).toBeNull();
    expect(container.textContent).toContain("Read-only centre view");
    expect(container.textContent).toContain(
      "Only approval roles can review centre requests or issue and verify contact codes.",
    );
  });

  it("hides the correction form for reporting managers (read-only centre master)", async () => {
    mocks.roles = ["reporting_manager"];
    await renderPage({ correction: "1" });
    expect(container.textContent).not.toContain("Propose correction");
    expect(container.querySelector("#correction-centre_name")).toBeNull();
  });

  it("submits only changed correction fields with the reason and preserves values on error", async () => {
    mocks.proposeCorrectionAction.mockResolvedValue({
      error: "Server rejected the correction.",
      fieldErrors: {},
      code: "VALIDATION_FAILED",
    });
    await renderPage();
    await typeInput("correction-centre_name", "Shree Diagnostics Updated");
    await typeInput("correction-pin", "411002");
    await typeTextarea("correction-reason", "PIN was misread.");
    await act(async () => {
      buttonByText("Submit correction request").click();
    });
    await flush();

    expect(mocks.proposeCorrectionAction).toHaveBeenCalledTimes(1);
    const formData = mocks.proposeCorrectionAction.mock.calls[0][1] as FormData;
    expect(JSON.parse(String(formData.get("changesJson")))).toEqual({
      centre_name: "Shree Diagnostics Updated",
    });
    expect(JSON.parse(String(formData.get("addressJson")))).toEqual({
      pin: "411002",
    });
    expect(formData.get("reason")).toBe("PIN was misread.");
    expect(formData.get("centreId")).toBe("centre-1");
    // Error shown and controlled input values kept.
    expect(container.textContent).toContain("Server rejected the correction.");
    expect(input("correction-centre_name").value).toBe(
      "Shree Diagnostics Updated",
    );
    expect(input("correction-pin").value).toBe("411002");
  });

  it("validates the reason locally and blocks an empty correction", async () => {
    await renderPage();
    await typeInput("correction-centre_name", "Changed name");
    await act(async () => {
      buttonByText("Submit correction request").click();
    });
    await flush();
    expect(mocks.proposeCorrectionAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Add a reason for this correction.");
  });

  it("issues and verifies a contact code through the panel actions", async () => {
    mocks.issueContactVerificationAction.mockResolvedValue({
      error: null,
      message: "Verification code issued.",
      code: null,
      verificationCode: "123456",
    });
    mocks.verifyContactVerificationAction.mockResolvedValue({
      error: null,
      message: "Primary contact verified.",
      code: null,
      verificationCode: null,
    });
    await renderPage();
    await act(async () => {
      buttonByText("Send verification code").click();
    });
    await flush();
    expect(mocks.issueContactVerificationAction).toHaveBeenCalledTimes(1);
    const issueForm = mocks.issueContactVerificationAction.mock
      .calls[0][1] as FormData;
    expect(issueForm.get("phone")).toBe("+919876543210");
    expect(issueForm.get("centreId")).toBe("centre-1");
    expect(container.textContent).toContain("Verification code issued.");
    expect(container.textContent).toContain("Code: 123456");

    await typeInput("contact-verify-code", "123456");
    await act(async () => {
      buttonByText("Verify contact").click();
    });
    await flush();
    expect(mocks.verifyContactVerificationAction).toHaveBeenCalledTimes(1);
    const verifyForm = mocks.verifyContactVerificationAction.mock
      .calls[0][1] as FormData;
    expect(verifyForm.get("code")).toBe("123456");
    expect(container.textContent).toContain("Primary contact verified.");
  });

  it("shows a pending request's current vs proposed values with an approval queue link", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verificationPending;
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return {
          items: [pendingUpdateRequest, previousRequest],
          next_cursor: null,
          counts: {},
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();

    expect(container.textContent).toContain("Pending change request");
    expect(container.textContent).toContain(
      "Signboard shows a new name and PIN.",
    );
    const diff = container.querySelector("table.diff");
    expect(diff).not.toBeNull();
    expect(
      Array.from(diff?.querySelectorAll("thead th") ?? []).map((header) =>
        header.textContent?.trim(),
      ),
    ).toEqual(["Field", "Current", "Proposed"]);
    const rows = Array.from(diff?.querySelectorAll("tbody tr") ?? []).map(
      (row) =>
        Array.from(row.querySelectorAll("td")).map((cell) =>
          cell.textContent?.trim(),
        ),
    );
    const nameRow = rows.find((row) => row[0]?.startsWith("Centre name"));
    expect(nameRow?.[0]).toContain("changed");
    expect(nameRow?.[1]).toBe("Shree Diagnostics");
    expect(nameRow?.[2]).toBe("Shree Diagnostics & Imaging");
    const pinRow = rows.find((row) => row[0]?.startsWith("PIN"));
    expect(pinRow?.[1]).toBe("411001");
    expect(pinRow?.[2]).toBe("411002");

    const queueLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) =>
        anchor.getAttribute("href") ===
        "/queue/44444444-4444-4444-8444-444444444444?returnTo=%2Fqueue%3Fstatus%3Dpending",
    );
    expect(queueLink?.textContent?.trim()).toBe("Review in approval queue");
  });

  it("shows the pending diff for inventory users without a queue link", async () => {
    mocks.roles = ["inventory_user"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verificationPending;
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return { items: [pendingUpdateRequest], next_cursor: null, counts: {} };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();

    expect(container.textContent).toContain("Pending change request");
    expect(container.textContent).toContain("Shree Diagnostics & Imaging");
    expect(container.textContent).toContain(
      "An approval role must review this request in the centre approvals queue",
    );
    expect(
      Array.from(container.querySelectorAll("a")).some((anchor) =>
        (anchor.getAttribute("href") ?? "").startsWith("/queue/44444444"),
      ),
    ).toBe(false);
  });

  it("tracks scoped request status counts, pager history, who/when details and Updated freshness", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verificationPending;
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        return {
          items: [pendingUpdateRequest, previousRequest],
          next_cursor: "cursor-older",
          counts: { pending: 1, approved: 3, returned: 1, rejected: 0 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();

    expect(container.textContent).toContain("2 shown of 5 total");
    const pendingTab = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Pending (1)",
    );
    expect(pendingTab?.getAttribute("href")).toBe(
      "/centres/centre-1?request_status=pending",
    );
    const older = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Older requests",
    );
    expect(older?.getAttribute("href")).toBe(
      "/centres/centre-1?requests_cursor=cursor-older",
    );
    expect(container.textContent).toContain("Raised by Rahul");
    expect(container.textContent).toContain("Decided by Meera Joshi");
    const terms = Array.from(container.querySelectorAll("dt"));
    const updatedTerm = terms.find(
      (term) => term.textContent?.trim() === "Updated",
    );
    expect(updatedTerm?.nextElementSibling?.textContent?.trim()).not.toBe(
      "—",
    );
    expect(terms.map((term) => term.textContent?.trim())).not.toContain(
      "Approved",
    );
  });

  it("applies a status filter and cursor, links back to newest and reports older pending requests", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verificationPending;
      }
      if (
        path ===
        "/v1/change-requests?centre_id=centre-1&limit=20&status=pending&cursor=cursor-older"
      ) {
        return {
          items: [pendingUpdateRequest],
          next_cursor: "cursor-next",
          counts: { pending: 3, approved: 1, returned: 0, rejected: 0 },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({
      request_status: "pending",
      requests_cursor: "cursor-older",
    });

    const active = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Pending (3)",
    );
    expect(active?.getAttribute("aria-current")).toBe("page");
    expect(container.textContent).toContain(
      "2 pending requests are not on this page.",
    );
    const viewPending = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "View pending requests",
    );
    expect(viewPending?.getAttribute("href")).toBe(
      "/centres/centre-1?request_status=pending",
    );
    const newest = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Newest requests",
    );
    expect(newest?.getAttribute("href")).toBe(
      "/centres/centre-1?request_status=pending",
    );
    const older = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Older requests",
    );
    expect(older?.getAttribute("href")).toBe(
      "/centres/centre-1?request_status=pending&requests_cursor=cursor-next",
    );
    expect(container.textContent).toContain("older page");
  });

  it("shows a retryable error instead of an empty history when change requests fail to load", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/centres/centre-1") return centre;
      if (path === "/v1/centres/centre-1/contact-verification") {
        return verificationPending;
      }
      if (path === "/v1/change-requests?centre_id=centre-1&limit=20") {
        throw new Error("Change request history unavailable");
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();

    expect(container.textContent).toContain(
      "Change request history unavailable",
    );
    expect(container.textContent).not.toContain(
      "No change requests recorded for this centre yet.",
    );
    const retry = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Retry",
    );
    expect(retry?.getAttribute("href")).toBe("/centres/centre-1");
  });
});
