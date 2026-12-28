/**
 * WEB-05 / G6: notification actions revalidate the shared layout so the
 * sidebar unread badge refreshes after read, dismiss, restore and mark-all-read.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];
    allowedActions: string[];

    constructor(
      message: string,
      status = 500,
      code = "UNKNOWN",
      fields: { field: string; message: string }[] = [],
      allowedActions: string[] = [],
    ) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.fields = fields;
      this.allowedActions = allowedActions;
    }
  }
  return {
    apiPost: vi.fn(),
    requireRole: vi.fn(),
    ApiError,
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  AUTHENTICATED_ROLES: [
    "field_visitor",
    "reporting_manager",
    "master_data_admin",
    "inventory_user",
    "website_admin",
    "system_admin",
  ],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.ApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  dismissNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  restoreNotificationAction,
} from "./actions";

const NOTIFICATION_ID = "11111111-1111-4111-8111-111111111111";
const PHONE = "+919812345678";

function notificationForm(returnTo = "/notifications"): FormData {
  const form = new FormData();
  form.set("notificationId", NOTIFICATION_ID);
  form.set("returnTo", returnTo);
  return form;
}

async function captureRedirect(run: () => Promise<unknown>): Promise<string> {
  let target = "";
  vi.mocked(redirect).mockImplementation((url: string) => {
    target = url;
    throw new Error("NEXT_REDIRECT");
  });
  await expect(run()).rejects.toThrow("NEXT_REDIRECT");
  return target;
}

beforeEach(() => {
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({ phone: PHONE, roles: ["reporting_manager"] });
  mocks.apiPost.mockReset();
  mocks.apiPost.mockResolvedValue({});
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(redirect).mockReset();
});

describe("notification actions badge refresh (WEB-05 / G6)", () => {
  it.each([
    {
      name: "mark read",
      run: markNotificationReadAction,
      path: `/v1/notifications/${NOTIFICATION_ID}/read`,
      notice: "read",
    },
    {
      name: "dismiss",
      run: dismissNotificationAction,
      path: `/v1/notifications/${NOTIFICATION_ID}/dismiss`,
      notice: "dismissed",
    },
    {
      name: "restore",
      run: restoreNotificationAction,
      path: `/v1/notifications/${NOTIFICATION_ID}/restore`,
      notice: "restored",
    },
  ])("revalidates the layout and redirects with notice after $name", async ({
    run,
    path,
    notice,
  }) => {
    const target = await captureRedirect(() => run(notificationForm()));
    expect(mocks.apiPost).toHaveBeenCalledWith(path, {}, PHONE);
    expect(revalidatePath).toHaveBeenCalledWith("/notifications", "layout");
    expect(target).toBe(`/notifications?notice=${notice}`);
  });

  it("revalidates the layout after mark all read", async () => {
    const target = await captureRedirect(() =>
      markAllNotificationsReadAction(notificationForm("/notifications?status=all")),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/notifications/read-all",
      {},
      PHONE,
    );
    expect(revalidatePath).toHaveBeenCalledWith("/notifications", "layout");
    expect(target).toBe("/notifications?status=all&notice=read_all");
  });

  it("does not revalidate when the backend rejects the action", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("raw", 403, "FORBIDDEN"),
    );
    const target = await captureRedirect(() =>
      markNotificationReadAction(notificationForm()),
    );
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(target).toBe(
      "/notifications?error=You+can+only+update+your+own+notifications.",
    );
  });
});
