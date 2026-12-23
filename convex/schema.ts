import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const cardType = v.union(v.literal("WHITE"), v.literal("BLACK"));
const gameStatus = v.union(
  v.literal("LOBBY"),
  v.literal("IN_PROGRESS"),
  v.literal("FINISHED"),
);
const botPersonality = v.union(
  v.literal("chaotic"),
  v.literal("deadpan"),
  v.literal("edgy"),
  v.literal("literal"),
  v.literal("wholesome"),
);
const botAiMode = v.union(v.literal("deterministic"), v.literal("full"));
const botMemoryKind = v.union(
  v.literal("won_submission"),
  v.literal("lost_submission"),
  v.literal("judged_round"),
);

export default defineSchema({
  packs: defineTable({
    name: v.string(),
    whiteCardCount: v.optional(v.number()),
    blackCardCount: v.optional(v.number()),
  }).index("by_name", ["name"]),

  cards: defineTable({
    packId: v.id("packs"),
    text: v.string(),
    type: cardType,
    pick: v.number(),
  })
    .index("by_pack", ["packId"])
    .index("by_type", ["type"])
    .index("by_pack_type", ["packId", "type"]),

  games: defineTable({
    slug: v.string(),
    packs: v.array(v.id("packs")),
    roundNumber: v.number(),
    /** Points needed to win. Null means play until the host ends the game. */
    targetScore: v.optional(v.union(v.number(), v.null())),
    status: gameStatus,
    createdBy: v.union(v.id("gamePlayers"), v.null()),
    joinCode: v.string(),
    aiJudgingEnabled: v.optional(v.boolean()),
    aiCallLimit: v.optional(v.number()),
    aiCallsUsed: v.optional(v.number()),
    // Legacy: only on games created before decks had their own table.
    whiteDeck: v.optional(v.array(v.id("cards"))),
    blackDeck: v.optional(v.array(v.id("cards"))),
    judgeIndex: v.optional(v.number()),
  })
    .index("by_slug", ["slug"])
    .index("by_join_code", ["joinCode"]),

  // Kept off `games` so listing games never loads thousands of card ids.
  decks: defineTable({
    gameId: v.id("games"),
    white: v.array(v.id("cards")),
    black: v.array(v.id("cards")),
  }).index("by_game", ["gameId"]),

  gamePlayers: defineTable({
    gameId: v.id("games"),
    name: v.string(),
    score: v.number(),
    /** Private to the player's browser. Never return it from a query. */
    token: v.optional(v.string()),
    /** Left or was removed mid-game. The row stays so past rounds still read. */
    removed: v.optional(v.boolean()),
    isConnected: v.optional(v.boolean()), // Legacy, replaced by `presence`.
    isBot: v.optional(v.boolean()),
    botPersonality: v.optional(botPersonality),
    botAiMode: v.optional(botAiMode),
    botProfileId: v.optional(v.id("botProfiles")),
    botPrompt: v.optional(v.string()),
    botProfile: v.optional(v.string()),
    joinedAt: v.string(),
  })
    .index("by_game", ["gameId"])
    .index("by_game_name", ["gameId", "name"])
    .index("by_game_token", ["gameId", "token"]),

  // Heartbeats live apart from gamePlayers so they don't re-run game queries.
  presence: defineTable({
    gameId: v.id("games"),
    playerId: v.id("gamePlayers"),
    lastSeen: v.number(),
  })
    .index("by_game", ["gameId"])
    .index("by_player", ["playerId"]),

  rounds: defineTable({
    gameId: v.id("games"),
    roundNumber: v.number(),
    blackCardId: v.id("cards"),
    revealedCount: v.number(),
    judgeId: v.id("gamePlayers"),
    winningPlayerId: v.union(v.id("gamePlayers"), v.null()),
    createdAt: v.string(),
  })
    .index("by_game", ["gameId"])
    .index("by_game_round", ["gameId", "roundNumber"]),

  playerHands: defineTable({
    gameId: v.id("games"),
    playerId: v.id("gamePlayers"),
    cardId: v.id("cards"),
  })
    .index("by_game", ["gameId"])
    .index("by_player", ["playerId"])
    .index("by_game_player", ["gameId", "playerId"]),

  submissions: defineTable({
    roundId: v.id("rounds"),
    playerId: v.id("gamePlayers"),
    cardId: v.id("cards"),
    createdAt: v.string(),
  })
    .index("by_round", ["roundId"])
    .index("by_round_player", ["roundId", "playerId"]),

  cardStats: defineTable({
    cardId: v.id("cards"),
    timesPlayed: v.number(),
    timesWon: v.number(),
  }).index("by_card", ["cardId"]),

  botJudgeThoughts: defineTable({
    roundId: v.id("rounds"),
    order: v.number(),
    text: v.string(),
    createdAt: v.string(),
  }).index("by_round", ["roundId"]),

  botProfiles: defineTable({
    rosterKey: v.optional(v.string()),
    name: v.string(),
    prompt: v.string(),
    profile: v.string(),
    personality: botPersonality,
    isReusable: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_roster_key", ["rosterKey"])
    .index("by_name", ["name"])
    .index("by_personality", ["personality"]),

  botProfileStats: defineTable({
    botProfileId: v.id("botProfiles"),
    gamesPlayed: v.number(),
    submissions: v.number(),
    wins: v.number(),
    judgeRounds: v.number(),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_bot_profile", ["botProfileId"]),

  botProfileMemories: defineTable({
    botProfileId: v.id("botProfiles"),
    gameId: v.id("games"),
    roundId: v.id("rounds"),
    kind: botMemoryKind,
    text: v.string(),
    createdAt: v.string(),
  }).index("by_bot_profile", ["botProfileId"]),
});
