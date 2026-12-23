import { describe, expect, it } from "vitest";
import { getRoundPhase } from "./roundPhase";

const base = {
  hasWinner: false,
  revealedCount: 0,
  answerCount: 0,
  isWaiting: true,
};

describe("getRoundPhase", () => {
  it("walks through a round", () => {
    expect(getRoundPhase(base)).toBe("WAITING_FOR_SUBMISSIONS");
    expect(getRoundPhase({ ...base, answerCount: 2, isWaiting: false })).toBe(
      "REVEALING_SUBMISSIONS",
    );
    expect(
      getRoundPhase({
        ...base,
        answerCount: 2,
        revealedCount: 2,
        isWaiting: false,
      }),
    ).toBe("PICKING_WINNER");
    expect(getRoundPhase({ ...base, hasWinner: true })).toBe("ROUND_COMPLETE");
  });

  it("does not go back to waiting when someone joins mid-reveal", () => {
    expect(
      getRoundPhase({
        ...base,
        answerCount: 2,
        revealedCount: 1,
      }),
    ).toBe("REVEALING_SUBMISSIONS");
  });
});
