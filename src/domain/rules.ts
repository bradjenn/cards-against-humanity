export const MIN_PLAYERS = 3;
export const HAND_SIZE = 10;
/** A few imported black cards ask for up to 10 answers; those are unplayable. */
export const MAX_PICK = 3;
export const DEFAULT_TARGET_SCORE = 7;
/** A player whose last heartbeat is older than this counts as offline. */
export const OFFLINE_AFTER_MS = 45_000;

export function canStartGame(players: readonly unknown[]): boolean {
  return players.length >= MIN_PLAYERS;
}
