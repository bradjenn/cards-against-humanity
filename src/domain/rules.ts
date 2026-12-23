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

export const RANDO_NAME = "Rando Cardrissian";

/** Optional rules, picked when a game is created. Names are the official ones. */
export const HOUSE_RULES = [
  {
    key: "happyEnding",
    name: "Happy Ending",
    detail: "The last round is the haiku. Read it dramatically.",
    isDefault: true,
  },
  {
    key: "neverHaveIEver",
    name: "Never Have I Ever",
    detail: "Swap a card you don't get. Everyone will be told.",
    isDefault: true,
  },
  {
    key: "rebooting",
    name: "Rebooting the Universe",
    detail: "Trade a point for as many new cards as you like.",
    isDefault: false,
  },
  {
    key: "packingHeat",
    name: "Packing Heat",
    detail: "Everyone draws an extra card before a Pick 2.",
    isDefault: false,
  },
  {
    key: "rando",
    name: "Rando Cardrissian",
    detail: "Plays random cards. If he wins, be ashamed.",
    isDefault: false,
  },
  {
    key: "godIsDead",
    name: "God Is Dead",
    detail: "No Card Czar. Everyone votes for their favorite.",
    isDefault: false,
  },
] as const;

export type HouseRule = (typeof HOUSE_RULES)[number]["key"];
