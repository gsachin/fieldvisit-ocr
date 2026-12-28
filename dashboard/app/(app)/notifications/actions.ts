"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import {
  AUTHENTICATED_ROLES,
  SYSTEM_ADMIN_ROLES,
  requireRole,
} from "@/infrastructure/auth";
import {
  notificationErrorMessage,
  safeNotificationReturnTo,
  withNotificationParam,
} from "@/lib/notifications";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function backWithError(returnTo: string, message: string): never {
  redirect(withNotificationParam(returnTo, "error", message));
}

function backWithNotice(returnTo: string, notice: string): never {
  // WEB-05 / G6: include the shared layout so the sidebar unread badge is
  // refreshed after read, dismiss, restore and mark-all-read actions.
  revalidatePath("/notifications", "layout");
  redirect(withNotificationParam(returnTo, "notice", notice));
}

function actionError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return notificationErrorMessage(error.code, error.message, fallback);
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

/** MW-16: mark one own notification read (idempotent; all authenticated roles). */
export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const session = await requireRole(AUTHENTICATED_ROLES);
  const notificationId = text(formData, "notificationId");
  const returnTo = safeNotificationReturnTo(text(formData, "returnTo"));
  if (!UUID_PATTERN.test(notificationId)) {
    backWithError(returnTo, "That notification is no longer available.");
  }
  try {
    await apiPost<unknown>(
      `/v1/notifications/${notificationId}/read`,
      {},
      session.phone,
    );
  } catch (error) {
    backWithError(
      returnTo,
      actionError(error, "The notification could not be marked read."),
    );
  }
  backWithNotice(returnTo, "read");
}

/** MW-16: mark every active unread notification for the actor read. */
export async function markAllNotificationsReadAction(formData: FormData): Promise<void> {
  const session = await requireRole(AUTHENTICATED_ROLES);
  const returnTo = safeNotificationReturnTo(text(formData, "returnTo"));
  try {
    await apiPost<unknown>("/v1/notifications/read-all", {}, session.phone);
  } catch (error) {
    backWithError(
      returnTo,
      actionError(error, "Notifications could not be marked read."),
    );
  }
  backWithNotice(returnTo, "read_all");
}

/** MW-16: soft-dismiss one own notification (archived, never deleted). */
export async function dismissNotificationAction(formData: FormData): Promise<void> {
  const session = await requireRole(AUTHENTICATED_ROLES);
  const notificationId = text(formData, "notificationId");
  const returnTo = safeNotificationReturnTo(text(formData, "returnTo"));
  if (!UUID_PATTERN.test(notificationId)) {
    backWithError(returnTo, "That notification is no longer available.");
  }
  try {
    await apiPost<unknown>(
      `/v1/notifications/${notificationId}/dismiss`,
      {},
      session.phone,
    );
  } catch (error) {
    backWithError(
      returnTo,
      actionError(error, "The notification could not be dismissed."),
    );
  }
  backWithNotice(returnTo, "dismissed");
}

/** MW-16/MDA-291: restore one own dismissed notification to the active inbox. */
export async function restoreNotificationAction(formData: FormData): Promise<void> {
  const session = await requireRole(AUTHENTICATED_ROLES);
  const notificationId = text(formData, "notificationId");
  const returnTo = safeNotificationReturnTo(text(formData, "returnTo"));
  if (!UUID_PATTERN.test(notificationId)) {
    backWithError(returnTo, "That notification is no longer available.");
  }
  try {
    await apiPost<unknown>(
      `/v1/notifications/${notificationId}/restore`,
      {},
      session.phone,
    );
  } catch (error) {
    backWithError(
      returnTo,
      actionError(error, "The notification could not be restored."),
    );
  }
  backWithNotice(returnTo, "restored");
}

/** MW-16: system-admin retry of a failed outbox delivery (audited backend). */
export async function retryNotificationOutboxAction(formData: FormData): Promise<void> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const outboxId = text(formData, "outboxId");
  const returnTo = safeNotificationReturnTo(text(formData, "returnTo"));
  if (!UUID_PATTERN.test(outboxId)) {
    backWithError(returnTo, "That delivery row is no longer available.");
  }
  try {
    await apiPost<unknown>(
      `/v1/notifications/outbox/${outboxId}/retry`,
      {},
      session.phone,
    );
  } catch (error) {
    backWithError(
      returnTo,
      actionError(error, "The delivery could not be retried."),
    );
  }
  backWithNotice(returnTo, "retry");
}
