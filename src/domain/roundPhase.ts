export type RoundPhase =
  | "WAITING_FOR_SUBMISSIONS"
  | "REVEALING_SUBMISSIONS"
  | "PICKING_WINNER"
  | "ROUND_COMPLETE";

export function getRoundPhase({
  hasWinner,
  revealedCount,
  answerCount,
  isWaiting,
}: {
  hasWinner: boolean;
  revealedCount: number;
  /** Answers on the table. Someone who gambles has two. */
  answerCount: number;
  /** Whether anyone still has to play. */
  isWaiting: boolean;
}): RoundPhase {
  if (hasWinner) return "ROUND_COMPLETE";

  // Once a card is face up, late joiners sit the round out.
  if (revealedCount === 0 && isWaiting) return "WAITING_FOR_SUBMISSIONS";

  return revealedCount < answerCount
    ? "REVEALING_SUBMISSIONS"
    : "PICKING_WINNER";
}
