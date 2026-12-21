import { describe, expect, it } from "vitest";

import nextConfig from "../next.config";

describe("MW-06 legacy Materials redirect", () => {
  it("308-redirects /admin/materials and its deep links to /inventory/materials", async () => {
    expect(typeof nextConfig.redirects).toBe("function");
    const redirects = await nextConfig.redirects!();
    const root = redirects.find((entry) => entry.source === "/admin/materials");
    expect(root).toMatchObject({
      destination: "/inventory/materials",
      permanent: true,
    });
    // No query/has constraints so the browser query string is preserved.
    expect(root?.has).toBeUndefined();
    expect(root?.missing).toBeUndefined();

    const nested = redirects.find(
      (entry) => entry.source === "/admin/materials/:path*",
    );
    expect(nested).toMatchObject({
      destination: "/inventory/materials/:path*",
      permanent: true,
    });
  });
});
