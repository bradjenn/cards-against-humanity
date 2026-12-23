// Shared round transitions. Every way a round can move forward (a human
// mutation, a scheduled bot, an AI verdict) goes through these helpers.
import { ConvexError } from "convex/values";
import { shuffle } from "../src/domain/deck";
import { getRoundPhase, type RoundPhase } from "../src/domain/roundPhase";
import { HAND_SIZE, type HouseRule } from "../src/domain/rules";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { addBotProfileMemory, incrementBotProfileStats } from "./botProfiles";

const BOT_REVEAL_DELAY_MS = 1800;

export function now() {
  return new Date().toISOString();
}

export function hasRule(game: Doc<"games">, rule: HouseRule) {
  return game.houseRules?.includes(rule) ?? false;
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
  isBet: boolean;
};

export async function getSubmissionGroups(
  ctx: QueryCtx,
  roundId: Id<"rounds">,
): Promise<SubmissionGroup[]> {
  const rows = await ctx.db
    .query("submissions")
    .withIndex("by_round", (q) => q.eq("roundId", roundId))
    .collect();

  const groups = new Map<string, SubmissionGroup>();
  for (const row of rows) {
    const isBet = row.bet === true;
    const key = `${row.playerId}:${isBet}`;
    const group = groups.get(key);
    if (group) group.cardIds.push(row.cardId);
    else
      groups.set(key, {
        id: row._id,
        playerId: row.playerId,
        cardIds: [row.cardId],
        isBet,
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
  submissions: SubmissionGroup[],
): RoundPhase {
  const played = new Set(submissions.map((entry) => entry.playerId));
  return getRoundPhase({
    hasWinner: round.winningPlayerId !== null,
    revealedCount: round.revealedCount,
    answerCount: submissions.length,
    isWaiting: players.some(
      (p) => !p.isRando && p._id !== round.judgeId && !played.has(p._id),
    ),
  });
}

export type LiveRound = NonNullable<Awaited<ReturnType<typeof getLiveRound>>>;

/** The round plus everything needed to act on it, or null if it's over. */
export async function getLiveRound(ctx: QueryCtx, roundId: Id<"rounds">) {
  const round = await ctx.db.get(roundId);
  if (!round) return null;
  const game = await ctx.db.get(round.gameId);
  if (
    game?.status !== "IN_PROGRESS" ||
    game.roundNumber !== round.roundNumber
  ) {
    return null;
  }
  const [players, submissions, blackCard, judge] = await Promise.all([
    getActivePlayers(ctx, game._id),
    getSubmissionGroups(ctx, roundId),
    ctx.db.get(round.blackCardId),
    round.judgeId && ctx.db.get(round.judgeId),
  ]);
  if (!blackCard) return null;

  const phase = phaseOf(round, players, submissions);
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

/** Tops a hand up and returns what's left of the deck. */
export async function dealHand(
  ctx: MutationCtx,
  player: Doc<"gamePlayers">,
  whiteDeck: Id<"cards">[],
  size = HAND_SIZE,
) {
  const need = Math.max(size - (await getHandRows(ctx, player)).length, 0);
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
  gamble = false,
) {
  const live = await getLiveRound(ctx, roundId);
  if (!live || live.round.gameId !== player.gameId) {
    throw new ConvexError("This round is over");
  }
  if (live.round.judgeId === player._id) {
    throw new ConvexError("The Card Czar doesn't play a card");
  }
  if (live.submissions.some((entry) => entry.playerId === player._id)) {
    throw new ConvexError("You've already played this round");
  }
  if (live.phase !== "WAITING_FOR_SUBMISSIONS") {
    throw new ConvexError("Judging has started. You're in from next round");
  }
  const { pick } = live.blackCard;
  if (gamble && pick !== 1) {
    throw new ConvexError("You can only gamble when the card says Pick 1");
  }
  if (gamble && player.score < 1) {
    throw new ConvexError("You need a point to gamble with");
  }
  const count = gamble ? 2 : pick;
  if (cardIds.length !== count || new Set(cardIds).size !== count) {
    throw new ConvexError(
      `Pick ${count} different card${count > 1 ? "s" : ""}`,
    );
  }
  const hand = new Set(
    (await getHandRows(ctx, player)).map((row) => row.cardId),
  );
  if (!cardIds.every((cardId) => hand.has(cardId))) {
    throw new ConvexError("That card isn't in your hand");
  }

  for (const [index, cardId] of cardIds.entries()) {
    await ctx.db.insert("submissions", {
      roundId,
      playerId: player._id,
      cardId,
      ...(gamble && index === 1 && { bet: true }),
      createdAt: now(),
    });
  }
  // The stake leaves now. The winner collects it, or a void round returns it.
  if (gamble) await ctx.db.patch(player._id, { score: player.score - 1 });
  await wakeBots(ctx, roundId);
}

/**
 * Players who still owe a vote. You only get one if you played this round, so
 * nobody can join from more phones to win it.
 */
export async function getMissingVoters(
  ctx: QueryCtx,
  { round, players, submissions }: LiveRound,
) {
  const voted = new Set(
    (await getVotes(ctx, round._id)).map((vote) => vote.playerId),
  );
  return players.filter(
    (p) =>
      !p.isRando &&
      !voted.has(p._id) &&
      submissions.some((entry) => entry.playerId === p._id) &&
      submissions.some((entry) => entry.playerId !== p._id),
  );
}

export async function getVotes(ctx: QueryCtx, roundId: Id<"rounds">) {
  return await ctx.db
    .query("votes")
    .withIndex("by_round", (q) => q.eq("roundId", roundId))
    .collect();
}

export async function recordVote(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  player: Doc<"gamePlayers">,
  submissionId: Id<"submissions">,
) {
  const live = await getLiveRound(ctx, roundId);
  if (live?.phase !== "PICKING_WINNER" || live.round.judgeId) {
    throw new ConvexError("This round isn't ready for votes");
  }
  const choice = live.submissions.find((entry) => entry.id === submissionId);
  if (!choice) throw new ConvexError("That answer isn't in this round");
  if (choice.playerId === player._id) {
    throw new ConvexError("You can't vote for yourself");
  }
  if (!live.submissions.some((entry) => entry.playerId === player._id)) {
    throw new ConvexError("You can vote once you've played a round");
  }
  const votes = await getVotes(ctx, roundId);
  if (votes.some((vote) => vote.playerId === player._id)) {
    throw new ConvexError("You've already voted");
  }
  await ctx.db.insert("votes", { roundId, playerId: player._id, submissionId });
  await countVotes(ctx, roundId);
}

/** Settles a vote once everyone's is in. Safe to call at any time. */
export async function countVotes(ctx: MutationCtx, roundId: Id<"rounds">) {
  const live = await getLiveRound(ctx, roundId);
  if (live?.phase !== "PICKING_WINNER" || live.round.judgeId) return;
  if ((await getMissingVoters(ctx, live)).length > 0) return;

  const votes = await getVotes(ctx, roundId);
  const tally = live.submissions.map((entry) => ({
    id: entry.id,
    count: votes.filter((vote) => vote.submissionId === entry.id).length,
  }));
  const most = Math.max(...tally.map((entry) => entry.count));
  const [winner] = shuffle(tally.filter((entry) => entry.count === most));
  await completeWinner(ctx, roundId, winner.id);
}

/** Starts a bot Czar, or the bots' votes, once it's time. Always safe to call. */
export async function wakeBots(ctx: MutationCtx, roundId: Id<"rounds">) {
  const live = await getLiveRound(ctx, roundId);
  if (live && !live.round.judgeId && live.phase === "PICKING_WINNER") {
    const bots = (await getMissingVoters(ctx, live)).filter((p) => p.isBot);
    for (const [index, bot] of bots.entries()) {
      await ctx.scheduler.runAfter(1500 + index * 900, internal.bots.vote, {
        roundId,
        playerId: bot._id,
      });
    }
    return;
  }
  if (
    live?.judge?.isBot === true &&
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
  /** The odds of winning this round by luck, or null if no person chose. */
  chance: number | null,
) {
  const existing = await ctx.db
    .query("cardStats")
    .withIndex("by_card", (q) => q.eq("cardId", cardId))
    .unique();
  const taste = chance !== null && {
    taste: {
      plays: (existing?.taste?.plays ?? 0) + 1,
      surplus: (existing?.taste?.surplus ?? 0) + (won ? 1 : 0) - chance,
    },
  };

  if (existing) {
    await ctx.db.patch(existing._id, {
      timesPlayed: existing.timesPlayed + 1,
      timesWon: existing.timesWon + (won ? 1 : 0),
      ...taste,
    });
    return;
  }
  await ctx.db.insert("cardStats", {
    cardId,
    timesPlayed: 1,
    timesWon: won ? 1 : 0,
    ...taste,
  });
}

/** Records the verdict. The caller checks who is allowed to give it. */
export async function completeWinner(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  submissionId: Id<"submissions">,
) {
  const live = await getLiveRound(ctx, roundId);
  if (live?.phase !== "PICKING_WINNER") {
    throw new ConvexError("This round isn't ready for a verdict");
  }
  const { round, submissions, blackCard, judge } = live;
  const winning = submissions.find((entry) => entry.id === submissionId);
  const winner = winning && (await ctx.db.get(winning.playerId));
  if (!winner) throw new ConvexError("That answer isn't in this round");

  await ctx.db.patch(roundId, {
    winningPlayerId: winner._id,
    winningSubmissionId: submissionId,
  });
  // One for the round, plus every point that was gambled on it.
  const stakes = submissions.filter((entry) => entry.isBet).length;
  await ctx.db.patch(winner._id, { score: winner.score + 1 + stakes });

  // Bots learning from bots would only reinforce their own taste.
  const deciders = judge
    ? [judge]
    : await Promise.all(
        (await getVotes(ctx, roundId))
          .filter((vote) => vote.submissionId === submissionId)
          .map((vote) => ctx.db.get(vote.playerId)),
      );
  const chance = deciders.some((player) => player && !player.isBot)
    ? 1 / submissions.length
    : null;

  for (const submission of submissions) {
    const didWin = submission.id === submissionId;
    for (const cardId of submission.cardIds) {
      await incrementCardStat(ctx, cardId, didWin, chance);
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

  if (judge?.botProfileId) {
    const cards = await getCards(ctx, winning.cardIds);
    await incrementBotProfileStats(ctx, judge.botProfileId, { judgeRounds: 1 });
    await addBotProfileMemory(ctx, {
      botProfileId: judge.botProfileId,
      gameId: round.gameId,
      roundId,
      kind: "judged_round",
      text: `Judged "${blackCard.text}" and picked ${cards.map((card) => card.text).join(" / ")}.`,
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
  // Rando is at the table, but nobody deals to him or asks him anything.
  const seats = players.filter((player) => !player.isRando);
  const deck = await getDeck(ctx, game._id);
  const previous = await getRound(ctx, game._id, game.roundNumber);
  let white = deck.white;

  const answers = previous ? await getSubmissionGroups(ctx, previous._id) : [];
  if (previous?.winningPlayerId) {
    const played = new Set(answers.flatMap((answer) => answer.cardIds));
    const hands = await ctx.db
      .query("playerHands")
      .withIndex("by_game", (q) => q.eq("gameId", game._id))
      .collect();
    for (const row of hands) {
      if (played.has(row.cardId)) await ctx.db.delete(row._id);
    }
    // Played cards go to the bottom, so a small pack never runs dry.
    // A set, because someone who left mid-round already returned theirs.
    white = [...new Set([...white, ...played])];
  } else {
    for (const answer of answers) {
      const player = await ctx.db.get(answer.playerId);
      if (player?.isRando) white = [...white, ...answer.cardIds];
      if (player && answer.isBet) {
        await ctx.db.patch(player._id, { score: player.score + 1 });
      }
    }
  }

  let [blackCardId, ...black] = deck.black;
  let finale = game.finale;
  const topScore = Math.max(0, ...players.map((player) => player.score));
  const isEnding =
    !blackCardId ||
    finale === "next" ||
    finale === "playing" ||
    (game.targetScore && topScore >= game.targetScore);
  if (isEnding) {
    // The haiku gets one full round, even if its Czar walks out halfway.
    const isHaikuDone = finale === "playing" && previous?.winningPlayerId;
    if (!deck.finale || !finale || isHaikuDone) {
      await finishGame(ctx, game._id);
      return;
    }
    blackCardId = deck.finale;
    black = deck.black;
    finale = "playing";
  }
  const blackCard = await ctx.db.get(blackCardId);
  if (!blackCard || seats.length < 2) {
    await finishGame(ctx, game._id);
    return;
  }

  // Next seat round the table, even if the last Czar has since left.
  const lastJudge = previous?.judgeId && (await ctx.db.get(previous.judgeId));
  const judge = hasRule(game, "godIsDead")
    ? null
    : ((lastJudge
        ? seats.find((p) => p._creationTime > lastJudge._creationTime)
        : seats.find((p) => p._id === game.firstCzarId)) ?? seats[0]);

  const isPackingHeat = hasRule(game, "packingHeat") && blackCard.pick === 2;
  for (const player of seats) {
    const extra = isPackingHeat && player._id !== judge?._id ? 1 : 0;
    white = await dealHand(ctx, player, white, HAND_SIZE + extra);
  }

  const roundNumber = game.roundNumber + 1;
  const roundId = await ctx.db.insert("rounds", {
    gameId: game._id,
    roundNumber,
    blackCardId,
    revealedCount: 0,
    judgeId: judge?._id ?? null,
    winningPlayerId: null,
    createdAt: now(),
  });
  await ctx.db.patch(game._id, { status: "IN_PROGRESS", roundNumber, finale });

  const rando = players.find((player) => player.isRando);
  if (rando && white.length >= blackCard.pick) {
    for (const cardId of white.slice(0, blackCard.pick)) {
      await ctx.db.insert("submissions", {
        roundId,
        playerId: rando._id,
        cardId,
        createdAt: now(),
      });
    }
    white = white.slice(blackCard.pick);
  }
  await ctx.db.patch(deck._id, { white, black });

  // Staggered, so bots feel like people deciding rather than all at once.
  const bots = seats.filter((p) => p.isBot && p._id !== judge?._id);
  for (const [index, bot] of bots.entries()) {
    await ctx.scheduler.runAfter(
      2000 + index * 1200 + Math.random() * 1500,
      internal.bots.submit,
      { roundId, playerId: bot._id, allowAi: true },
    );
  }
}
