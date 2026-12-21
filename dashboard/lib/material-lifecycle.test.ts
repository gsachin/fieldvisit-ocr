import { describe, expect, it } from "vitest";

import {
  computeDeactivationBlockers,
  computeLifecycleSummary,
  computeMaterialLocks,
} from "./material-lifecycle";

const NOW = Date.parse("2026-12-20T12:00:00Z");

const txn = (overrides: Record<string, unknown> = {}) => ({
  id: "txn-1",
  status: "approved",
  transaction_type: "opening",
  quantity: 5,
  unit: "pcs",
  stock_location: "Central store",
  created_at: "2026-12-20T09:00:00Z",
  ...overrides,
});

describe("MW-09 material lifecycle helpers", () => {
  it("computes unit and serialised locks from ledger, balances and holds", () => {
    expect(
      computeMaterialLocks({
        transactions: [],
        materialisedBalances: [],
        activeHolds: [],
        nowMs: NOW,
      }),
    ).toEqual({ unitLocked: false, serialisedLocked: false });

    // Rejected-only history without a balance row does not lock unit (the
    // backend also checks persisted balance rows separately).
    expect(
      computeMaterialLocks({
        transactions: [txn({ status: "rejected" })],
        materialisedBalances: [],
        activeHolds: [],
        nowMs: NOW,
      }),
    ).toEqual({ unitLocked: false, serialisedLocked: false });

    // A proposed movement locks both unit and serial tracking.
    expect(
      computeMaterialLocks({
        transactions: [txn({ status: "proposed" })],
        materialisedBalances: [],
        activeHolds: [],
        nowMs: NOW,
      }),
    ).toEqual({ unitLocked: true, serialisedLocked: true });

    // Materialised balance rows lock unit even if all zero; non-zero/proposed
    // or an active hold locks serial tracking.
    expect(
      computeMaterialLocks({
        transactions: [],
        materialisedBalances: [{ stock_location: "A", on_hand: 0, proposed: 0 }],
        activeHolds: [],
        nowMs: NOW,
      }),
    ).toEqual({ unitLocked: true, serialisedLocked: false });

    expect(
      computeMaterialLocks({
        transactions: [],
        materialisedBalances: [{ stock_location: "A", on_hand: 0, proposed: 0 }],
        activeHolds: [
          {
            id: "h1",
            quantity: 1,
            location_code: "A",
            status: "active",
            expires_at: "2026-12-21T00:00:00Z",
          },
        ],
        nowMs: NOW,
      }),
    ).toEqual({ unitLocked: true, serialisedLocked: true });

    // Expired holds do not lock.
    expect(
      computeMaterialLocks({
        transactions: [],
        materialisedBalances: [],
        activeHolds: [
          {
            id: "h1",
            quantity: 1,
            location_code: "A",
            status: "active",
            expires_at: "2026-12-19T00:00:00Z",
          },
        ],
        nowMs: NOW,
      }),
    ).toEqual({ unitLocked: false, serialisedLocked: false });
  });

  it("computes deactivation blockers in stock → holds → pending order", () => {
    const empty = computeDeactivationBlockers({
      balances: [],
      holds: [],
      pendingTransactions: [],
      nowMs: NOW,
    });
    expect(empty.canChangeActive).toBe(true);
    expect(empty.blockerCode).toBeNull();

    const stock = computeDeactivationBlockers({
      balances: [
        { stock_location: "Central store", on_hand: 2 },
        { stock_location: "Van", on_hand: 0 },
      ],
      holds: [
        {
          id: "h1",
          quantity: 1,
          location_code: "Central store",
          status: "active",
        },
      ],
      pendingTransactions: [txn({ status: "proposed" })],
      nowMs: NOW,
    });
    expect(stock.blockerCode).toBe("MATERIAL_HAS_STOCK");
    expect(stock.stockBlockers).toEqual([
      { location: "Central store", quantity: 2 },
    ]);
    expect(stock.canChangeActive).toBe(false);

    const holds = computeDeactivationBlockers({
      balances: [{ stock_location: "Central store", on_hand: 0 }],
      holds: [
        {
          id: "h1",
          quantity: 3,
          location_code: "Central store",
          status: "active",
          expires_at: "2026-12-21T00:00:00Z",
        },
        {
          id: "h2",
          quantity: 1,
          location_code: "Central store",
          status: "active",
          expires_at: "2026-12-19T00:00:00Z",
        },
        {
          id: "h3",
          quantity: 1,
          location_code: "Central store",
          status: "released",
        },
      ],
      pendingTransactions: [txn({ status: "proposed" })],
      nowMs: NOW,
    });
    expect(holds.blockerCode).toBe("MATERIAL_HAS_HOLDS");
    expect(holds.holdBlockers).toEqual([
      { id: "h1", quantity: 3, location: "Central store" },
    ]);

    const pending = computeDeactivationBlockers({
      balances: [],
      holds: [],
      pendingTransactions: [
        txn({
          status: "proposed",
          transaction_type: "adjustment",
          quantity: -2,
        }),
        txn({ id: "txn-2", status: "approved" }),
      ],
      nowMs: NOW,
    });
    expect(pending.blockerCode).toBe("MATERIAL_HAS_PENDING_TXNS");
    expect(pending.pendingBlockers).toEqual([
      {
        id: "txn-1",
        label: "Adjustment decrease 2 pcs at Central store",
      },
    ]);
  });

  it("summarises stock, pending, holds and last movement", () => {
    const summary = computeLifecycleSummary({
      transactions: [
        txn({ id: "t1", created_at: "2026-12-19T09:00:00Z" }),
        txn({ id: "t2", status: "proposed", created_at: "2026-12-20T10:00:00Z" }),
        txn({ id: "t3", status: "rejected", created_at: "2026-12-18T09:00:00Z" }),
      ],
      balances: [
        { stock_location: "A", on_hand: 4, proposed: -1 },
        { stock_location: "B", on_hand: 2, proposed: 0 },
      ],
      holds: [
        { id: "h1", quantity: 1, status: "active", expires_at: "2026-12-21T00:00:00Z" },
        { id: "h2", quantity: 1, status: "active", expires_at: "2026-12-19T00:00:00Z" },
        { id: "h3", quantity: 1, status: "released" },
      ],
      nowMs: NOW,
    });
    expect(summary).toEqual({
      onHandTotal: 6,
      pendingCount: 1,
      activeHoldCount: 1,
      lastMovementAt: "2026-12-20T10:00:00Z",
    });
  });
});
