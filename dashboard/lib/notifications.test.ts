import { describe, expect, it } from "vitest";

import {
  buildNotificationsHref,
  buildOutboxQuery,
  formatOutboxAge,
  formatUnreadBadge,
  inboxQuery,
  notificationErrorMessage,
  notificationNoticeLabel,
  notificationSourceLabel,
  outboxHealthCards,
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

  it("formats outbox ages for health metrics", () => {
    expect(formatOutboxAge(null)).toBe("—");
    expect(formatOutboxAge(undefined)).toBe("—");
    expect(formatOutboxAge(0)).toBe("0s");
    expect(formatOutboxAge(45)).toBe("45s");
    expect(formatOutboxAge(125)).toBe("2m 5s");
    expect(formatOutboxAge(3725)).toBe("1h 2m");
    expect(formatOutboxAge(90000)).toBe("1d 1h");
  });

  it("builds outbox health cards and SLO breach state", () => {
    const breach = outboxHealthCards({
      generated_at: "2026-12-24T10:00:00Z",
      total: 5,
      pending: 2,
      sent: 1,
      failed: 2,
      oldest_pending_at: "2026-12-24T09:57:55Z",
      oldest_pending_age_seconds: 125,
      freshness_slo_seconds: 60,
      freshness_slo_breached: true,
    });
    expect(breach.map((card) => card.key)).toEqual([
      "pending",
      "oldest-pending",
      "failed",
      "sent",
    ]);
    expect(breach[0]).toMatchObject({
      label: "Pending backlog",
      value: "2",
      detail: "2 rows awaiting delivery",
    });
    expect(breach[1]).toMatchObject({
      label: "Oldest pending",
      value: "2m 5s",
      detail: "Breached 60s freshness SLO",
      tone: "warn",
    });
    expect(breach[2]).toMatchObject({
      label: "Failed",
      value: "2",
      detail: "Retry failed rows from the table",
    });
    expect(breach[3]).toMatchObject({
      label: "Sent",
      value: "1",
      detail: "5 outbox rows total",
    });

    const ok = outboxHealthCards({
      generated_at: "2026-12-24T10:00:00Z",
      total: 1,
      pending: 0,
      sent: 1,
      failed: 0,
      oldest_pending_at: null,
      oldest_pending_age_seconds: null,
      freshness_slo_seconds: 60,
      freshness_slo_breached: false,
    });
    expect(ok[0].detail).toBe("0 rows awaiting delivery");
    expect(ok[1]).toMatchObject({
      value: "—",
      detail: "No pending deliveries",
    });
    expect(ok[1].tone).toBeUndefined();
    expect(ok[2].detail).toBe("No failed deliveries");
    expect(ok[3].detail).toBe("1 outbox row total");
    expect(outboxHealthCards(null)).toEqual([]);
  });
});

describe("notificationSourceLabel", () => {
  it("maps template/event keys to safe source tags with fallback", () => {
    expect(
      notificationSourceLabel({ template_key: "material_pending_approval" }),
    ).toBe("Inventory");
    expect(
      notificationSourceLabel({ template_key: "ticket_approved" }),
    ).toBe("Service tickets");
    expect(
      notificationSourceLabel({ event: "change_request_submitted" }),
    ).toBe("Centre approvals");
    expect(
      notificationSourceLabel({ template_key: "quotation_approved" }),
    ).toBe("Commercial");
    expect(notificationSourceLabel({ template_key: "unknown_key" })).toBe(
      "Notification",
    );
  });
});
