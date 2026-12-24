import { describe, expect, it } from "vitest";

import {
  buildNotificationsHref,
  buildOutboxQuery,
  formatUnreadBadge,
  inboxQuery,
  notificationErrorMessage,
  notificationNoticeLabel,
  outboxRecipientLabel,
  parseNotificationTab,
  parseOutboxFilters,
  safeNotificationReturnTo,
  unreadBadgeLabel,
  withNotificationParam,
} from "./notifications";

describe("MW-16 notification helpers", () => {
  it("parses inbox tab and builds bounded query strings", () => {
    expect(parseNotificationTab(undefined)).toBe("unread");
    expect(parseNotificationTab("all")).toBe("all");
    expect(parseNotificationTab("archived")).toBe("archived");
    expect(parseNotificationTab("bogus")).toBe("unread");
    expect(inboxQuery({ status: "unread" })).toBe("status=unread&limit=50");
    expect(inboxQuery({ status: "all", limit: 25 })).toBe("status=all&limit=25");
    expect(inboxQuery({ status: "archived" })).toBe(
      "status=archived&limit=50",
    );
    const cursor = Buffer.from(
      `2026-12-20T10:00:00+00:00|${"00000000-0000-0000-0000-000000000001"}`,
    )
      .toString("base64url");
    expect(inboxQuery({ status: "all", cursor })).toContain(`cursor=${cursor}`);
    expect(inboxQuery({ status: "all", cursor: "bad" })).not.toContain("cursor=");
  });

  it("formats unread badges and accessible labels", () => {
    expect(formatUnreadBadge(null)).toBe("");
    expect(formatUnreadBadge(0)).toBe("");
    expect(formatUnreadBadge(1)).toBe("1");
    expect(formatUnreadBadge(12.9)).toBe("12");
    expect(unreadBadgeLabel(0)).toBe("0 unread notifications");
    expect(unreadBadgeLabel(1)).toBe("1 unread notification");
    expect(unreadBadgeLabel(3)).toBe("3 unread notifications");
  });

  it("parses and builds admin delivery monitor filters", () => {
    const parsed = parseOutboxFilters({
      status: "failed",
      template: "  material_pending_approval ",
      date_from: "2026-12-20",
      date_to: "2026-12-21",
    });
    expect(parsed.error).toBeNull();
    expect(parsed.filters).toMatchObject({
      status: "failed",
      template: "material_pending_approval",
      date_from: "2026-12-20",
      date_to: "2026-12-21",
      cursor: "",
    });
    expect(parsed.query).toContain("status=failed");
    expect(parsed.query).toContain("template=material_pending_approval");
    expect(parsed.query).toContain("date_from=2026-12-20");
    expect(parsed.query).toContain("limit=50");
    expect(parsed.pageQuery).toContain("outbox_status=failed");
    expect(parsed.pageQuery).toContain("outbox_template=material_pending_approval");

    const badStatus = parseOutboxFilters({ status: "bogus" });
    expect(badStatus.error).toContain("pending, sent or failed");
    expect(badStatus.filters.status).toBe("");
    const badCursor = parseOutboxFilters({ cursor: "not-a-cursor" });
    expect(badCursor.error).toContain("cursor is not valid");
    expect(badCursor.filters.cursor).toBe("");
    expect(buildOutboxQuery(badStatus.filters)).toContain("limit=50");
  });

  it("builds bookmarked notification hrefs preserving tab/filters", () => {
    expect(buildNotificationsHref({})).toBe("/notifications");
    expect(buildNotificationsHref({ status: "all" })).toBe(
      "/notifications?status=all",
    );
    expect(
      buildNotificationsHref({
        status: "all",
        outboxStatus: "failed",
        outboxTemplate: "material_pending_approval",
        outboxFrom: "2026-12-20",
        anchor: "delivery-monitor",
      }),
    ).toBe(
      "/notifications?status=all&outbox_status=failed&outbox_template=material_pending_approval&outbox_from=2026-12-20#delivery-monitor",
    );
    expect(buildNotificationsHref({ outboxStatus: "failed" })).toBe(
      "/notifications?outbox_status=failed",
    );
  });

  it("keeps action redirects local to /notifications and preserves params", () => {
    expect(safeNotificationReturnTo("/notifications?status=all")).toBe(
      "/notifications?status=all",
    );
    expect(safeNotificationReturnTo("/notifications#delivery-monitor")).toBe(
      "/notifications#delivery-monitor",
    );
    expect(safeNotificationReturnTo("https://evil.example/x")).toBe(
      "/notifications",
    );
    expect(safeNotificationReturnTo("//evil.example/x")).toBe("/notifications");
    expect(safeNotificationReturnTo("/inventory")).toBe("/notifications");
    expect(safeNotificationReturnTo(undefined)).toBe("/notifications");
    expect(
      withNotificationParam(
        "/notifications?status=all&error=old",
        "notice",
        "read",
      ),
    ).toBe("/notifications?status=all&notice=read");
    expect(
      withNotificationParam("/notifications?status=all", "error", "Denied"),
    ).toBe("/notifications?status=all&error=Denied");
    expect(
      withNotificationParam(
        "/notifications?outbox_status=failed#delivery-monitor",
        "notice",
        "retry",
      ),
    ).toBe("/notifications?outbox_status=failed&notice=retry#delivery-monitor");
    expect(notificationNoticeLabel("read")).toBe("Notification marked read.");
    expect(notificationNoticeLabel("read_all")).toBe(
      "All notifications marked read.",
    );
    expect(notificationNoticeLabel("bogus")).toBeNull();
  });

  it("maps notification errors and labels outbox recipients", () => {
    expect(notificationErrorMessage("FORBIDDEN", "raw")).toContain(
      "only update your own",
    );
    expect(notificationErrorMessage("NOT_FOUND", "raw")).toContain(
      "no longer available",
    );
    expect(notificationErrorMessage("NOT_RETRYABLE", "raw")).toContain(
      "cannot be retried",
    );
    expect(notificationErrorMessage("ACTOR_REQUIRED", "raw")).toContain(
      "Sign in again",
    );
    expect(notificationErrorMessage("OTHER", "Backend detail")).toBe(
      "Backend detail",
    );
    expect(notificationErrorMessage("OTHER", "")).toContain(
      "could not be completed",
    );
    expect(
      outboxRecipientLabel({
        recipient_name: "Asha",
        recipient_phone_masked: "***123",
        recipient_user_id: "00000000-0000-0000-0000-000000000001",
      }),
    ).toBe("Asha · ***123");
    expect(
      outboxRecipientLabel({
        recipient_name: null,
        recipient_phone_masked: "***123",
        recipient_user_id: "00000000-0000-0000-0000-000000000001",
      }),
    ).toBe("00000000 · ***123");
    expect(
      outboxRecipientLabel({
        recipient_name: null,
        recipient_phone_masked: null,
        recipient_user_id: null,
      }),
    ).toBe("Legacy · —");
  });
});
