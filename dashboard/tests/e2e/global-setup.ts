import fs from "node:fs";

import { chromium } from "playwright";

import {
  BASE_URL,
  QA_ROLES,
  authStatePath,
  credentialsFor,
  stackHealthy,
  writeBootstrapMeta,
} from "./helpers/qa-auth";

const AUTH_REUSE_MS = 15 * 60 * 1000;

/**
 * Sign in once per seeded local dev role and persist Playwright storageState
 * under the gitignored dashboard/.e2e-auth directory. Tests reuse the cached
 * session cookies so the backend login rate limiter is not hit by parallel
 * workers. Never prints or embeds credentials or tokens in output.
 */
export default async function globalSetup(): Promise<void> {
  const meta: { stack: boolean; roles: Record<string, string> } = {
    stack: false,
    roles: {},
  };

  if (!(await stackHealthy())) {
    writeBootstrapMeta(meta);
    return;
  }
  meta.stack = true;

  const browser = await chromium.launch();
  try {
    for (const role of QA_ROLES) {
      const creds = credentialsFor(role);
      if (!creds) {
        meta.roles[role] = "missing-credentials";
        continue;
      }
      const statePath = authStatePath(role);
      if (fs.existsSync(statePath)) {
        const age = Date.now() - fs.statSync(statePath).mtimeMs;
        if (age < AUTH_REUSE_MS) {
          meta.roles[role] = "cached";
          continue;
        }
      }
      const context = await browser.newContext({ baseURL: BASE_URL });
      const page = await context.newPage();
      try {
        await page.goto("/login", { waitUntil: "domcontentloaded" });
        await page.locator("#phone").fill(creds.phone);
        await page.locator("#password").fill(creds.password);
        await Promise.all([
          page.waitForURL((url) => !url.pathname.startsWith("/login"), {
            timeout: 30_000,
          }),
          page.locator('button[type="submit"]').click(),
        ]);
        await page.locator("#main-content").waitFor({
          state: "visible",
          timeout: 30_000,
        });
        await context.storageState({ path: statePath });
        meta.roles[role] = "ready";
      } catch (error) {
        const message =
          error instanceof Error ? error.message.split("\n")[0] : "unknown";
        throw new Error(
          `QA auth bootstrap failed for role ${role}: ${message}`,
        );
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    writeBootstrapMeta(meta);
  }
}
