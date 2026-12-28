// @vitest-environment jsdom
/**
 * MDA-255 / IU-113: centre directory narrow layout.
 *
 * The centre list is a semantic table with real column headers (no
 * aria-hidden headings), data-label cells for the <600px container stacked
 * card layout (T11/WEB-08: based on the table container width, not the
 * window), and CSS that removes the fixed 760px inner-scroll grid. The
 * <=860px shell turns the sidebar into a compact wrapping top bar.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  CENTRE_ROLES: [
    "inventory_user",
    "master_data_admin",
    "system_admin",
    "reporting_manager",
  ],
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Master Admin",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  }),
}));

import CentresPage from "../app/(app)/centres/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const centre = {
  id: "11111111-1111-4111-8111-111111111111",
  centre_name: "Anita Diagnostic Centre",
  centre_code: "ADC-1",
  owner_name: null,
  contact_name: null,
  phones: ["+919876543210", "+919812345678"],
  services: ["X-ray"],
  working_hours: null,
  status: "active",
  version: 3,
  latitude: null,
  longitude: null,
  address: {
    id: "addr-1",
    line1: "Main Road",
    line2: null,
    locality: null,
    district: "Pune",
    state: "Maharashtra",
    pin: "411001",
    post_office: null,
    post_office_name: null,
    latitude: null,
    longitude: null,
    verification_status: "unverified",
  },
  approved_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:00:00Z",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiGet.mockResolvedValue({ items: [centre], next_cursor: null });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage() {
  const element = (await CentresPage({
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  await act(async () => root.render(element));
}

const cssPath = [
  resolve(process.cwd(), "app", "globals.css"),
  resolve(process.cwd(), "dashboard", "app", "globals.css"),
].find((candidate) => existsSync(candidate));
if (!cssPath) throw new Error("globals.css not found from the test cwd");
const css = readFileSync(cssPath, "utf8");

function mediaBlock(maxWidth: number): string {
  const marker = `@media (max-width: ${maxWidth}px)`;
  const start = css.indexOf(marker);
  if (start < 0) throw new Error(`missing ${marker}`);
  let depth = 0;
  let opened = false;
  for (let index = start; index < css.length; index += 1) {
    if (css[index] === "{") {
      depth += 1;
      opened = true;
    } else if (css[index] === "}") {
      depth -= 1;
      if (opened && depth === 0) return css.slice(start, index + 1);
    }
  }
  throw new Error(`unterminated ${marker}`);
}

describe("MDA-255 centre directory semantic table", () => {
  it("renders accessible column headers and labelled cells without aria-hidden headings", async () => {
    await renderPage();

    const table = container.querySelector("table.centres-table-table");
    expect(table).not.toBeNull();
    expect(
      container.querySelector(
        ".centres-table-wrap > .centres-table > table.centres-table-table",
      ),
    ).not.toBeNull();
    expect(table?.querySelector("caption")?.textContent).toBe("Centre directory");

    const headers = Array.from(table?.querySelectorAll("thead th") ?? []);
    expect(
      headers.map((header) =>
        header.querySelector(".grid-head-label")?.textContent?.trim(),
      ),
    ).toEqual([
      "Centre",
      "District",
      "Phones",
      "Version",
      "Approved",
      "Updated",
      "Open",
    ]);
    expect(headers.every((header) => header.getAttribute("scope") === "col")).toBe(
      true,
    );
    expect(
      headers.every((header) => header.classList.contains("grid-th")),
    ).toBe(true);
    expect(headers.slice(0, 6).every((header) => header.querySelector("button"))).toBe(
      true,
    );
    expect(headers[6]?.querySelector("button")).toBeNull();
    expect(headers[6]?.getAttribute("aria-sort")).toBeNull();
    expect(table?.querySelector('[aria-hidden="true"] thead, thead[aria-hidden="true"]')).toBeNull();
    expect(container.querySelector(".table-head")).toBeNull();
    expect(container.querySelector("a.table-row")).toBeNull();

    const cells = Array.from(table?.querySelectorAll("tbody td") ?? []);
    expect(cells.map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Centre",
      "District",
      "Phones",
      "Version",
      "Approved",
      "Updated",
      "Open",
    ]);
    expect(cells[0]?.textContent).toContain("Anita Diagnostic Centre");
    expect(cells[1]?.textContent).toContain("Pune");
    expect(cells[2]?.textContent).toContain("+919876543210, +919812345678");
    expect(cells[3]?.textContent).toContain("v3");
    expect(cells[6]?.querySelector("a")?.getAttribute("aria-label")).toBe(
      "Open Anita Diagnostic Centre",
    );
    for (const link of Array.from(cells[0]?.querySelectorAll("a") ?? [])) {
      expect(link.getAttribute("href")).toBe(
        "/centres/11111111-1111-4111-8111-111111111111",
      );
    }
  });

  it("has compact wrapping shell and table-container stacked card CSS under 600px", () => {
    const shell860 = mediaBlock(860);
    expect(shell860).toContain(".sidebar");
    expect(shell860).toMatch(/flex-direction:\s*row;/);
    expect(shell860).toMatch(/flex-wrap:\s*wrap;/);
    expect(shell860).toMatch(/height:\s*auto;/);
    expect(shell860).not.toMatch(/height:\s*100dvh/);

    const compactCss = css.replace(/\s+/g, " ");
    expect(compactCss).toContain(
      ".centres-table-wrap { container-type: inline-size; container-name: centres-table; }",
    );
    expect(compactCss).toContain(
      ".grid-th { text-transform: uppercase; letter-spacing: 0.04em; }",
    );
    // Window media queries must no longer drive the centre table layout.
    const narrow760 = Array.from(css.matchAll(/@media \(max-width: 760px\)/g)).map(
      (match) => {
        const start = match.index ?? 0;
        let depth = 0;
        let opened = false;
        for (let index = start; index < css.length; index += 1) {
          if (css[index] === "{") {
            depth += 1;
            opened = true;
          } else if (css[index] === "}") {
            depth -= 1;
            if (opened && depth === 0) return css.slice(start, index + 1);
          }
        }
        return "";
      },
    );
    expect(
      narrow760.some((block) => block.includes(".centres-table-table")),
    ).toBe(false);
    const marker = "@container centres-table (max-width: 599.98px)";
    const start = css.indexOf(marker);
    expect(start).toBeGreaterThanOrEqual(0);
    let depth = 0;
    let opened = false;
    let end = css.length;
    for (let index = start; index < css.length; index += 1) {
      if (css[index] === "{") {
        depth += 1;
        opened = true;
      } else if (css[index] === "}") {
        depth -= 1;
        if (opened && depth === 0) {
          end = index + 1;
          break;
        }
      }
    }
    const containerBlock = css.slice(start, end).replace(/\s+/g, " ");
    expect(containerBlock).toContain(".centres-table { overflow-x: visible;");
    expect(containerBlock).toContain(
      ".centres-table-table td::before { content: attr(data-label);",
    );
    expect(containerBlock).not.toMatch(/min-width:\s*760px/);

    const narrow560 = mediaBlock(560).replace(/\s+/g, " ");
    expect(narrow560).toContain(".page-head { flex-direction: column;");
    expect(narrow560).toContain(
      ".search { width: 100%; flex-wrap: wrap;",
    );

    // The old fixed six-column grid is no longer used by the centres list.
    expect(container.querySelector(".centres-table .table-row")).toBeNull();
  });
});
