import { expect, test } from "playwright/test";

import {
  backendGet,
  expectNoHorizontalOverflow,
  openAs,
  seriousAxeViolations,
  skipIfRoleUnavailable,
  applyRoleContext,
  visit,
  type QaRole,
} from "./helpers/qa-auth";

const CENTRE_DETAIL_ID = "99ff39c1-6fed-5108-9025-f43e484dce1c";

interface CentreRow {
  id: string;
  centre_name: string;
  status: string;
  version: number;
  address?: { district?: string | null; pin?: string | null } | null;
}

async function listCentres(
  page: any,
  query = "",
): Promise<CentreRow[]> {
  const response = (await backendGet(
    page,
    `/v1/centres?limit=200${query}`,
  )) as { status: number; body: { items?: CentreRow[] } };
  expect(response.status).toBe(200);
  return response.body.items ?? [];
}

function sorted(values: string[]): string[] {
  return [...values].sort((a, b) => a.localeCompare(b));
}

const ROLE_HOMES: Array<{
  role: QaRole;
  home: string;
  links: string[];
  rolesCaption: string;
}> = [
  {
    role: "system_admin",
    home: "/queue",
    rolesCaption: "System admin",
    links: [
      "/queue",
      "/tickets",
      "/commercial",
      "/commercial/approvals",
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
      "/centres",
      "/admin/models",
      "/admin/service-types",
      "/admin/services",
      "/equipment/review",
      "/admin/import",
      "/reports",
      "/audit",
      "/notifications",
      "/admin/users",
      "/admin/teams",
      "/admin/config",
    ],
  },
  {
    role: "reporting_manager",
    home: "/queue",
    rolesCaption: "Reporting manager",
    links: [
      "/queue",
      "/tickets",
      "/commercial",
      "/commercial/approvals",
      "/centres",
      "/reports",
      "/notifications",
    ],
  },
  {
    role: "master_data_admin",
    home: "/queue",
    rolesCaption: "Master data admin",
    links: [
      "/queue",
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
      "/centres",
      "/admin/models",
      "/admin/service-types",
      "/admin/services",
      "/equipment/review",
      "/admin/import",
      "/reports",
      "/audit",
      "/notifications",
    ],
  },
  {
    role: "inventory_user",
    home: "/inventory",
    rolesCaption: "Inventory user",
    links: [
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
      "/centres",
      "/reports",
      "/notifications",
    ],
  },
  {
    role: "website_admin",
    home: "/notifications",
    rolesCaption: "Website admin",
    links: ["/notifications"],
  },
  {
    role: "field_visitor",
    home: "/notifications",
    rolesCaption: "Field visitor",
    links: ["/notifications"],
  },
];

test.describe("Category E centres and shell authenticated verification", () => {
  test("[MDA-325] each role lands on its home with its permitted nav, active item and captions", async ({
    page,
  }) => {
    for (const entry of ROLE_HOMES) {
      skipIfRoleUnavailable(entry.role);
      await applyRoleContext(page, entry.role);
      await page.setViewportSize({ width: 1440, height: 900 });
      await visit(page, "/");

      await expect(page, `${entry.role} home`).toHaveURL(
        new RegExp(`${entry.home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
      );
      await expect(page.locator(".sidebar-user .roles")).toHaveText(
        entry.rolesCaption,
      );

      const nav = page.locator('nav.nav[aria-label="Main"]');
      const links = await nav
        .locator("a")
        .evaluateAll((anchors) =>
          anchors.map((anchor) => anchor.getAttribute("href")),
        );
      expect(links, `${entry.role} nav links`).toEqual(entry.links);

      const current = nav.locator('a[aria-current="page"]');
      await expect(current, `${entry.role} active nav`).toHaveCount(1);
      await expect(current).toHaveAttribute("href", entry.home);

      const brand = page.locator(".brand-link");
      await expect(brand).toHaveAttribute(
        "aria-label",
        "Anita Medical Operations console",
      );
      await expect(brand).toHaveAttribute("href", entry.home);

      // A badge may be a pending-work count or the unread-notifications count;
      // any badge that does render must carry its matching accessible name
      // format (the pending and unread label formats are unit-tested).
      const badgeCount = await page.locator(".nav-badge").count();
      for (let index = 0; index < badgeCount; index += 1) {
        const badge = page.locator(".nav-badge").nth(index);
        await expect(badge).toHaveAttribute(
          "aria-label",
          /^\d+ (?:pending (?:centre approvals|equipment reviews|inventory movements)|unread notifications?)$/,
        );
      }

      const groups = page.locator("section.nav-group");
      expect(await groups.count()).toBeGreaterThan(0);
      for (let index = 0; index < (await groups.count()); index += 1) {
        const toggle = groups.nth(index).locator("button.nav-group-toggle");
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        const controls = await toggle.getAttribute("aria-controls");
        expect(controls).toBeTruthy();
        await expect(page.locator(`#${controls}`)).toBeVisible();
      }

      const violations = await seriousAxeViolations(page);
      expect(
        violations,
        `${entry.role} home axe: ${JSON.stringify(violations)}`,
      ).toEqual([]);
    }
  });

  test("[MDA-325] shell fits 390/768/1024/1440 with no overflow and keeps sign out visible at 768 height", async ({
    page,
  }) => {
    for (const entry of ROLE_HOMES) {
      skipIfRoleUnavailable(entry.role);
      await applyRoleContext(page, entry.role);
      for (const width of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 768 });
        await visit(page, "/");
        await expect(page).toHaveURL(new RegExp(`${entry.home}$`));
        await expectNoHorizontalOverflow(page);

        const nav = page.locator('nav.nav[aria-label="Main"]');
        const navBox = await nav.boundingBox();
        expect(navBox, `${entry.role} nav at ${width}px`).not.toBeNull();
        expect(navBox!.x).toBeGreaterThanOrEqual(-1);
        expect(navBox!.x + navBox!.width).toBeLessThanOrEqual(width + 1);

        // Flow 03 row 10: the single Sign out lives in the topbar user menu.
        const userMenu = page.locator("details.topbar-user");
        if (!(await userMenu.getAttribute("open"))) {
          await userMenu.locator("summary").click();
        }
        await expect(userMenu).toHaveAttribute("open", "");
        const signOut = page.locator("button.logout");
        await expect(signOut).toBeVisible();
        await expect(signOut).toHaveText("Sign out");
        if (width <= 860) {
          // Single-column shell scrolls with the page; sign out must remain
          // reachable and fully inside the viewport after scrolling to it.
          await signOut.scrollIntoViewIfNeeded();
        }
        const box = await signOut.boundingBox();
        expect(box, `${entry.role} sign out at ${width}px`).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(-1);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height).toBeLessThanOrEqual(768);
        await userMenu.locator("summary").click();

        if (width <= 860) {
          const layout = await page.locator(".shell").evaluate((node) => {
            const style = getComputedStyle(node);
            return style.gridTemplateColumns;
          });
          // Single-column shell: only one track.
          expect(layout.split(" ").length, `${entry.role} ${width}px`).toBe(1);
          const linkWidths = await nav
            .locator("a")
            .evaluateAll((anchors) =>
              anchors.map((anchor) => anchor.getBoundingClientRect().width),
            );
          for (const linkWidth of linkWidths) {
            expect(linkWidth).toBeLessThanOrEqual(width);
          }
        }

        if (width === 390 || width === 1024) {
          const violations = await seriousAxeViolations(page);
          expect(
            violations,
            `${entry.role} shell ${width}px axe: ${JSON.stringify(violations)}`,
          ).toEqual([]);
        }
      }
    }
  });

  test("[MDA-325] skip link is first tab stop, moves focus to main, and focus rings are visible", async ({
    page,
  }) => {
    skipIfRoleUnavailable("system_admin");
    await applyRoleContext(page, "system_admin");
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, "/queue");

    await expect(page.locator("main#main-content")).toHaveAttribute(
      "tabindex",
      "-1",
    );
    const skip = page.locator(".skip-link");
    await expect(skip).toHaveAttribute("href", "#main-content");
    await expect(skip).toHaveText("Skip to main content");

    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    const skipFocus = await skip.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        focusVisible: node.matches(":focus-visible"),
      };
    });
    expect(skipFocus.focusVisible).toBe(true);
    expect(skipFocus.outlineStyle).not.toBe("none");
    expect(skipFocus.outlineWidth).not.toBe("0px");

    await page.keyboard.press("Enter");
    await expect(page.locator("main#main-content")).toBeFocused();
    await expect(page).toHaveURL(/#main-content$/);

    // Tab onward reaches the nav and shows the global focus-visible outline.
    let reachedNav = false;
    for (let index = 0; index < 30; index += 1) {
      await page.keyboard.press("Tab");
      reachedNav = await page.evaluate(
        () => document.activeElement?.closest("nav.nav") !== null,
      );
      if (reachedNav) break;
    }
    expect(reachedNav).toBe(true);
    const navFocus = await page.evaluate(() => {
      const node = document.activeElement as HTMLElement;
      const style = getComputedStyle(node);
      return {
        tag: node.tagName,
        focusVisible: node.matches(":focus-visible"),
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(navFocus.focusVisible).toBe(true);
    expect(navFocus.outlineStyle).toBe("solid");
    expect(Number.parseFloat(navFocus.outlineWidth)).toBeGreaterThanOrEqual(2);
  });

  test("[MDA-325] brand link returns to home and nav groups collapse/expand by keyboard", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");
    await visit(page, "/centres");

    await expect(page.locator(".brand-link")).toHaveAttribute("href", "/inventory");
    await page.locator(".brand-link").click();
    await expect(page).toHaveURL(/\/inventory$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator('nav.nav a[href="/inventory"]')).toHaveAttribute(
      "aria-current",
      "page",
    );

    const toggle = page
      .locator("section.nav-group button.nav-group-toggle")
      .first();
    const controls = await toggle.getAttribute("aria-controls");
    const list = page.locator(`#${controls}`);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(list).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(list).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });

  test("[RM-051] centre directory role scope note, records disclosure and reviewer-only queue link", async ({
    page,
  }) => {
    const expectations: Array<{
      role: QaRole;
      note: string;
      hasQueueLink: boolean;
    }> = [
      {
        role: "master_data_admin",
        note: "You can open a centre and propose corrections. Review change requests in the Centre approvals queue.",
        hasQueueLink: true,
      },
      {
        role: "system_admin",
        note: "You can open a centre and propose corrections. Review change requests in the Centre approvals queue.",
        hasQueueLink: true,
      },
      {
        role: "reporting_manager",
        note: "Read-only centre directory for your role. Review change requests in the Centre approvals queue.",
        hasQueueLink: true,
      },
      {
        role: "inventory_user",
        note: "Read-only centre directory for your role. Open a centre to review its address, contact verification and approved record.",
        hasQueueLink: false,
      },
    ];

    for (const entry of expectations) {
      skipIfRoleUnavailable(entry.role);
      await applyRoleContext(page, entry.role);
      await visit(page, "/centres");
      await expect(page.locator("h1")).toHaveText("Centre directory");
      await expect(page.locator('.report-scope-note[role="note"]')).toHaveText(
        entry.note,
      );

      const disclosure = page.locator("details.centre-help");
      await expect(
        disclosure.locator("summary"),
        `${entry.role} disclosure summary`,
      ).toHaveText("How centre records work");
      await expect(disclosure).not.toHaveAttribute("open", "");
      await disclosure.locator("summary").click();
      await expect(disclosure).toHaveAttribute("open", "");
      const text = await disclosure.innerText();
      expect(text).toContain("Approved centre records");
      expect(text).toContain("increments its version number (v1, v2, …)");
      expect(text).toContain(
        "The Approved column shows when the current version was approved (IST)",
      );
      expect(text).toContain("Updated shows the latest change.");
      expect(text).toContain("Propose correction");

      const queueLinks = disclosure.locator('a[href^="/queue"]');
      if (entry.hasQueueLink) {
        await expect(queueLinks).toHaveCount(1);
        await expect(queueLinks).toHaveAttribute(
          "href",
          "/queue?status=pending",
        );
      } else {
        await expect(queueLinks).toHaveCount(0);
        await expect(disclosure).not.toContainText("/queue");
      }

      // No dead /no-access links anywhere for the permitted roles.
      const deadLinks = await page
        .locator('a[href*="/no-access"]')
        .count();
      expect(deadLinks, `${entry.role} dead links`).toBe(0);

      await disclosure.locator("summary").click();
      await expect(disclosure).not.toHaveAttribute("open", "");
    }
  });

  test("[RM-051] centre detail role notes and correction/verification/audit gating", async ({
    page,
  }) => {
    const expectations: Array<{
      role: QaRole;
      note: string;
      canPropose: boolean;
      canVerify: boolean;
      canAudit: boolean;
    }> = [
      {
        role: "master_data_admin",
        note: "You can propose corrections; approved changes are reviewed in the Centre approvals queue. You can review centre change requests and contact verification codes.",
        canPropose: true,
        canVerify: true,
        canAudit: true,
      },
      {
        role: "system_admin",
        note: "You can propose corrections; approved changes are reviewed in the Centre approvals queue. You can review centre change requests and contact verification codes.",
        canPropose: true,
        canVerify: true,
        canAudit: true,
      },
      {
        role: "reporting_manager",
        note: "Read-only centre view: master data admins or system admins can propose centre corrections. You can review centre change requests and contact verification codes.",
        canPropose: false,
        canVerify: true,
        canAudit: false,
      },
      {
        role: "inventory_user",
        note: "Read-only centre view: master data admins or system admins can propose centre corrections. Only approval roles can review centre requests or issue and verify contact codes.",
        canPropose: false,
        canVerify: false,
        canAudit: false,
      },
    ];

    for (const entry of expectations) {
      skipIfRoleUnavailable(entry.role);
      await applyRoleContext(page, entry.role);
      await visit(page, `/centres/${CENTRE_DETAIL_ID}`);
      await expect(page.locator("h1")).toHaveText(
        "Sunrise Multispeciality Clinic",
      );
      await expect(page.locator('.report-scope-note[role="note"]')).toHaveText(
        entry.note,
      );
      // Version v2 and approved status are visible in the header.
      await expect(page.locator("main#main-content")).toContainText("v2");
      await expect(page.locator("main#main-content")).toContainText("Approved");

      const proposeHeading = page.getByRole("heading", {
        name: "Propose correction",
        exact: true,
      });
      if (entry.canPropose) {
        await expect(proposeHeading).toBeVisible();
      } else {
        await expect(proposeHeading).toHaveCount(0);
      }

      const verificationPanel = page
        .locator(".panel")
        .filter({ hasText: "Contact verification" });
      await expect(verificationPanel).toBeVisible();
      if (entry.canVerify) {
        await expect(
          verificationPanel.getByRole("button", {
            name: "Send verification code",
          }),
        ).toBeVisible();
      } else {
        await expect(
          verificationPanel.getByRole("button", {
            name: "Send verification code",
          }),
        ).toHaveCount(0);
        await expect(verificationPanel).toContainText(
          "Only approval roles (reporting manager, master data or system admin) can issue or verify contact codes.",
        );
      }

      const auditLink = page.getByRole("link", {
        name: "View centre audit / version history",
      });
      if (entry.canAudit) {
        await expect(auditLink).toHaveAttribute(
          "href",
          `/audit?entity=centre&entity_id=${CENTRE_DETAIL_ID}`,
        );
      } else {
        await expect(auditLink).toHaveCount(0);
      }

      // Record panel defines version/approved/updated, and approved change
      // requests are listed with their decision history.
      const recordPanel = page.locator(".panel").filter({ hasText: "Version" });
      await expect(recordPanel).toContainText("v2");
      await expect(recordPanel).toContainText("Last approved");
      const changeRequestsPanel = page
        .locator(".panel")
        .filter({ hasText: "Change requests" });
      if (entry.canVerify) {
        await expect(changeRequestsPanel).toContainText("Approved");
        await expect(changeRequestsPanel).toContainText("Update request");
      } else {
        // Non-approver roles only see requests they raised themselves; the
        // seeded Sunrise correction was raised by another user.
        await expect(changeRequestsPanel).toContainText(
          "No change requests recorded for this centre yet.",
        );
      }
    }
  });

  test("[RM-055] centres shell and table have no horizontal overflow at 375/390/768/1440 and stack cards on mobile", async ({
    page,
  }) => {
    skipIfRoleUnavailable("master_data_admin");
    await applyRoleContext(page, "master_data_admin");
    const activeCentres = await listCentres(page);
    const expectedCount = activeCentres.length;
    expect(expectedCount).toBeGreaterThan(0);

    for (const width of [375, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/centres");

      await expectNoHorizontalOverflow(page);
      await expect(page.locator(".centres-table-table tbody tr")).toHaveCount(
        expectedCount,
      );

      const layout = await page.evaluate(() => {
        const table = document.querySelector(
          ".centres-table-table",
        ) as HTMLTableElement;
        const thead = table.querySelector("thead") as HTMLElement;
        const firstRow = table.querySelector("tbody tr") as HTMLTableRowElement;
        const firstCells = Array.from(firstRow.children) as HTMLElement[];
        const tableBox = table.getBoundingClientRect();
        return {
          viewport: window.innerWidth,
          tableLeft: tableBox.left,
          tableRight: tableBox.right,
          theadDisplay: getComputedStyle(thead).display,
          theadAriaHidden: thead.getAttribute("aria-hidden"),
          cellDisplays: firstCells.map(
            (cell) => getComputedStyle(cell).display,
          ),
          labels: firstCells.map((cell) => cell.getAttribute("data-label")),
          beforeContents: firstCells.map((cell) =>
            getComputedStyle(cell, "::before").content,
          ),
          headerTexts: Array.from(table.querySelectorAll("thead th")).map(
            (th) =>
              th.querySelector(".grid-head-label")?.textContent?.trim() ??
              th.textContent?.trim(),
          ),
          headerScopes: Array.from(table.querySelectorAll("thead th")).map(
            (th) => th.getAttribute("scope"),
          ),
        };
      });

      expect(layout.tableLeft).toBeGreaterThanOrEqual(0);
      expect(layout.tableRight).toBeLessThanOrEqual(layout.viewport + 1);
      expect(layout.theadAriaHidden).toBeNull();
      expect(layout.headerTexts).toEqual([
        "Centre",
        "District",
        "Phones",
        "Version",
        "Approved",
        "Updated",
        "Open",
      ]);
      expect(layout.headerScopes).toEqual(Array(7).fill("col"));
      expect(layout.labels).toEqual([
        "Centre",
        "District",
        "Phones",
        "Version",
        "Approved",
        "Updated",
        "Open",
      ]);

      if (width <= 390) {
        expect(layout.cellDisplays).toEqual(Array(7).fill("block"));
        expect(layout.beforeContents).toEqual(
          layout.labels.map((label) => `"${label}"`),
        );
      } else if (width === 768) {
        expect(layout.theadDisplay).toBe("table-header-group");
        expect(layout.cellDisplays).toEqual(Array(7).fill("table-cell"));
      }

      // The table is exposed with its accessible name, and row links remain
      // usable without the header row being the only label source.
      const table = page.getByRole("table", { name: "Centre directory" });
      await expect(table).toBeVisible();
      await expect(
        table.getByRole("link", { name: "Open Sunrise Multispeciality Clinic" }),
      ).toBeVisible();

      const violations = await seriousAxeViolations(page);
      expect(
        violations,
        `centres axe at ${width}px: ${JSON.stringify(violations)}`,
      ).toEqual([]);

      // Detail view fits as well.
      await visit(page, `/centres/${CENTRE_DETAIL_ID}`);
      await expectNoHorizontalOverflow(page);
      const detailViolations = await seriousAxeViolations(page);
      expect(
        detailViolations,
        `centre detail axe at ${width}px: ${JSON.stringify(detailViolations)}`,
      ).toEqual([]);
    }
  });

  test("[T11/WEB-08] centre directory stacks only when its table container is under 600px, not by window width", async ({
    page,
  }) => {
    skipIfRoleUnavailable("master_data_admin");
    await applyRoleContext(page, "master_data_admin");
    const cases = [
      { width: 1280, horizontal: true },
      { width: 1024, horizontal: true },
      { width: 768, horizontal: true },
      { width: 683, horizontal: true },
      { width: 640, horizontal: false },
      { width: 512, horizontal: false },
      { width: 375, horizontal: false },
    ];
    for (const entry of cases) {
      await page.setViewportSize({ width: entry.width, height: 900 });
      await visit(page, "/centres");
      await expectNoHorizontalOverflow(page);
      const layout = await page.evaluate(() => {
        const wrap = document.querySelector(".centres-table-wrap") as HTMLElement;
        const table = document.querySelector(
          ".centres-table-table",
        ) as HTMLTableElement;
        const row = table.querySelector("tbody tr") as HTMLTableRowElement;
        const cells = Array.from(row.children) as HTMLElement[];
        return {
          containerWidth: wrap.getBoundingClientRect().width,
          horizontal:
            getComputedStyle(table).display === "table" &&
            cells.every((cell) => getComputedStyle(cell).display === "table-cell"),
        };
      });
      expect(
        layout.containerWidth < 600,
        `${entry.width}px container width ${layout.containerWidth}`,
      ).toBe(!entry.horizontal);
      expect(
        layout.horizontal,
        `${entry.width}px horizontal layout (container ${layout.containerWidth}px)`,
      ).toBe(entry.horizontal);
    }
  });

  test("[T12/WEB-02] centre directory headers are uppercase sort buttons driven by the URL", async ({
    page,
  }) => {
    skipIfRoleUnavailable("master_data_admin");
    await applyRoleContext(page, "master_data_admin");
    await page.setViewportSize({ width: 1280, height: 900 });
    await visit(page, "/centres");

    const headers = page.locator(".centres-table-table thead th");
    await expect(headers).toHaveCount(7);
    const headerFacts = await headers.evaluateAll((cells) =>
      cells.map((cell) => {
        const label = cell.querySelector(".grid-head-label");
        const indicator = cell.querySelector(".grid-sort-indicator");
        return {
          label: label?.textContent?.trim() ?? null,
          gridTh: cell.classList.contains("grid-th"),
          textTransform: getComputedStyle(cell).textTransform,
          ariaSort: cell.getAttribute("aria-sort"),
          hasButton: Boolean(cell.querySelector("button[type='submit']")),
          indicatorAriaHidden: indicator?.getAttribute("aria-hidden") ?? null,
        };
      }),
    );
    expect(headerFacts.map((item) => item.label)).toEqual([
      "Centre",
      "District",
      "Phones",
      "Version",
      "Approved",
      "Updated",
      "Open",
    ]);
    expect(headerFacts.every((item) => item.gridTh)).toBe(true);
    expect(
      headerFacts.every((item) => item.textTransform === "uppercase"),
    ).toBe(true);
    expect(headerFacts.slice(0, 6).every((item) => item.hasButton)).toBe(true);
    expect(headerFacts.slice(0, 6).every((item) => item.ariaSort === "none")).toBe(
      true,
    );
    expect(
      headerFacts.slice(0, 6).every((item) => item.indicatorAriaHidden === "true"),
    ).toBe(true);
    expect(headerFacts[6]).toMatchObject({
      hasButton: false,
      ariaSort: null,
      indicatorAriaHidden: null,
    });

    // Centre ascending -> descending via header buttons, URL and aria-sort.
    await page.getByRole("button", { name: "Sort by Centre ascending" }).click();
    await expect(page).toHaveURL(/sort=name_asc/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(
      page.locator("thead th[aria-sort='ascending'] .grid-head-label"),
    ).toHaveText("Centre");
    const namesAsc = await page
      .locator(".centres-table-table tbody tr td[data-label='Centre'] a")
      .allTextContents();
    expect(namesAsc).toEqual(
      [...namesAsc].sort((a, b) => a.localeCompare(b)),
    );

    await page.getByRole("button", { name: "Sort by Centre descending" }).click();
    await expect(page).toHaveURL(/sort=name_desc/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(
      page.locator("thead th[aria-sort='descending'] .grid-head-label"),
    ).toHaveText("Centre");
    const namesDesc = await page
      .locator(".centres-table-table tbody tr td[data-label='Centre'] a")
      .allTextContents();
    expect(namesDesc).toEqual([...namesAsc].reverse());
    await expect(page.locator("#centre-sort")).toHaveValue("name_desc");

    // Filters survive a header sort; cursor/page are not carried; a header
    // sort outside the preset options shows the Column sort option.
    await visit(page, "/centres?status=all");
    const versionButton = page.getByRole("button", {
      name: "Sort by Version ascending",
    });
    const formInputs = await versionButton
      .locator("xpath=ancestor::form")
      .locator("input")
      .evaluateAll((inputs) =>
        inputs.map((input) => ({
          name: (input as HTMLInputElement).name,
          value: (input as HTMLInputElement).value,
        })),
      );
    expect(formInputs).toContainEqual({ name: "status", value: "all" });
    expect(formInputs.some((input) => input.name === "cursor")).toBe(false);
    expect(formInputs.some((input) => input.name === "page")).toBe(false);
    await versionButton.click();
    await expect(page).toHaveURL(/status=all/);
    await expect(page).toHaveURL(/sort=version_asc/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator("#centre-sort")).toHaveValue("version_asc");
    await expect(page.locator("#centre-sort option:checked")).toHaveText(
      "Column sort",
    );
    await expect(
      page.locator("thead th[aria-sort='ascending'] .grid-head-label"),
    ).toHaveText("Version");
    const versions = await page
      .locator(".centres-table-table td[data-label='Version']")
      .allTextContents();
    const numericVersions = versions.map((value) =>
      Number.parseInt(value.replace(/^v/, ""), 10),
    );
    expect(numericVersions).toEqual([...numericVersions].sort((a, b) => a - b));

    await page.getByRole("button", { name: "Sort by Version descending" }).click();
    await expect(page).toHaveURL(/sort=version_desc/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(
      page.locator("thead th[aria-sort='descending'] .grid-head-label"),
    ).toHaveText("Version");
    const versionsDesc = await page
      .locator(".centres-table-table td[data-label='Version']")
      .allTextContents();
    const numericVersionsDesc = versionsDesc.map((value) =>
      Number.parseInt(value.replace(/^v/, ""), 10),
    );
    expect(numericVersionsDesc).toEqual(
      [...numericVersionsDesc].sort((a, b) => b - a),
    );
  });

  test("[RM-055] centres table links are keyboard reachable with a visible focus ring at 390px", async ({
    page,
  }) => {
    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, "/centres");

    let reachedRowLink = false;
    for (let index = 0; index < 100; index += 1) {
      await page.keyboard.press("Tab");
      reachedRowLink = await page.evaluate(
        () =>
          document.activeElement?.closest(".centres-table-table tbody") !==
          null,
      );
      if (reachedRowLink) break;
    }
    expect(reachedRowLink).toBe(true);
    const focus = await page.evaluate(() => {
      const node = document.activeElement as HTMLElement;
      const style = getComputedStyle(node);
      return {
        tag: node.tagName,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        focusVisible: node.matches(":focus-visible"),
      };
    });
    expect(focus.tag).toBe("A");
    expect(focus.focusVisible).toBe(true);
    expect(focus.outlineStyle).not.toBe("none");
    expect(Number.parseFloat(focus.outlineWidth)).toBeGreaterThanOrEqual(2);

    const href = await page.evaluate(() =>
      document.activeElement?.getAttribute("href"),
    );
    expect(href).toMatch(/^\/centres\/[0-9a-f-]+$/);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator("h1")).not.toHaveText("No access to this page");
  });

  test("[RM-062] centre directory search, wildcard escaping, exact PIN, district, status and sort work in the browser", async ({
    page,
  }) => {
    skipIfRoleUnavailable("master_data_admin");
    await applyRoleContext(page, "master_data_admin");
    const centres = await listCentres(page);
    expect(centres.length).toBeGreaterThan(0);
    const centreNames = centres.map((centre) => centre.centre_name);
    await visit(page, "/centres");

    const form = page.locator(
      'form[aria-label="Filter centre directory"]',
    );
    await expect(form).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expect(
      page.locator('form[aria-label="Filter centre directory"] #centre-q'),
    ).toHaveAttribute("name", "q");
    await expect(page.locator('label[for="centre-q"]')).toHaveText(
      "Centre name",
    );
    await expect(page.locator('label[for="centre-district"]')).toHaveText(
      "District",
    );
    await expect(page.locator('label[for="centre-pin"]')).toHaveText(
      "PIN code",
    );
    await expect(page.locator('label[for="centre-status"]')).toHaveText(
      "Status",
    );
    await expect(page.locator('label[for="centre-sort"]')).toHaveText("Sort");
    await expect(page.locator("main#main-content")).toContainText(
      "Wildcards such as % and _ are treated as literal characters.",
    );

    // Browser search: partial case-insensitive name, literal wildcards.
    await page.locator("#centre-q").fill("GREEN");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/q=GREEN/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator("#centre-q")).toHaveValue("GREEN");
    const greenNames = centreNames.filter((name) =>
      name.toLowerCase().includes("green"),
    );
    await expect(
      page.locator(".centres-table-table tbody tr td[data-label='Centre'] a"),
    ).toHaveText(greenNames);

    await visit(page, "/centres?q=%25");
    await expect(
      page.locator(".centres-table-table tbody tr"),
    ).toHaveCount(0);
    const empty = page.locator('.empty[role="status"]');
    await expect(empty).toContainText("No centres match these filters");
    await expect(
      page.locator('a[href="/centres"]', { hasText: "Clear filters" }).first(),
    ).toBeVisible();

    await visit(page, "/centres?q=_");
    await expect(
      page.locator(".centres-table-table tbody tr"),
    ).toHaveCount(0);
    await expect(page.locator('.empty[role="status"]')).toContainText(
      "No centres match these filters",
    );

    // Exact PIN filter (partial PIN does not match).
    const pinned = centres.find((centre) => centre.address?.pin);
    expect(pinned, "at least one centre has a PIN").toBeTruthy();
    const exactPin = pinned!.address!.pin!;
    const pinNames = centres
      .filter((centre) => centre.address?.pin === exactPin)
      .map((centre) => centre.centre_name);
    await visit(page, `/centres?pin=${encodeURIComponent(exactPin)}`);
    const renderedPinNames = await page
      .locator(".centres-table-table tbody tr td[data-label='Centre'] a")
      .allTextContents();
    expect(sorted(renderedPinNames)).toEqual(sorted(pinNames));
    const partialPin = exactPin.slice(0, Math.max(1, exactPin.length - 2));
    const partialPinNames = centres
      .filter((centre) => centre.address?.pin === partialPin)
      .map((centre) => centre.centre_name);
    await visit(page, `/centres?pin=${encodeURIComponent(partialPin)}`);
    if (partialPinNames.length === 0) {
      await expect(
        page.locator(".centres-table-table tbody tr"),
      ).toHaveCount(0);
      await expect(page.locator('.empty[role="status"]')).toContainText(
        "No centres match these filters",
      );
    } else {
      await expect(
        page.locator(".centres-table-table tbody tr td[data-label='Centre'] a"),
      ).toHaveText(partialPinNames);
    }

    // District partial filter.
    const puneNames = centres
      .filter((centre) =>
        (centre.address?.district ?? "").toLowerCase().includes("pune"),
      )
      .map((centre) => centre.centre_name);
    await visit(page, "/centres?district=Pune");
    const renderedPune = await page
      .locator(".centres-table-table tbody tr td[data-label='Centre'] a")
      .allTextContents();
    expect(sorted(renderedPune)).toEqual(sorted(puneNames));
    const mumbaiNames = centres
      .filter((centre) =>
        (centre.address?.district ?? "").toLowerCase().includes("mumbai"),
      )
      .map((centre) => centre.centre_name);
    await visit(page, "/centres?district=Mumbai");
    const renderedMumbai = await page
      .locator(".centres-table-table tbody tr td[data-label='Centre'] a")
      .allTextContents();
    expect(sorted(renderedMumbai)).toEqual(sorted(mumbaiNames));

    // Status filter: active shows all live centres, inactive matches live
    // inactive count (empty filtered state when none are inactive).
    const inactiveCentres = await listCentres(page, "&status=inactive");
    await page.locator("#centre-q").fill("");
    await page.locator("#centre-status").selectOption("inactive");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/status=inactive/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator("#centre-status")).toHaveValue("inactive");
    await expect(
      page.locator(".centres-table-table tbody tr"),
    ).toHaveCount(inactiveCentres.length);
    if (inactiveCentres.length === 0) {
      await expect(page.locator('.empty[role="status"]')).toContainText(
        "No centres match these filters",
      );
    }
    await page
      .locator('a[href="/centres"]', { hasText: "Clear filters" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/centres$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(
      page.locator(".centres-table-table tbody tr"),
    ).toHaveCount(centres.length);

    // Sort options order rows predictably.
    const ascending = [...centreNames].sort((a, b) => a.localeCompare(b));
    await visit(page, "/centres?sort=name_asc");
    await expect(
      page.locator(".centres-table-table tbody tr td[data-label='Centre'] a"),
    ).toHaveText(ascending);
    await visit(page, "/centres?sort=name_desc");
    await expect(
      page.locator(".centres-table-table tbody tr td[data-label='Centre'] a"),
    ).toHaveText([...ascending].reverse());
    await expect(page.locator("#centre-sort")).toHaveValue("name_desc");

    // Row link opens the detail page in the browser.
    const targetCentre =
      centres.find(
        (centre) => centre.centre_name === "Sunrise Multispeciality Clinic",
      ) ?? centres[0];
    await page
      .getByRole("link", { name: targetCentre.centre_name, exact: true })
      .click();
    await expect(page).toHaveURL(/\/centres\/[0-9a-f-]+$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator("h1")).toHaveText(targetCentre.centre_name);
  });

  test("[RM-062] centres role gates deny non-centre roles in the UI and API", async ({
    page,
  }) => {
    for (const role of ["website_admin", "field_visitor"] as const) {
      skipIfRoleUnavailable(role);
      await applyRoleContext(page, role);
      await visit(page, "/centres");
      await expect(page, `${role} centres list denial`).toHaveURL(
        /\/no-access\?required=/,
      );
      await expect(page.locator("h1")).toHaveText("No access to this page");
      await visit(page, `/centres/${CENTRE_DETAIL_ID}`);
      await expect(page, `${role} centre detail denial`).toHaveURL(
        /\/no-access\?required=/,
      );
      const response = (await backendGet(page, "/v1/centres")) as {
        status: number;
        body: any;
      };
      if (role === "field_visitor") {
        // Pure field visitors may read centres (scoped field lookup).
        expect(response.status, "field_visitor backend centres").toBe(200);
      } else {
        // MDA-263/MDA-269: seeded role accounts hold exactly one role, so
        // website_admin is denied centre reads by the backend (mirrors
        // backend/tests/test_centre_roles.py) and the dashboard gate.
        expect(response.status, "website_admin backend centres").toBe(403);
      }
    }

    skipIfRoleUnavailable("inventory_user");
    await applyRoleContext(page, "inventory_user");
    const allowed = (await backendGet(page, "/v1/centres")) as {
      status: number;
      body: any;
    };
    expect(allowed.status).toBe(200);
    expect(allowed.body.items.length).toBeGreaterThan(0);
  });

  test("[RM-062] centres keyboard-only journey submits search, recovers from empty state, and detail page fits 390px", async ({
    page,
  }) => {
    skipIfRoleUnavailable("reporting_manager");
    await applyRoleContext(page, "reporting_manager");
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, "/centres");
    const initialCount = await page
      .locator(".centres-table-table tbody tr")
      .count();
    expect(initialCount).toBeGreaterThan(0);

    const search = page.locator("#centre-q");
    await search.focus();
    await expect(search).toBeFocused();
    await page.keyboard.type("zzz-nomatch");
    await expect(search).toHaveValue("zzz-nomatch");
    await page.keyboard.press("Tab");
    // Tab through district, pin, status and sort to the Search button.
    let onSearch = false;
    for (let index = 0; index < 15; index += 1) {
      const text = await page.evaluate(
        () => document.activeElement?.textContent?.trim() ?? "",
      );
      if (text === "Search") {
        onSearch = true;
        break;
      }
      await page.keyboard.press("Tab");
    }
    expect(onSearch).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/q=zzz-nomatch/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(search).toHaveValue("zzz-nomatch");
    await expect(page.locator('.empty[role="status"]')).toContainText(
      "No centres match these filters",
    );
    await expectNoHorizontalOverflow(page);

    const clear = page
      .locator('a[href="/centres"]', { hasText: "Clear filters" })
      .first();
    await clear.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/centres$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(
      page.locator(".centres-table-table tbody tr"),
    ).toHaveCount(initialCount);

    // Detail page at 390px has no overflow and keeps actions reachable.
    await page
      .locator(".centres-table-table tbody tr td[data-label='Centre'] a")
      .first()
      .click();
    await expect(page).toHaveURL(/\/centres\/[0-9a-f-]+$/);
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expectNoHorizontalOverflow(page);
    await expect(
      page.locator(".panel").filter({ hasText: "Contact verification" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Propose correction", exact: true }),
    ).toHaveCount(0);
  });
});
