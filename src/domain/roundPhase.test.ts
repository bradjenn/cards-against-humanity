import { describe, expect, it } from "vitest";
import { getRoundPhase } from "./roundPhase";

const base = {
  hasWinner: false,
  revealedCount: 0,
  submissionCount: 0,
  expectedSubmissions: 2,
};

describe("getRoundPhase", () => {
  it("walks through a round", () => {
    expect(getRoundPhase(base)).toBe("WAITING_FOR_SUBMISSIONS");
    expect(getRoundPhase({ ...base, submissionCount: 2 })).toBe(
      "REVEALING_SUBMISSIONS",
    );
    expect(
      getRoundPhase({ ...base, submissionCount: 2, revealedCount: 2 }),
    ).toBe("PICKING_WINNER");
    expect(getRoundPhase({ ...base, hasWinner: true })).toBe("ROUND_COMPLETE");
  });

  it("does not go back to waiting when someone joins mid-reveal", () => {
    expect(
      getRoundPhase({
        ...base,
        submissionCount: 2,
        revealedCount: 1,
        expectedSubmissions: 3,
      }),
    ).toBe("REVEALING_SUBMISSIONS");
  });
});
