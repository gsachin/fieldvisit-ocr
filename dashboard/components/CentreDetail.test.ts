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
    expect(container.textContent).toContain("Last approved");
    expect(container.textContent).toContain("Approved rename.");
    const auditLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) =>
        anchor.getAttribute("href") ===
        "/audit?entity=centre&entity_id=centre-1",
    );
    expect(auditLink).toBeTruthy();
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
});
