import fs from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "playwright/test";

export const QA_ROLES = [
  "system_admin",
  "reporting_manager",
  "master_data_admin",
  "inventory_user",
  "website_admin",
  "field_visitor",
  "accounts",
] as const;

export type QaRole = (typeof QA_ROLES)[number];

export const BASE_URL = process.env.QA_BASE_URL ?? "http://127.0.0.1:3000";
export const BACKEND_URL =
  process.env.QA_BACKEND_URL ?? "http://127.0.0.1:18010";
export const BACKEND_HEALTH_URL =
  process.env.QA_BACKEND_HEALTH_URL ?? `${BACKEND_URL}/health`;

const HELPERS_DIR = __dirname;
const DASHBOARD_ROOT = path.resolve(HELPERS_DIR, "../../..");
const REPO_ROOT = path.resolve(HELPERS_DIR, "../../../..");
const AUTH_DIR = path.join(DASHBOARD_ROOT, ".e2e-auth");
const META_PATH = path.join(AUTH_DIR, "bootstrap.json");
const DEV_SETUP_PATH = path.join(REPO_ROOT, "deploy", "local", "DEV_SETUP.md");
const LOCAL_ENV_PATH = path.join(REPO_ROOT, "deploy", "local", ".env");

export function authStatePath(role: QaRole): string {
  return path.join(AUTH_DIR, `${role}.json`);
}

export function authMetaPath(): string {
  return META_PATH;
}

function parseLocalEnv(): Record<string, string> {
  if (!fs.existsSync(LOCAL_ENV_PATH)) return {};
  const entries: Record<string, string> = {};
  const lines = fs.readFileSync(LOCAL_ENV_PATH, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    entries[key] = value;
  }
  return entries;
}

function parseDevAccounts(): Record<string, { phone: string; password: string }> {
  if (!fs.existsSync(DEV_SETUP_PATH)) return {};
  const accounts: Record<string, { phone: string; password: string }> = {};
  const lines = fs.readFileSync(DEV_SETUP_PATH, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(
      /^\|\s*`([a-z_]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|/,
    );
    if (match) {
      accounts[match[1]] = { phone: match[2], password: match[3] };
    }
  }
  return accounts;
}

/**
 * Resolve local dev credentials for a role without ever logging them.
 * Priority: QA_<ROLE>_PHONE/QA_<ROLE>_PASSWORD env override, then
 * deploy/local/.env for system_admin, then the DEV_SETUP.md dev-account table.
 */
export function credentialsFor(
  role: QaRole,
): { phone: string; password: string } | null {
  const prefix = `QA_${role.toUpperCase()}`;
  const envPhone = process.env[`${prefix}_PHONE`];
  const envPassword = process.env[`${prefix}_PASSWORD`];
  if (envPhone && envPassword) {
    return { phone: envPhone, password: envPassword };
  }
  if (role === "system_admin") {
    const env = parseLocalEnv();
    if (env.SEED_ADMIN_PHONE && env.SEED_ADMIN_PASSWORD) {
      return {
        phone: env.SEED_ADMIN_PHONE,
        password: env.SEED_ADMIN_PASSWORD,
      };
    }
    return null;
  }
  const accounts = parseDevAccounts();
  return accounts[role] ?? null;
}

export async function stackHealthy(): Promise<boolean> {
  try {
    const [backend, dashboard] = await Promise.all([
      fetch(BACKEND_HEALTH_URL, { signal: AbortSignal.timeout(4000) }),
      fetch(`${BASE_URL}/login`, {
        redirect: "manual",
        signal: AbortSignal.timeout(4000),
      }),
    ]);
    return backend.ok && dashboard.status < 500;
  } catch {
    return false;
  }
}

interface BootstrapMeta {
  stack: boolean;
  roles: Record<string, string>;
}

export function readBootstrapMeta(): BootstrapMeta | null {
  try {
    return JSON.parse(fs.readFileSync(META_PATH, "utf8")) as BootstrapMeta;
  } catch {
    return null;
  }
}

export function writeBootstrapMeta(meta: BootstrapMeta): void {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2));
}

export function roleUnavailableReason(role: QaRole): string | null {
  const meta = readBootstrapMeta();
  if (!meta) {
    return "QA stack/auth bootstrap was not available; run against the local dev stack with seeded accounts.";
  }
  if (!meta.stack) {
    return "QA stack (dashboard/backend) unreachable; skipping authenticated verification.";
  }
  const status = meta.roles[role];
  if (status !== "ready" && status !== "cached") {
    return `No local credential/auth state for role ${role} (${status ?? "missing"}).`;
  }
  if (!fs.existsSync(authStatePath(role))) {
    return `Auth storage state for role ${role} is missing.`;
  }
  return null;
}

export function skipIfRoleUnavailable(role: QaRole): void {
  const reason = roleUnavailableReason(role);
  if (reason) test.skip(true, reason);
}

const rscStabilized = new WeakSet<Page>();

/**
 * Work around Chromium 156/Playwright stalling on streamed gzip
 * text/x-component responses from the Docker-mapped Next.js server. Routing
 * the RSC request through the test runner yields the same payload with a
 * complete body so same-pathname query navigations (/reports?tab=...,
 * /queue?status=...) commit normally.
 */
export async function stabilizeRscNavigation(page: Page): Promise<void> {
  if (rscStabilized.has(page)) return;
  rscStabilized.add(page);
  await page.context().route("**/*_rsc=*", async (route) => {
    try {
      const response = await route.fetch();
      const body = await response.body();
      await route.fulfill({ response, body });
    } catch {
      await route.continue().catch(() => undefined);
    }
  });
}

/**
 * Navigate within an already-authenticated page, wait for the app shell and
 * for React to hydrate the main region. Without the hydration wait, keyboard
 * focus set before hydration can be dropped when React replaces the streamed
 * DOM nodes, causing false failures in keyboard-driven checks.
 */
export async function visit(page: Page, route: string): Promise<void> {
  await stabilizeRscNavigation(page);
  let navigated = false;
  let lastNavigationError: unknown = null;
  for (let attempt = 0; attempt < 3 && !navigated; attempt += 1) {
    try {
      await page.goto(route, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });
      navigated = true;
    } catch (error) {
      lastNavigationError = error;
      await page.waitForTimeout(200);
    }
  }
  if (!navigated) throw lastNavigationError;
  // Let pending scripts/chunks finish before checking hydration; the
  // Docker-mapped stack can still be streaming chunks right after
  // domcontentloaded under parallel workers.
  await page
    .waitForLoadState("load", { timeout: 5000 })
    .catch(() => undefined);
  await page
    .waitForLoadState("networkidle", { timeout: 5000 })
    .catch(() => undefined);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await page.locator("#main-content").waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const main = document.querySelector("#main-content");
        if (!main) return false;
        return Object.keys(main).some(
          (key) =>
            key.startsWith("__reactFiber$") || key.startsWith("__reactProps$"),
        );
      });
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      );
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await page
        .waitForLoadState("domcontentloaded", { timeout: 5000 })
        .catch(() => undefined);
    }
  }
}

interface StoredCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Strict" | "Lax" | "None";
}

export async function applyRoleContext(page: Page, role: QaRole): Promise<void> {
  const statePath = authStatePath(role);
  const state = JSON.parse(fs.readFileSync(statePath, "utf8")) as {
    cookies: StoredCookie[];
  };
  await page.context().addCookies(state.cookies);
}

export async function openAs(
  page: Page,
  role: QaRole,
  route: string,
): Promise<void> {
  await applyRoleContext(page, role);
  await visit(page, route);
}

export async function sessionToken(page: Page): Promise<string> {
  const cookieName = process.env.SESSION_COOKIE ?? "anita_session";
  const cookie = (await page.context().cookies()).find(
    (entry) => entry.name === cookieName,
  );
  if (!cookie) throw new Error("Dashboard session cookie is missing.");
  return cookie.value;
}

export async function backendGet(
  page: Page,
  path: string,
): Promise<{ status: number; body: unknown }> {
  const token = await sessionToken(page);
  const response = await page.request.get(`${BACKEND_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status(), body };
}

export async function noHorizontalOverflow(page: Page): Promise<{
  scrollWidth: number;
  innerWidth: number;
  overflow: boolean;
}> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  return {
    scrollWidth: Math.max(metrics.scrollWidth, metrics.bodyScrollWidth),
    innerWidth: metrics.innerWidth,
    overflow:
      Math.max(metrics.scrollWidth, metrics.bodyScrollWidth) >
      metrics.innerWidth + 1,
  };
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await noHorizontalOverflow(page);
  expect(
    metrics.overflow,
    `horizontal overflow: scrollWidth=${metrics.scrollWidth}, viewport=${metrics.innerWidth}`,
  ).toBe(false);
}

export async function seriousAxeViolations(
  page: Page,
  includeSelector?: string,
): Promise<
  Array<{ id: string; impact: string | null; help: string; nodes: number }>
> {
  const builder = new AxeBuilder({ page });
  if (includeSelector) builder.include(includeSelector);
  const results = await builder.analyze();
  return results.violations
    .filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    )
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact ?? null,
      help: violation.help,
      nodes: violation.nodes.length,
    }));
}
