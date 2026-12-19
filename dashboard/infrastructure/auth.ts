import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify } from "jose";

import type { Session } from "../domain/types";
import { SESSION_COOKIE } from "./session-policy";

export { SESSION_COOKIE } from "./session-policy";
export const APPROVER_ROLES = [
  "reporting_manager",
  "master_data_admin",
  "system_admin",
];

export const TICKET_APPROVER_ROLES = [
  "reporting_manager",
  "system_admin",
];

export const INVENTORY_ROLES = [
  "inventory_user",
  "master_data_admin",
  "system_admin",
];

export const MODEL_REVIEW_ROLES = ["master_data_admin", "system_admin"];

export const MASTER_DATA_ROLES = ["master_data_admin", "system_admin"];

export const SYSTEM_ADMIN_ROLES = ["system_admin"];

export const REPORT_VIEW_ROLES = [
  "reporting_manager",
  "master_data_admin",
  "system_admin",
  "inventory_user",
];

export const INTERNAL_ROLES = [
  ...APPROVER_ROLES,
  ...TICKET_APPROVER_ROLES,
  "inventory_user",
  "website_admin",
];

function secretKey(): Uint8Array {
  // OIDC-minted dashboard sessions are signed with DASHBOARD_SESSION_SECRET;
  // password-mode sessions (backend-issued tokens) fall back to JWT_SECRET.
  const secret = process.env.DASHBOARD_SESSION_SECRET ?? process.env.JWT_SECRET;
  if (!secret) throw new Error("DASHBOARD_SESSION_SECRET or JWT_SECRET is not configured.");
  return new TextEncoder().encode(secret);
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      issuer: [
        process.env.JWT_ISSUER ?? "anita-field-service",
        process.env.DASHBOARD_SESSION_ISSUER ?? "anita-dashboard",
      ],
    });
    return {
      userId: String(payload.sub ?? ""),
      name: String(payload.name ?? ""),
      phone: String(payload.phone ?? ""),
      roles: Array.isArray(payload.roles) ? payload.roles.map(String) : [],
    };
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireRole(allowed: string[]): Promise<Session> {
  const session = await requireSession();
  if (!session.roles.some((role) => allowed.includes(role))) {
    redirect("/no-access");
  }
  return session;
}

export function hasRole(session: Session, allowed: string[]): boolean {
  return session.roles.some((role) => allowed.includes(role));
}
