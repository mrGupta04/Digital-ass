import { describe, it, expect } from "vitest";
import domain from "../lib/domain.js";

const {
  planPrice,
  collectContribution,
  collectIndependentDonation,
  enforceLatestFiveScores,
  syncSubscriptionState,
  evaluateDraw
} = domain;

describe("domain logic", () => {
  it("returns correct plan prices", () => {
    expect(planPrice("monthly")).toBe(49);
    expect(planPrice("yearly")).toBe(499);
  });

  it("collects contribution with expected split", () => {
    const store = {
      contributions: []
    };

    const user = {
      id: "u1",
      subscription: {
        plan: "monthly",
        charityId: "c1",
        charityPercent: 10,
        status: "inactive"
      }
    };

    collectContribution(store, user);

    expect(store.contributions).toHaveLength(1);
    expect(store.contributions[0].amount).toBe(49);
    expect(store.contributions[0].charityAmount).toBe(4.9);
    expect(store.contributions[0].prizePoolAmount).toBe(14.7);
    expect(user.subscription.status).toBe("active");
  });

  it("retains only latest 5 scores", () => {
    const store = {
      scores: [
        { id: "1", userId: "u1", score: 10, date: "2026-03-01" },
        { id: "2", userId: "u1", score: 11, date: "2026-03-02" },
        { id: "3", userId: "u1", score: 12, date: "2026-03-03" },
        { id: "4", userId: "u1", score: 13, date: "2026-03-04" },
        { id: "5", userId: "u1", score: 14, date: "2026-03-05" },
        { id: "6", userId: "u1", score: 15, date: "2026-03-06" },
        { id: "7", userId: "u2", score: 20, date: "2026-03-07" }
      ]
    };

    enforceLatestFiveScores(store, "u1");

    const u1Scores = store.scores.filter((row) => row.userId === "u1");
    expect(u1Scores).toHaveLength(5);
    expect(u1Scores.find((row) => row.id === "1")).toBeFalsy();
  });

  it("marks active subscription as lapsed when renewal date has passed", () => {
    const user = {
      id: "u1",
      subscription: {
        status: "active",
        renewalDate: "2025-01-01T00:00:00.000Z"
      }
    };

    const changed = syncSubscriptionState(user, new Date("2026-03-01T00:00:00.000Z"));
    expect(changed).toBe(true);
    expect(user.subscription.status).toBe("lapsed");
  });

  it("records independent donations", () => {
    const store = { donations: [] };
    collectIndependentDonation(store, {
      charityId: "c1",
      amount: 12.345,
      email: "donor@example.com"
    });

    expect(store.donations).toHaveLength(1);
    expect(store.donations[0].amount).toBe(12.35);
    expect(store.donations[0].charityId).toBe("c1");
  });

  it("evaluates draw and applies tier pools", () => {
    const store = {
      users: [
        { id: "u1", subscription: { status: "active" } },
        { id: "u2", subscription: { status: "active" } }
      ],
      scores: [
        { userId: "u1", score: 1, date: "2026-03-01" },
        { userId: "u1", score: 2, date: "2026-03-02" },
        { userId: "u1", score: 3, date: "2026-03-03" },
        { userId: "u1", score: 4, date: "2026-03-04" },
        { userId: "u1", score: 5, date: "2026-03-05" },
        { userId: "u2", score: 6, date: "2026-03-01" },
        { userId: "u2", score: 7, date: "2026-03-02" },
        { userId: "u2", score: 8, date: "2026-03-03" },
        { userId: "u2", score: 9, date: "2026-03-04" },
        { userId: "u2", score: 10, date: "2026-03-05" }
      ],
      contributions: [
        { month: "2026-03", prizePoolAmount: 100 },
        { month: "2026-03", prizePoolAmount: 50 }
      ],
      rollover5: 25
    };

    const draw = evaluateDraw(store, "2026-03", "random");

    expect(draw.numbers).toHaveLength(5);
    expect(draw.payoutSummary.totalPool).toBe(175);
    expect(draw.payoutSummary.tier5Pool).toBe(70);
    expect(draw.payoutSummary.tier4Pool).toBe(61.25);
    expect(draw.payoutSummary.tier3Pool).toBe(43.75);
  });
});
