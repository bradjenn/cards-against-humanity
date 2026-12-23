// Shared round transitions. Every way a round can move forward (a human
// mutation, a scheduled bot, an AI verdict) goes through these helpers.
import { ConvexError } from "convex/values";
import { getRoundPhase, type RoundPhase } from "../src/domain/roundPhase";
import { HAND_SIZE } from "../src/domain/rules";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { addBotProfileMemory, incrementBotProfileStats } from "./botProfiles";

const BOT_REVEAL_DELAY_MS = 1800;

export function now() {
  return new Date().toISOString();
}

/** Players currently at the table, in seating order. */
export async function getActivePlayers(ctx: QueryCtx, gameId: Id<"games">) {
  const players = await ctx.db
    .query("gamePlayers")
    .withIndex("by_game", (q) => q.eq("gameId", gameId))
    .collect();
  return players.filter((player) => player.removed !== true);
}

export async function getRound(
  ctx: QueryCtx,
  gameId: Id<"games">,
  roundNumber: number,
) {
  return await ctx.db
    .query("rounds")
    .withIndex("by_game_round", (q) =>
      q.eq("gameId", gameId).eq("roundNumber", roundNumber),
    )
    .unique();
}

export type SubmissionGroup = {
  /** Id of the first card's row; stands in for the author while judging. */
  id: Id<"submissions">;
  playerId: Id<"gamePlayers">;
  cardIds: Id<"cards">[];
};

export async function getSubmissionGroups(
  ctx: QueryCtx,
  roundId: Id<"rounds">,
): Promise<SubmissionGroup[]> {
  const rows = await ctx.db
    .query("submissions")
    .withIndex("by_round", (q) => q.eq("roundId", roundId))
    .collect();

  const groups = new Map<Id<"gamePlayers">, SubmissionGroup>();
  for (const row of rows) {
    const group = groups.get(row.playerId);
    if (group) group.cardIds.push(row.cardId);
    else
      groups.set(row.playerId, {
        id: row._id,
        playerId: row.playerId,
        cardIds: [row.cardId],
      });
  }
  // Ids are random, so this order is stable but doesn't show who was fastest.
  return [...groups.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

export async function getCards(ctx: QueryCtx, cardIds: Id<"cards">[]) {
  const cards = await Promise.all(cardIds.map((cardId) => ctx.db.get(cardId)));
  return cards.filter((card) => card !== null);
}

export async function getHandRows(ctx: QueryCtx, player: Doc<"gamePlayers">) {
  return await ctx.db
    .query("playerHands")
    .withIndex("by_player", (q) => q.eq("playerId", player._id))
    .collect();
}

export async function getHand(ctx: QueryCtx, player: Doc<"gamePlayers">) {
  const rows = await getHandRows(ctx, player);
  return await getCards(
    ctx,
    rows.map((row) => row.cardId),
  );
}

export function phaseOf(
  round: Doc<"rounds">,
  players: Doc<"gamePlayers">[],
  submissionCount: number,
): RoundPhase {
  return getRoundPhase({
    hasWinner: round.winningPlayerId !== null,
    revealedCount: round.revealedCount,
    submissionCount,
    expectedSubmissions: players.filter((p) => p._id !== round.judgeId).length,
  });
}

/** The round plus everything needed to act on it, or null if it's over. */
export async function getLiveRound(ctx: QueryCtx, roundId: Id<"rounds">) {
  const round = await ctx.db.get(roundId);
  if (!round) return null;
  const game = await ctx.db.get(round.gameId);
  if (
    !game ||
    game.status !== "IN_PROGRESS" ||
    game.roundNumber !== round.roundNumber
  ) {
    return null;
  }
  const [players, submissions, blackCard, judge] = await Promise.all([
    getActivePlayers(ctx, game._id),
    getSubmissionGroups(ctx, roundId),
    ctx.db.get(round.blackCardId),
    ctx.db.get(round.judgeId),
  ]);
  if (!blackCard || !judge) return null;

  const phase = phaseOf(round, players, submissions.length);
  return { round, game, players, submissions, blackCard, judge, phase };
}

export async function getDeck(ctx: QueryCtx, gameId: Id<"games">) {
  const deck = await ctx.db
    .query("decks")
    .withIndex("by_game", (q) => q.eq("gameId", gameId))
    .unique();
  if (!deck) {
    throw new ConvexError("This game is too old to continue. Start a new one.");
  }
  return deck;
}

/** Tops a hand up to HAND_SIZE and returns what's left of the deck. */
export async function dealHand(
  ctx: MutationCtx,
  player: Doc<"gamePlayers">,
  whiteDeck: Id<"cards">[],
) {
  const need = Math.max(HAND_SIZE - (await getHandRows(ctx, player)).length, 0);
  for (const cardId of whiteDeck.slice(0, need)) {
    await ctx.db.insert("playerHands", {
      gameId: player.gameId,
      playerId: player._id,
      cardId,
    });
  }
  return whiteDeck.slice(need);
}

export async function recordSubmission(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  player: Doc<"gamePlayers">,
  cardIds: Id<"cards">[],
) {
  const live = await getLiveRound(ctx, roundId);
  if (!live || live.round.gameId !== player.gameId) {
    throw new ConvexError("This round is over");
  }
  if (live.round.judgeId === player._id) {
    throw new ConvexError("The judge doesn't play a card");
  }
  if (live.submissions.some((entry) => entry.playerId === player._id)) {
    throw new ConvexError("You've already played this round");
  }
  if (live.phase !== "WAITING_FOR_SUBMISSIONS") {
    throw new ConvexError("Judging has started. You're in from next round");
  }
  const { pick } = live.blackCard;
  if (cardIds.length !== pick || new Set(cardIds).size !== pick) {
    throw new ConvexError(`Pick ${pick} different card${pick > 1 ? "s" : ""}`);
  }
  const hand = new Set(
    (await getHandRows(ctx, player)).map((row) => row.cardId),
  );
  if (!cardIds.every((cardId) => hand.has(cardId))) {
    throw new ConvexError("That card isn't in your hand");
  }

  for (const cardId of cardIds) {
    await ctx.db.insert("submissions", {
      roundId,
      playerId: player._id,
      cardId,
      createdAt: now(),
    });
  }
  await wakeBotJudge(ctx, roundId);
}

/** Starts a bot judge once everyone's in. Safe to call at any time. */
export async function wakeBotJudge(ctx: MutationCtx, roundId: Id<"rounds">) {
  const live = await getLiveRound(ctx, roundId);
  if (
    live?.judge.isBot === true &&
    (live.phase === "REVEALING_SUBMISSIONS" || live.phase === "PICKING_WINNER")
  ) {
    await ctx.scheduler.runAfter(BOT_REVEAL_DELAY_MS, internal.bots.judge, {
      roundId,
      allowAi: true,
    });
  }
}

async function incrementCardStat(
  ctx: MutationCtx,
  cardId: Id<"cards">,
  won: boolean,
) {
  const existing = await ctx.db
    .query("cardStats")
    .withIndex("by_card", (q) => q.eq("cardId", cardId))
    .unique();

  if (existing) {
    await ctx.db.patch(existing._id, {
      timesPlayed: existing.timesPlayed + 1,
      timesWon: existing.timesWon + (won ? 1 : 0),
    });
    return;
  }
  await ctx.db.insert("cardStats", {
    cardId,
    timesPlayed: 1,
    timesWon: won ? 1 : 0,
  });
}

/** Records the verdict. The caller checks who is allowed to give it. */
export async function completeWinner(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  winningPlayerId: Id<"gamePlayers">,
) {
  const live = await getLiveRound(ctx, roundId);
  if (live?.phase !== "PICKING_WINNER") {
    throw new ConvexError("This round isn't ready for a verdict");
  }
  const { round, submissions, blackCard, judge } = live;
  const winner = await ctx.db.get(winningPlayerId);
  if (!winner || !submissions.some((s) => s.playerId === winningPlayerId)) {
    throw new ConvexError("The winner has to be someone who played");
  }

  await ctx.db.patch(roundId, { winningPlayerId });
  await ctx.db.patch(winningPlayerId, { score: winner.score + 1 });

  for (const submission of submissions) {
    const didWin = submission.playerId === winningPlayerId;
    for (const cardId of submission.cardIds) {
      await incrementCardStat(ctx, cardId, didWin);
    }

    const player = await ctx.db.get(submission.playerId);
    if (!player?.botProfileId) continue;
    await incrementBotProfileStats(ctx, player.botProfileId, {
      submissions: 1,
      wins: didWin ? 1 : 0,
    });
    const cards = await getCards(ctx, submission.cardIds);
    await addBotProfileMemory(ctx, {
      botProfileId: player.botProfileId,
      gameId: round.gameId,
      roundId,
      kind: didWin ? "won_submission" : "lost_submission",
      text: `${didWin ? "Won" : "Lost"} with ${cards
        .map((card) => card.text)
        .join(" / ")} for "${blackCard.text}".`,
    });
  }

  if (judge.botProfileId) {
    await incrementBotProfileStats(ctx, judge.botProfileId, { judgeRounds: 1 });
    await addBotProfileMemory(ctx, {
      botProfileId: judge.botProfileId,
      gameId: round.gameId,
      roundId,
      kind: "judged_round",
      text: `Judged "${blackCard.text}" and picked ${winner.name}.`,
    });
  }
}

export async function finishGame(ctx: MutationCtx, gameId: Id<"games">) {
  await ctx.db.patch(gameId, { status: "FINISHED" });
  await ctx.db.delete((await getDeck(ctx, gameId))._id);
}

/**
 * Clears the table and deals the next round, or finishes the game. Also used
 * to abandon a round whose judge left: with no winner, played cards stay in
 * their owners' hands.
 */
export async function startNextRound(ctx: MutationCtx, game: Doc<"games">) {
  const players = await getActivePlayers(ctx, game._id);
  const deck = await getDeck(ctx, game._id);
  const previous = await getRound(ctx, game._id, game.roundNumber);
  let white = deck.white;

  if (previous?.winningPlayerId) {
    const played = new Set(
      (await getSubmissionGroups(ctx, previous._id)).flatMap((s) => s.cardIds),
    );
    const hands = await ctx.db
      .query("playerHands")
      .withIndex("by_game", (q) => q.eq("gameId", game._id))
      .collect();
    for (const row of hands) {
      if (played.has(row.cardId)) await ctx.db.delete(row._id);
    }
    // Played cards go to the bottom, so a small pack never runs dry.
    white = [...white, ...played];
  }

  const [blackCardId, ...black] = deck.black;
  const topScore = Math.max(0, ...players.map((player) => player.score));
  if (
    !blackCardId ||
    players.length < 2 ||
    (game.targetScore && topScore >= game.targetScore)
  ) {
    await finishGame(ctx, game._id);
    return;
  }

  for (const player of players) white = await dealHand(ctx, player, white);
  await ctx.db.patch(deck._id, { white, black });

  // Next seat round the table, even if the last judge has since left.
  const lastJudge = previous && (await ctx.db.get(previous.judgeId));
  const judge =
    players.find((p) => p._creationTime > (lastJudge?._creationTime ?? 0)) ??
    players[0];

  const roundNumber = game.roundNumber + 1;
  const roundId = await ctx.db.insert("rounds", {
    gameId: game._id,
    roundNumber,
    blackCardId,
    revealedCount: 0,
    judgeId: judge._id,
    winningPlayerId: null,
    createdAt: now(),
  });
  await ctx.db.patch(game._id, { status: "IN_PROGRESS", roundNumber });

  // Staggered, so bots feel like people deciding rather than all at once.
  const bots = players.filter((p) => p.isBot && p._id !== judge._id);
  for (const [index, bot] of bots.entries()) {
    await ctx.scheduler.runAfter(
      2000 + index * 1200 + Math.random() * 1500,
      internal.bots.submit,
      { roundId, playerId: bot._id, allowAi: true },
    );
  }
}
