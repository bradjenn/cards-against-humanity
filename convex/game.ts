import { ConvexError, v } from "convex/values";
import { shuffle } from "../src/domain/deck";
import {
  canStartGame,
  HAND_SIZE,
  MAX_PICK,
  MIN_PLAYERS,
  OFFLINE_AFTER_MS,
  RANDO_NAME,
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
  countVotes,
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
  getVotes,
  hasRule,
  now,
  phaseOf,
  recordSubmission,
  recordVote,
  startNextRound,
  wakeBots,
} from "./rounds";
import { houseRule } from "./schema";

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
    house_rules: game.houseRules ?? [],
    first_czar_id: game.firstCzarId ?? null,
    finale: game.finale ?? null,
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
    is_rando: player.isRando ?? false,
    bot_personality: player.botPersonality ?? null,
  };
}

function toCard(card: Doc<"cards">) {
  return { id: card._id, text: card.text, pick: card.pick };
}

/** The same joke is printed in several packs; one copy per deck is enough. */
const textKey = (card: Doc<"cards">) =>
  card.text.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, "") || card.text;

const isHaiku = (card: Doc<"cards">) => /^make a haiku/i.test(card.text);

async function announce(ctx: MutationCtx, gameId: Id<"games">, text: string) {
  await ctx.db.insert("announcements", { gameId, text });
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
        // Only for show: imports still find packs by their full name.
        name: pack.name.replace(/^CAH: /, ""),
        official: pack.official ?? false,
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

    const [blackCard, judge, players, groups, seat, thoughts, votes, latest] =
      await Promise.all([
        ctx.db.get(round.blackCardId),
        round.judgeId && ctx.db.get(round.judgeId),
        getActivePlayers(ctx, game._id),
        getSubmissionGroups(ctx, round._id),
        getSeat(ctx, game._id, token),
        ctx.db
          .query("botJudgeThoughts")
          .withIndex("by_round", (q) => q.eq("roundId", round._id))
          .collect(),
        getVotes(ctx, round._id),
        ctx.db
          .query("announcements")
          .withIndex("by_game", (q) => q.eq("gameId", game._id))
          .order("desc")
          .first(),
      ]);
    if (!blackCard) return null;

    const isOver = round.winningPlayerId !== null;
    const phase = phaseOf(round, players, groups);
    const mine = groups.filter((group) => group.playerId === seat?._id);
    // An answer that appears just as a name gets its tick isn't anonymous, so
    // nobody sees the others arrive.
    const visible = phase === "WAITING_FOR_SUBMISSIONS" ? mine : groups;
    // Face-down cards and their authors stay on the server until they're due.
    const submissions = await Promise.all(
      visible.map(async (group, index) => ({
        id: group.id,
        cards:
          isOver || index < round.revealedCount
            ? (await getCards(ctx, group.cardIds)).map(toCard)
            : null,
        author: isOver
          ? ((await ctx.db.get(group.playerId))?.name ?? "Someone who left")
          : null,
        is_winner: round.winningSubmissionId
          ? group.id === round.winningSubmissionId
          : group.playerId === round.winningPlayerId,
        votes: isOver
          ? votes.filter((vote) => vote.submissionId === group.id).length
          : 0,
        is_mine: group.playerId === seat?._id,
      })),
    );

    const inPlay = new Set(mine.flatMap((group) => group.cardIds));
    return {
      game: toGame(game),
      announcement: latest && { id: latest._id, text: latest.text },
      round: {
        id: round._id,
        round_number: round.roundNumber,
        judge_id: round.judgeId,
        judge_name: judge?.name ?? null,
        judge_is_bot: judge?.isBot ?? false,
        phase,
      },
      blackCard: toCard(blackCard),
      players: players.map(toPlayer),
      submittedPlayerIds: [...new Set(groups.map((g) => g.playerId))].sort(),
      votedPlayerIds: votes.map((vote) => vote.playerId).sort(),
      submissions,
      thoughts: thoughts
        .sort((a, b) => a.order - b.order)
        .map((thought) => ({ id: thought._id, text: thought.text })),
      me:
        seat && !seat.removed
          ? {
              id: seat._id,
              score: seat.score,
              hand: (await getHand(ctx, seat))
                .filter((card) => !inPlay.has(card._id))
                .map(toCard),
            }
          : null,
    };
  },
});

export const getFinalResults = query({
  args: { slug: v.string(), token: v.string() },
  handler: async (ctx, { slug, token }) => {
    const game = await getGameBySlug(ctx, slug);
    if (game?.status !== "FINISHED") return null;

    const players = await getActivePlayers(ctx, game._id);
    const seat = await getSeat(ctx, game._id, token);
    return {
      game_id: game._id,
      players: players.map(toPlayer).sort((a, b) => b.score - a.score),
      is_playing: !!seat && !seat.removed,
      next_slug: game.nextSlug ?? null,
    };
  },
});

async function insertGame(
  ctx: MutationCtx,
  settings: Pick<
    Doc<"games">,
    "slug" | "packs" | "targetScore" | "houseRules" | "aiJudgingEnabled"
  >,
) {
  if (await getGameBySlug(ctx, settings.slug)) {
    throw new ConvexError("That game name is taken. Try again");
  }
  return await ctx.db.insert("games", {
    ...settings,
    joinCode: generateJoinCode(),
    status: "LOBBY",
    roundNumber: 0,
    createdBy: null,
    aiCallLimit: DEFAULT_AI_CALL_LIMIT,
    aiCallsUsed: 0,
  });
}

export const createGame = mutation({
  args: {
    slug: v.string(),
    packs: v.array(v.id("packs")),
    hostName: v.string(),
    token: v.string(),
    targetScore: v.union(v.number(), v.null()),
    houseRules: v.array(houseRule),
  },
  handler: async (
    ctx,
    { slug, packs, hostName, token, targetScore, houseRules },
  ) => {
    const name = cleanText(hostName, 30);
    if (!name) throw new ConvexError("Enter your name");
    if (packs.length === 0) throw new ConvexError("Pick at least one pack");

    const gameId = await insertGame(ctx, {
      slug,
      packs,
      targetScore,
      houseRules,
      aiJudgingEnabled: false,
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

/** Same people, bots, packs and rules. The first to ask becomes the host. */
export const playAgain = mutation({
  args: { gameId: v.id("games"), token: v.string(), slug: v.string() },
  returns: v.string(),
  handler: async (ctx, { gameId, token, slug }) => {
    const game = await requireGame(ctx, gameId);
    const me = await requirePlayer(ctx, gameId, token);
    if (game.status !== "FINISHED") {
      throw new ConvexError("This game isn't over yet");
    }
    if (game.nextSlug) return game.nextSlug;

    const nextId = await insertGame(ctx, {
      slug,
      packs: game.packs,
      targetScore: game.targetScore,
      houseRules: game.houseRules,
      aiJudgingEnabled: game.aiJudgingEnabled,
    });
    for (const player of await getActivePlayers(ctx, gameId)) {
      if (player.isRando) continue;
      const { _id, _creationTime, ...seat } = player;
      const playerId = await ctx.db.insert("gamePlayers", {
        ...seat,
        gameId: nextId,
        score: 0,
        joinedAt: now(),
      });
      if (!player.isBot) await touchPresence(ctx, nextId, playerId);
      if (_id === me._id) await ctx.db.patch(nextId, { createdBy: playerId });
    }
    await ctx.db.patch(gameId, { nextSlug: slug });
    return slug;
  },
});

/** "I pooped most recently." The last person to say so judges first. */
export const claimFirstCzar = mutation({
  args: { gameId: v.id("games"), token: v.string() },
  handler: async (ctx, { gameId, token }) => {
    const game = await requireGame(ctx, gameId);
    if (game.status !== "LOBBY") return;
    const me = await requirePlayer(ctx, gameId, token);
    await ctx.db.patch(gameId, { firstCzarId: me._id });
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

    const returned = new Set<Id<"cards">>();
    // Before the reveal their cards come back with them; after it they stay in.
    if (roundIsOpen && round.revealedCount === 0) {
      const rows = await ctx.db
        .query("submissions")
        .withIndex("by_round_player", (q) =>
          q.eq("roundId", round._id).eq("playerId", playerId),
        )
        .collect();
      for (const row of rows) {
        returned.add(row.cardId);
        await ctx.db.delete(row._id);
      }
      if (rows.some((row) => row.bet)) {
        await ctx.db.patch(playerId, { score: player.score + 1 });
      }
    }

    for (const row of await getHandRows(ctx, player)) {
      returned.add(row.cardId);
      await ctx.db.delete(row._id);
    }
    const deck = await getDeck(ctx, gameId);
    await ctx.db.patch(deck._id, { white: [...deck.white, ...returned] });

    const remaining = (await getActivePlayers(ctx, gameId)).filter(
      (p) => !p.isRando,
    );
    if (remaining.length < 2 || !remaining.some((p) => !p.isBot)) {
      await finishGame(ctx, gameId);
    } else if (roundIsOpen && round.judgeId === playerId) {
      await startNextRound(ctx, game);
    } else {
      // Theirs may have been the last card, or the last vote, to wait for.
      await wakeBots(ctx, round._id);
      await countVotes(ctx, round._id);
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
    let haiku: Id<"cards"> | undefined;
    const seen = new Set<string>();
    for (const packId of shuffle(game.packs)) {
      if (white.length >= MAX_WHITE_DECK && black.length >= MAX_BLACK_DECK) {
        break;
      }
      const cards = await ctx.db
        .query("cards")
        .withIndex("by_pack", (q) => q.eq("packId", packId))
        .collect();
      for (const card of cards) {
        const key = card.type + textKey(card);
        if (seen.has(key)) continue;
        seen.add(key);
        if (card.type === "WHITE") white.push(card._id);
        else if (hasRule(game, "happyEnding") && isHaiku(card)) {
          haiku = card._id;
        } else if (card.pick <= MAX_PICK) black.push(card._id);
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
      finale: haiku,
    });
    // House rule zero: if Hugh Jackman is playing, he goes first.
    const hugh = players.find((p) => p.name.toLowerCase() === "hugh jackman");
    await ctx.db.patch(gameId, {
      finale: haiku && "ready",
      firstCzarId: hugh?._id ?? game.firstCzarId,
    });
    if (hasRule(game, "rando")) {
      await ctx.db.insert("gamePlayers", {
        gameId,
        name: RANDO_NAME,
        score: 0,
        isBot: true,
        isRando: true,
        joinedAt: now(),
      });
    }
    for (const player of players) {
      if (player.botProfileId) {
        await incrementBotProfileStats(ctx, player.botProfileId, {
          gamesPlayed: 1,
        });
      }
    }
    await startNextRound(ctx, await requireGame(ctx, gameId));
  },
});

export const submitCards = mutation({
  args: {
    roundId: v.id("rounds"),
    token: v.string(),
    cardIds: v.array(v.id("cards")),
    /** Bet a point to play a second card as an answer of its own. */
    gamble: v.boolean(),
  },
  handler: async (ctx, { roundId, token, cardIds, gamble }) => {
    const round = await ctx.db.get(roundId);
    if (!round) throw new ConvexError("Round not found");
    const player = await requirePlayer(ctx, round.gameId, token);
    await recordSubmission(ctx, roundId, player, cardIds, gamble);
  },
});

/** Never Have I Ever (one card and a confession) or Rebooting the Universe. */
export const swapCards = mutation({
  args: {
    gameId: v.id("games"),
    token: v.string(),
    rule: v.union(v.literal("neverHaveIEver"), v.literal("rebooting")),
    cardIds: v.array(v.id("cards")),
  },
  handler: async (ctx, { gameId, token, rule, cardIds }) => {
    const game = await requireGame(ctx, gameId);
    if (game.status !== "IN_PROGRESS" || !hasRule(game, rule)) {
      throw new ConvexError("This game isn't playing with that rule");
    }
    const me = await requirePlayer(ctx, gameId, token);
    const isReboot = rule === "rebooting";
    if (isReboot && me.score < 1) {
      throw new ConvexError("You need a point to trade");
    }

    const leaving = new Set(cardIds);
    if (isReboot ? leaving.size < 1 : leaving.size !== 1) {
      throw new ConvexError(
        isReboot ? "Pick at least one card" : "Confess to one card at a time",
      );
    }
    const round = await getRound(ctx, gameId, game.roundNumber);
    const played = round ? await getSubmissionGroups(ctx, round._id) : [];
    const rows = (await getHandRows(ctx, me)).filter((row) =>
      leaving.has(row.cardId),
    );
    if (
      rows.length !== leaving.size ||
      played.some((entry) => entry.cardIds.some((id) => leaving.has(id)))
    ) {
      throw new ConvexError("That card isn't in your hand");
    }
    const deck = await getDeck(ctx, gameId);
    if (deck.white.length < rows.length) {
      throw new ConvexError("There aren't enough cards left to swap");
    }

    for (const [index, row] of rows.entries()) {
      await ctx.db.patch(row._id, { cardId: deck.white[index] });
    }
    await ctx.db.patch(deck._id, {
      white: [...deck.white.slice(rows.length), ...leaving],
    });
    if (isReboot) {
      await ctx.db.patch(me._id, { score: me.score - 1 });
      await announce(
        ctx,
        gameId,
        `${me.name} traded a point for ${rows.length} new ${rows.length === 1 ? "card" : "cards"}.`,
      );
    } else {
      const [card] = await getCards(ctx, cardIds);
      await announce(
        ctx,
        gameId,
        `${me.name} doesn't know what this means: "${card.text}"`,
      );
    }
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
  // With no Card Czar, anyone at the table can turn the cards over.
  if (live.round.judgeId && player._id !== live.round.judgeId) {
    throw new ConvexError("Only the Card Czar can do that");
  }
  return live;
}

export const revealNextSubmission = mutation({
  args: {
    roundId: v.id("rounds"),
    token: v.string(),
    /** How many were face up for the caller, so two swipes at once turn one. */
    revealed: v.number(),
  },
  handler: async (ctx, { roundId, token, revealed }) => {
    const { round, phase } = await requireJudge(ctx, roundId, token);
    if (phase !== "REVEALING_SUBMISSIONS" || round.revealedCount !== revealed) {
      return;
    }
    await ctx.db.patch(roundId, { revealedCount: revealed + 1 });
    await wakeBots(ctx, roundId);
    // Settles it if everyone who could vote has already left.
    await countVotes(ctx, roundId);
  },
});

export const pickWinner = mutation({
  args: {
    roundId: v.id("rounds"),
    token: v.string(),
    submissionId: v.id("submissions"),
  },
  handler: async (ctx, { roundId, token, submissionId }) => {
    const { round } = await requireJudge(ctx, roundId, token);
    if (!round.judgeId) throw new ConvexError("This table votes for a winner");
    await completeWinner(ctx, roundId, submissionId);
  },
});

export const voteForAnswer = mutation({
  args: {
    roundId: v.id("rounds"),
    token: v.string(),
    submissionId: v.id("submissions"),
  },
  handler: async (ctx, { roundId, token, submissionId }) => {
    const round = await ctx.db.get(roundId);
    if (!round) throw new ConvexError("Round not found");
    const player = await requirePlayer(ctx, round.gameId, token);
    await recordVote(ctx, roundId, player, submissionId);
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

/** Makes the next round the haiku, and so the last. */
export const callHaiku = mutation({
  args: { gameId: v.id("games"), token: v.string() },
  handler: async (ctx, { gameId, token }) => {
    const game = await requireGame(ctx, gameId);
    if (game.status !== "IN_PROGRESS" || game.finale !== "ready") return;
    await requireHost(ctx, game, token);
    await ctx.db.patch(gameId, { finale: "next" });
    await announce(ctx, gameId, "Last round next. It's the haiku.");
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
