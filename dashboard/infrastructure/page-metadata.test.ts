import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

const APP_ROOT = resolve(process.cwd(), "app");

function collectPages(dir: string): string[] {
  const pages: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      pages.push(...collectPages(full));
    } else if (entry === "page.tsx") {
      pages.push(full);
    }
  }
  return pages;
}

function metadataTitles(files: string[]): Map<string, string> {
  const titles = new Map<string, string>();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const match =
      /export const metadata\s*=\s*\{\s*title:\s*"([^"]+)"/.exec(source);
    if (match) {
      titles.set(relative(APP_ROOT, file).replace(/\\/g, "/"), match[1]);
    }
  }
  return titles;
}

describe("G01 / MDA-316 page metadata and route boundaries", () => {
  it("exports a unique browser title for every page route", () => {
    const files = collectPages(APP_ROOT);
    expect(files.length).toBeGreaterThan(20);
    const titles = metadataTitles(files);
    expect(titles.size).toBe(files.length);
    const values = [...titles.values()];
    expect(new Set(values).size).toBe(values.length);
    expect([...titles.values()].every((title) => title.trim().length > 0)).toBe(
      true,
    );
  });

  it("provides loading and error boundaries under the authenticated app shell", () => {
    const shell = join(APP_ROOT, "(app)");
    expect(existsSync(join(shell, "loading.tsx"))).toBe(true);
    expect(existsSync(join(shell, "error.tsx"))).toBe(true);
  });
});
