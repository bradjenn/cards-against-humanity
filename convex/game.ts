import { ConvexError, v } from "convex/values";
import { shuffle } from "../src/domain/deck";
import {
  canStartGame,
  HAND_SIZE,
  MAX_PICK,
  MIN_PLAYERS,
  OFFLINE_AFTER_MS,
} from "../src/domain/rules";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import {
  buildCustomBotProfile,
  buildRosterBotProfile,
  ensureRosterBotProfile,
  incrementBotProfileStats,
  inferBotPersonalityFromPrompt,
} from "./botProfiles";
import { DEFAULT_AI_CALL_LIMIT, isAiAvailable } from "./bots";
import { rosterBots } from "./rosterBots";
import {
  completeWinner,
  dealHand,
  finishGame,
  getActivePlayers,
  getCards,
  getDeck,
  getHand,
  getHandRows,
  getLiveRound,
  getRound,
  getSubmissionGroups,
  now,
  phaseOf,
  recordSubmission,
  startNextRound,
  wakeBotJudge,
} from "./rounds";

const MAX_WHITE_DECK = 1500;
const MAX_BLACK_DECK = 300;

const tokenArg = v.union(v.string(), v.null());

function cleanText(value: string, maxLength: number) {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function generateJoinCode(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function toGame(game: Doc<"games">) {
  return {
    id: game._id,
    slug: game.slug,
    join_code: game.joinCode,
    round_number: game.roundNumber,
    target_score: game.targetScore ?? null,
    status: game.status,
    created_by: game.createdBy,
    ai_judging_enabled: game.aiJudgingEnabled ?? false,
    ai_call_limit: game.aiCallLimit ?? DEFAULT_AI_CALL_LIMIT,
  };
}

function toPlayer(player: Doc<"gamePlayers">) {
  return {
    id: player._id,
    name: player.name,
    score: player.score,
    is_bot: player.isBot ?? false,
    bot_personality: player.botPersonality ?? null,
  };
}

function toCard(card: Doc<"cards">) {
  return { id: card._id, text: card.text, pick: card.pick };
}

async function getGameBySlug(ctx: QueryCtx, slug: string) {
  return await ctx.db
    .query("games")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

async function getSeat(
  ctx: QueryCtx,
  gameId: Id<"games">,
  token: string | null,
) {
  // Rows without a token (bots, old games) must never match a missing one.
  if (!token) return null;
  return await ctx.db
    .query("gamePlayers")
    .withIndex("by_game_token", (q) =>
      q.eq("gameId", gameId).eq("token", token),
    )
    .unique();
}

async function requirePlayer(
  ctx: QueryCtx,
  gameId: Id<"games">,
  token: string,
) {
  const player = await getSeat(ctx, gameId, token);
  if (!player || player.removed) {
    throw new ConvexError("You're not in this game");
  }
  return player;
}

/** The host, or anyone at the table while the host is offline. */
async function requireHost(ctx: QueryCtx, game: Doc<"games">, token: string) {
  const player = await requirePlayer(ctx, game._id, token);
  if (player._id === game.createdBy) return player;

  const host = game.createdBy && (await ctx.db.get(game.createdBy));
  if (host && !host.removed) {
    const seen = await ctx.db
      .query("presence")
      .withIndex("by_player", (q) => q.eq("playerId", host._id))
      .unique();
    if (seen && Date.now() - seen.lastSeen < OFFLINE_AFTER_MS) {
      throw new ConvexError("Only the host can do that");
    }
  }
  return player;
}

async function requireGame(ctx: QueryCtx, gameId: Id<"games">) {
  const game = await ctx.db.get(gameId);
  if (!game) throw new ConvexError("Game not found");
  return game;
}

async function requireLobby(ctx: QueryCtx, gameId: Id<"games">, token: string) {
  const game = await requireGame(ctx, gameId);
  if (game.status !== "LOBBY") {
    throw new ConvexError("The game has already started");
  }
  await requireHost(ctx, game, token);
  return game;
}

async function touchPresence(
  ctx: MutationCtx,
  gameId: Id<"games">,
  playerId: Id<"gamePlayers">,
) {
  const existing = await ctx.db
    .query("presence")
    .withIndex("by_player", (q) => q.eq("playerId", playerId))
    .unique();
  const lastSeen = Date.now();
  if (existing) await ctx.db.patch(existing._id, { lastSeen });
  else await ctx.db.insert("presence", { gameId, playerId, lastSeen });
}

export const getPacks = query({
  args: {},
  handler: async (ctx) => {
    const packs = await ctx.db.query("packs").collect();

    return packs
      .map((pack) => ({
        id: pack._id,
        name: pack.name,
        white_card_count: pack.whiteCardCount ?? 0,
        black_card_count: pack.blackCardCount ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const getLobby = query({
  args: { slug: v.string(), token: tokenArg },
  handler: async (ctx, { slug, token }) => {
    const game = await getGameBySlug(ctx, slug);
    if (!game) return null;
    const players = await getActivePlayers(ctx, game._id);
    const seat = await getSeat(ctx, game._id, token);
    return {
      game: toGame(game),
      players: players.map(toPlayer),
      me_id: seat && !seat.removed ? seat._id : null,
      ai_available: isAiAvailable(),
    };
  },
});

export const findGameByCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const game = await ctx.db
      .query("games")
      .withIndex("by_join_code", (q) =>
        q.eq("joinCode", code.trim().toUpperCase()),
      )
      .first();
    return game?.slug ?? null;
  },
});

export const getPresence = query({
  args: { gameId: v.id("games") },
  handler: async (ctx, { gameId }) => {
    const rows = await ctx.db
      .query("presence")
      .withIndex("by_game", (q) => q.eq("gameId", gameId))
      .collect();
    return rows.map((row) => ({
      player_id: row.playerId,
      last_seen: row.lastSeen,
    }));
  },
});

export const heartbeat = mutation({
  args: { gameId: v.id("games"), token: v.string() },
  handler: async (ctx, { gameId, token }) => {
    const player = await getSeat(ctx, gameId, token);
    if (player && !player.removed) {
      await touchPresence(ctx, gameId, player._id);
    }
  },
});

export const getRoundPage = query({
  args: { slug: v.string(), roundNumber: v.number(), token: tokenArg },
  handler: async (ctx, { slug, roundNumber, token }) => {
    const game = await getGameBySlug(ctx, slug);
    if (!game) return null;
    const round = await getRound(ctx, game._id, roundNumber);
    if (!round) return null;

    const [blackCard, judge, players, groups, seat, thoughts] =
      await Promise.all([
        ctx.db.get(round.blackCardId),
        ctx.db.get(round.judgeId),
        getActivePlayers(ctx, game._id),
        getSubmissionGroups(ctx, round._id),
        getSeat(ctx, game._id, token),
        ctx.db
          .query("botJudgeThoughts")
          .withIndex("by_round", (q) => q.eq("roundId", round._id))
          .collect(),
      ]);
    if (!blackCard || !judge) return null;

    const isOver = round.winningPlayerId !== null;
    // Face-down cards and their authors stay on the server until they're due.
    const submissions = await Promise.all(
      groups.map(async (group, index) => ({
        id: group.id,
        cards:
          isOver || index < round.revealedCount
            ? (await getCards(ctx, group.cardIds)).map(toCard)
            : null,
        author: isOver
          ? ((await ctx.db.get(group.playerId))?.name ?? "Someone who left")
          : null,
        is_winner: group.playerId === round.winningPlayerId,
        is_mine: group.playerId === seat?._id,
      })),
    );

    return {
      game: toGame(game),
      round: {
        id: round._id,
        round_number: round.roundNumber,
        judge_id: round.judgeId,
        judge_name: judge.name,
        judge_is_bot: judge.isBot ?? false,
        phase: phaseOf(round, players, groups.length),
      },
      blackCard: toCard(blackCard),
      players: players.map(toPlayer),
      submittedPlayerIds: groups.map((group) => group.playerId).sort(),
      submissions,
      thoughts: thoughts
        .sort((a, b) => a.order - b.order)
        .map((thought) => ({ id: thought._id, text: thought.text })),
      me:
        seat && !seat.removed
          ? {
              id: seat._id,
              hand: (await getHand(ctx, seat)).map(toCard),
              submittedCardIds:
                groups.find((group) => group.playerId === seat._id)?.cardIds ??
                [],
            }
          : null,
    };
  },
});

export const getFinalResults = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const game = await getGameBySlug(ctx, slug);
    if (!game || game.status !== "FINISHED") return null;

    const players = await getActivePlayers(ctx, game._id);
    return players.map(toPlayer).sort((a, b) => b.score - a.score);
  },
});

export const createGame = mutation({
  args: {
    slug: v.string(),
    packs: v.array(v.id("packs")),
    hostName: v.string(),
    token: v.string(),
    targetScore: v.union(v.number(), v.null()),
  },
  handler: async (ctx, { slug, packs, hostName, token, targetScore }) => {
    const name = cleanText(hostName, 30);
    if (!name) throw new ConvexError("Enter your name");
    if (packs.length === 0) throw new ConvexError("Pick at least one pack");
    if (await getGameBySlug(ctx, slug)) {
      throw new ConvexError("That game name is taken. Try again");
    }

    const gameId = await ctx.db.insert("games", {
      slug,
      packs,
      joinCode: generateJoinCode(),
      status: "LOBBY",
      roundNumber: 0,
      targetScore,
      createdBy: null,
      aiJudgingEnabled: false,
      aiCallLimit: DEFAULT_AI_CALL_LIMIT,
      aiCallsUsed: 0,
    });
    const hostId = await ctx.db.insert("gamePlayers", {
      gameId,
      name,
      score: 0,
      isBot: false,
      token,
      joinedAt: now(),
    });
    await ctx.db.patch(gameId, { createdBy: hostId });
    await touchPresence(ctx, gameId, hostId);
  },
});

export const updateAiSettings = mutation({
  args: { gameId: v.id("games"), token: v.string(), enabled: v.boolean() },
  handler: async (ctx, { gameId, token, enabled }) => {
    await requireLobby(ctx, gameId, token);
    await ctx.db.patch(gameId, { aiJudgingEnabled: enabled });
  },
});

export const joinGame = mutation({
  args: { gameId: v.id("games"), name: v.string(), token: v.string() },
  handler: async (ctx, { gameId, name, token }) => {
    const game = await requireGame(ctx, gameId);
    if (game.status === "FINISHED") {
      throw new ConvexError("This game has finished");
    }

    let player = await getSeat(ctx, gameId, token);
    if (player && !player.removed) return;

    if (player) {
      // Back after leaving or being dropped: same seat, same score.
      await ctx.db.patch(player._id, { removed: false });
    } else {
      const safeName = cleanText(name, 30);
      if (!safeName) throw new ConvexError("Enter your name");
      const players = await getActivePlayers(ctx, gameId);
      if (
        players.some((p) => p.name.toLowerCase() === safeName.toLowerCase())
      ) {
        throw new ConvexError("Someone here already has that name");
      }
      const playerId = await ctx.db.insert("gamePlayers", {
        gameId,
        name: safeName,
        score: 0,
        isBot: false,
        token,
        joinedAt: now(),
      });
      player = await ctx.db.get(playerId);
    }
    if (!player) throw new ConvexError("Could not join this game");
    await touchPresence(ctx, gameId, player._id);

    if (game.status === "IN_PROGRESS") {
      const deck = await getDeck(ctx, gameId);
      if (deck.white.length < HAND_SIZE) {
        throw new ConvexError("There aren't enough cards left to deal you in");
      }
      await ctx.db.patch(deck._id, {
        white: await dealHand(ctx, player, deck.white),
      });
    }
  },
});

export const addBotPlayer = mutation({
  args: { gameId: v.id("games"), token: v.string() },
  handler: async (ctx, { gameId, token }) => {
    await requireLobby(ctx, gameId, token);

    const taken = new Set(
      (await getActivePlayers(ctx, gameId)).map((player) => player.name),
    );
    const [rosterBot] = shuffle(rosterBots.filter((b) => !taken.has(b.name)));
    if (!rosterBot) throw new ConvexError("Every bot is already playing");

    await ctx.db.insert("gamePlayers", {
      gameId,
      name: rosterBot.name,
      score: 0,
      isBot: true,
      botPersonality: rosterBot.personality,
      botAiMode: "full",
      botProfileId: await ensureRosterBotProfile(ctx, rosterBot),
      botPrompt: rosterBot.prompt,
      botProfile: buildRosterBotProfile(rosterBot),
      joinedAt: now(),
    });
  },
});

export const addCustomAiBot = mutation({
  args: {
    gameId: v.id("games"),
    token: v.string(),
    name: v.string(),
    prompt: v.string(),
  },
  handler: async (ctx, { gameId, token, name, prompt }) => {
    await requireLobby(ctx, gameId, token);

    const safeName = cleanText(name, 30);
    const safePrompt = cleanText(prompt, 600);
    if (safeName.length < 2) throw new ConvexError("Give the bot a name");
    if (safePrompt.length < 10) {
      throw new ConvexError("Say a bit more about how this bot should play");
    }
    const players = await getActivePlayers(ctx, gameId);
    if (players.some((p) => p.name.toLowerCase() === safeName.toLowerCase())) {
      throw new ConvexError("Someone here already has that name");
    }

    await ctx.db.insert("gamePlayers", {
      gameId,
      name: safeName,
      score: 0,
      isBot: true,
      botPersonality: inferBotPersonalityFromPrompt(safePrompt),
      botAiMode: "full",
      botPrompt: safePrompt,
      botProfile: buildCustomBotProfile(safeName, safePrompt),
      joinedAt: now(),
    });
    await ctx.db.patch(gameId, { aiJudgingEnabled: true });
  },
});

/** Take a player off the table. Anyone can remove themselves. */
export const removePlayer = mutation({
  args: {
    gameId: v.id("games"),
    token: v.string(),
    playerId: v.id("gamePlayers"),
  },
  handler: async (ctx, { gameId, token, playerId }) => {
    const game = await requireGame(ctx, gameId);
    if (game.status === "FINISHED") return;
    const me = await requirePlayer(ctx, gameId, token);
    if (me._id !== playerId) await requireHost(ctx, game, token);

    const player = await ctx.db.get(playerId);
    if (!player || player.gameId !== gameId || player.removed) return;

    if (game.status === "LOBBY") await ctx.db.delete(playerId);
    else await ctx.db.patch(playerId, { removed: true });

    if (game.createdBy === playerId) {
      const heir = (await getActivePlayers(ctx, gameId)).find((p) => !p.isBot);
      await ctx.db.patch(gameId, { createdBy: heir?._id ?? null });
    }
    if (game.status === "LOBBY") return;

    const round = await getRound(ctx, gameId, game.roundNumber);
    if (!round) return;
    const roundIsOpen = round.winningPlayerId === null;

    // Before the reveal their cards come back with them; after it they stay in.
    if (roundIsOpen && round.revealedCount === 0) {
      const rows = await ctx.db
        .query("submissions")
        .withIndex("by_round_player", (q) =>
          q.eq("roundId", round._id).eq("playerId", playerId),
        )
        .collect();
      for (const row of rows) await ctx.db.delete(row._id);
    }

    const hand = await getHandRows(ctx, player);
    for (const row of hand) await ctx.db.delete(row._id);
    const deck = await getDeck(ctx, gameId);
    await ctx.db.patch(deck._id, {
      white: [...deck.white, ...hand.map((row) => row.cardId)],
    });

    const remaining = await getActivePlayers(ctx, gameId);
    if (remaining.length < 2 || !remaining.some((p) => !p.isBot)) {
      await finishGame(ctx, gameId);
    } else if (roundIsOpen && round.judgeId === playerId) {
      await startNextRound(ctx, game);
    } else {
      await wakeBotJudge(ctx, round._id);
    }
  },
});

export const startGame = mutation({
  args: { gameId: v.id("games"), token: v.string() },
  handler: async (ctx, { gameId, token }) => {
    const game = await requireLobby(ctx, gameId, token);
    const players = await getActivePlayers(ctx, gameId);
    if (!canStartGame(players)) {
      throw new ConvexError(`You need at least ${MIN_PLAYERS} players`);
    }

    // shortcut: with more packs than one deck can hold, each game uses a random
    // subset of them. Sample across packs if people notice packs missing.
    const white: Id<"cards">[] = [];
    const black: Id<"cards">[] = [];
    for (const packId of shuffle(game.packs)) {
      if (white.length >= MAX_WHITE_DECK && black.length >= MAX_BLACK_DECK) {
        break;
      }
      const cards = await ctx.db
        .query("cards")
        .withIndex("by_pack", (q) => q.eq("packId", packId))
        .collect();
      for (const card of cards) {
        if (card.type === "WHITE") white.push(card._id);
        else if (card.pick <= MAX_PICK) black.push(card._id);
      }
    }
    if (black.length === 0) {
      throw new ConvexError(
        "These packs have no black cards. Add another pack",
      );
    }
    if (white.length < players.length * HAND_SIZE) {
      throw new ConvexError(
        `These packs only have ${white.length} white cards. ${players.length} players need ${players.length * HAND_SIZE}`,
      );
    }

    await ctx.db.insert("decks", {
      gameId,
      white: shuffle(white).slice(0, MAX_WHITE_DECK),
      black: shuffle(black).slice(0, MAX_BLACK_DECK),
    });
    for (const player of players) {
      if (player.botProfileId) {
        await incrementBotProfileStats(ctx, player.botProfileId, {
          gamesPlayed: 1,
        });
      }
    }
    await startNextRound(ctx, game);
  },
});

export const submitCards = mutation({
  args: {
    roundId: v.id("rounds"),
    token: v.string(),
    cardIds: v.array(v.id("cards")),
  },
  handler: async (ctx, { roundId, token, cardIds }) => {
    const round = await ctx.db.get(roundId);
    if (!round) throw new ConvexError("Round not found");
    const player = await requirePlayer(ctx, round.gameId, token);
    await recordSubmission(ctx, roundId, player, cardIds);
  },
});

async function requireJudge(
  ctx: QueryCtx,
  roundId: Id<"rounds">,
  token: string,
) {
  const live = await getLiveRound(ctx, roundId);
  if (!live) throw new ConvexError("This round is over");
  const player = await requirePlayer(ctx, live.game._id, token);
  if (player._id !== live.round.judgeId) {
    throw new ConvexError("Only the judge can do that");
  }
  return live;
}

export const revealNextSubmission = mutation({
  args: { roundId: v.id("rounds"), token: v.string() },
  handler: async (ctx, { roundId, token }) => {
    const { round, phase } = await requireJudge(ctx, roundId, token);
    if (phase !== "REVEALING_SUBMISSIONS") return;
    await ctx.db.patch(roundId, { revealedCount: round.revealedCount + 1 });
  },
});

export const pickWinner = mutation({
  args: {
    roundId: v.id("rounds"),
    token: v.string(),
    submissionId: v.id("submissions"),
  },
  handler: async (ctx, { roundId, token, submissionId }) => {
    const { submissions } = await requireJudge(ctx, roundId, token);
    const winner = submissions.find((entry) => entry.id === submissionId);
    if (!winner) throw new ConvexError("That answer isn't in this round");
    await completeWinner(ctx, roundId, winner.playerId);
  },
});

export const advanceRound = mutation({
  args: { roundId: v.id("rounds"), token: v.string() },
  handler: async (ctx, { roundId, token }) => {
    const live = await getLiveRound(ctx, roundId);
    // Someone else already moved on; the client follows the game by itself.
    if (!live) return;
    if (live.phase !== "ROUND_COMPLETE") {
      throw new ConvexError("This round still needs a winner");
    }
    const player = await requirePlayer(ctx, live.game._id, token);
    if (player._id !== live.round.judgeId) {
      await requireHost(ctx, live.game, token);
    }
    await startNextRound(ctx, live.game);
  },
});

export const endGame = mutation({
  args: { gameId: v.id("games"), token: v.string() },
  handler: async (ctx, { gameId, token }) => {
    const game = await requireGame(ctx, gameId);
    if (game.status !== "IN_PROGRESS") return;
    await requireHost(ctx, game, token);
    await finishGame(ctx, gameId);
  },
});
