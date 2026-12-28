/**
 * MDA-256 / MDA-098: shared centre change-request diff rows.
 */

import { describe, expect, it } from "vitest";

import type { ChangeRequest } from "../domain/types";
import { changeRequestDiffRows } from "./change-request-diff";

function baseRequest(overrides: Partial<ChangeRequest> = {}): ChangeRequest {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    centre_id: "centre-1",
    kind: "update",
    status: "pending",
    previous_values: null,
    proposed_values: {},
    reason: null,
    requester_user_id: "u-1",
    requester_name: "Rahul",
    requester_phone: "+919876543210",
    submission_id: null,
    reviewer_user_id: null,
    reviewer_name: null,
    decision_comment: null,
    created_at: "2026-12-06T10:00:00Z",
    decided_at: null,
    ...overrides,
  };
}

describe("changeRequestDiffRows", () => {
  it("builds proposed-only rows for a create request", () => {
    const rows = changeRequestDiffRows(
      baseRequest({
        kind: "create",
        proposed_values: {
          centre: {
            centre_name: "New Centre",
            phones: ["+911", "+912"],
            services: ["X-ray"],
          },
          address: { line1: "1 Main St", district: "Pune", pin: "411001" },
          location: { latitude: 18.5, longitude: 73.8 },
        },
      }),
    );
    const byLabel = new Map(rows.map((row) => [row.label, row]));
    expect(byLabel.get("Centre name")?.proposed).toBe("New Centre");
    expect(byLabel.get("Centre name")?.current).toBeUndefined();
    expect(byLabel.get("Phones")?.proposed).toEqual(["+911", "+912"]);
    expect(byLabel.get("District")?.proposed).toBe("Pune");
    expect(byLabel.get("Latitude")?.proposed).toBe(18.5);
    expect(byLabel.get("Longitude")?.proposed).toBe(73.8);
  });

  it("shows one Post Office row falling back to legacy post_office_name", () => {
    const createRows = changeRequestDiffRows(
      baseRequest({
        kind: "create",
        proposed_values: { address: { post_office_name: "Legacy PO" } },
      }),
    );
    const createLabels = createRows.map((row) => row.label);
    expect(createLabels).toContain("Post Office");
    expect(createLabels).not.toContain("Post office name");
    expect(
      createRows.find((row) => row.label === "Post Office")?.proposed,
    ).toBe("Legacy PO");

    const updateRows = changeRequestDiffRows(
      baseRequest({
        kind: "update",
        previous_values: { address: { post_office: "Old PO" } },
        proposed_values: {
          changes: {},
          address: { post_office_name: "New Legacy PO" },
        },
      }),
    );
    const postRows = updateRows.filter((row) => row.label === "Post Office");
    expect(postRows).toHaveLength(1);
    expect(postRows[0]).toEqual({
      label: "Post Office",
      current: "Old PO",
      proposed: "New Legacy PO",
      changed: true,
    });
  });

  it("builds current vs proposed changed rows for an update request", () => {
    const changes = {
      centre_name: "New Name",
      phones: ["+910", "+911"],
      custom_field: "kept",
    } as unknown as ChangeRequest["proposed_values"]["changes"];
    const rows = changeRequestDiffRows(
      baseRequest({
        kind: "update",
        previous_values: {
          centre: { centre_name: "Old Name", phones: ["+910"] },
          address: { pin: "411001" },
          centre_version: 2,
        },
        proposed_values: {
          changes,
          address: { pin: "411002" },
        },
      }),
    );
    const byLabel = new Map(rows.map((row) => [row.label, row]));
    expect(byLabel.get("Centre name")).toEqual({
      label: "Centre name",
      current: "Old Name",
      proposed: "New Name",
      changed: true,
    });
    expect(byLabel.get("Phones")).toEqual({
      label: "Phones",
      current: ["+910"],
      proposed: ["+910", "+911"],
      changed: true,
    });
    expect(byLabel.get("PIN")).toEqual({
      label: "PIN",
      current: "411001",
      proposed: "411002",
      changed: true,
    });
    expect(byLabel.get("custom_field")?.changed).toBe(true);
    expect(byLabel.get("custom_field")?.proposed).toBe("kept");
  });
});
