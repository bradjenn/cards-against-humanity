export type RoundPhase =
  | "WAITING_FOR_SUBMISSIONS"
  | "REVEALING_SUBMISSIONS"
  | "PICKING_WINNER"
  | "ROUND_COMPLETE";

export function getRoundPhase({
  hasWinner,
  revealedCount,
  submissionCount,
  expectedSubmissions,
}: {
  hasWinner: boolean;
  revealedCount: number;
  submissionCount: number;
  expectedSubmissions: number;
}): RoundPhase {
  if (hasWinner) return "ROUND_COMPLETE";

  // Once a card is face up, late joiners sit the round out.
  if (revealedCount === 0 && submissionCount < expectedSubmissions) {
    return "WAITING_FOR_SUBMISSIONS";
  }

  return revealedCount < submissionCount
    ? "REVEALING_SUBMISSIONS"
    : "PICKING_WINNER";
}
