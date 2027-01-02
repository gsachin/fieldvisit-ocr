import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const evidenceState = vi.hoisted(() => ({ failed: false }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: () => [evidenceState.failed, () => undefined],
  };
});

import { MaterialSlipEvidence } from "./MaterialSlipEvidence";

describe("MaterialSlipEvidence (row 102)", () => {
  it("renders authorized BFF attachment URL, alt text and open full size", () => {
    evidenceState.failed = false;
    const html = renderToStaticMarkup(
      createElement(MaterialSlipEvidence, {
        attachmentId: "att-1",
        materialName: "X-Ray Tube Fuse 5A",
        ticketCode: "TKT-2027-0042",
      }),
    );
    expect(html).toContain("/api/attachments/att-1");
    expect(html).toContain(
      "Material slip for X-Ray Tube Fuse 5A (TKT-2027-0042)",
    );
    expect(html).toContain("Open full size");
    expect(html).toContain('rel="noreferrer"');
    expect(html).not.toContain("storage");
  });

  it("shows fallback when image cannot be displayed", () => {
    evidenceState.failed = true;
    const html = renderToStaticMarkup(
      createElement(MaterialSlipEvidence, {
        attachmentId: "att-1",
        materialName: "Fan",
      }),
    );
    expect(html).toContain("could not be displayed");
    expect(html).toContain("Open full size");
  });
});
