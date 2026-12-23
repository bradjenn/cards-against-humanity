/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HouseRule } from "../src/domain/rules";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

function setup() {
  const t = convexTest(schema, modules);

  const addPack = (white: number, blackPicks: number[]) =>
    t.run(async (ctx) => {
      const packId = await ctx.db.insert("packs", { name: "Test" });
      for (let i = 0; i < white; i++) {
        await ctx.db.insert("cards", {
          packId,
          text: `White ${i}`,
          type: "WHITE",
          pick: 1,
        });
      }
      for (const [i, pick] of blackPicks.entries()) {
        await ctx.db.insert("cards", {
          packId,
          text: `Black ${i} _`,
          type: "BLACK",
          pick,
        });
      }
      return packId;
    });

  const create = async (
    packs: Id<"packs">[],
    guests: string[],
    targetScore: number | null = null,
    houseRules: HouseRule[] = [],
  ) => {
    await t.mutation(api.game.createGame, {
      slug: "test",
      packs,
      hostName: "ann",
      token: "ann",
      targetScore,
      houseRules,
    });
    const lobby = await t.query(api.game.getLobby, {
      slug: "test",
      token: null,
    });
    const gameId = lobby?.game.id as Id<"games">;
    for (const name of guests) {
      await t.mutation(api.game.joinGame, { gameId, name, token: name });
    }
    return gameId;
  };

  const page = async (token: string | null, roundNumber = 1) => {
    const data = await t.query(api.game.getRoundPage, {
      slug: "test",
      roundNumber,
      token,
    });
    if (!data) throw new Error("No round");
    return data;
  };

  const play = async (token: string, roundNumber = 1, gamble = false) => {
    const { me, round, blackCard } = await page(token, roundNumber);
    const cardIds = (me?.hand ?? [])
      .slice(0, gamble ? 2 : blackCard.pick)
      .map((c) => c.id);
    await t.mutation(api.game.submitCards, {
      roundId: round.id,
      token,
      cardIds,
      gamble,
    });
    return cardIds;
  };

  /** Turns every answer over and returns them. */
  const reveal = async (token: string, roundNumber = 1) => {
    const { round, submissions } = await page(token, roundNumber);
    for (let revealed = 0; revealed < submissions.length; revealed++) {
      await t.mutation(api.game.revealNextSubmission, {
        roundId: round.id,
        token,
        revealed,
      });
    }
    return (await page(token, roundNumber)).submissions;
  };

  const next = async (token: string, roundNumber = 1) => {
    const { round } = await page(token, roundNumber);
    await t.mutation(api.game.advanceRound, { roundId: round.id, token });
  };

  /** The Czar turns everything over and crowns this player's first answer. */
  const crown = async (czar: string, winner: string, roundNumber = 1) => {
    await reveal(czar, roundNumber);
    const { round, submissions } = await page(winner, roundNumber);
    await t.mutation(api.game.pickWinner, {
      roundId: round.id,
      token: czar,
      submissionId: submissions.find((entry) => entry.is_mine)
        ?.id as Id<"submissions">,
    });
  };

  const scores = async (roundNumber = 1) =>
    Object.fromEntries(
      (await page(null, roundNumber)).players.map((p) => [p.name, p.score]),
    );

  const status = async () =>
    (await t.query(api.game.getLobby, { slug: "test", token: null }))?.game;

  return {
    t,
    addPack,
    create,
    page,
    play,
    reveal,
    next,
    crown,
    scores,
    status,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the video call", () => {
  it("connects callers without showing anyone else how", async () => {
    const { t } = setup();
    const packId = await t.run((ctx) =>
      ctx.db.insert("packs", { name: "Test" }),
    );
    await t.mutation(api.game.createGame, {
      slug: "test",
      packs: [packId],
      hostName: "ann",
      token: "ann",
      targetScore: null,
      houseRules: [],
      videoCall: true,
    });
    const lobby = () =>
      t.query(api.game.getLobby, { slug: "test", token: "ann" });
    const gameId = (await lobby())?.game.id as Id<"games">;
    for (const name of ["bob", "cat"]) {
      await t.mutation(api.game.joinGame, { gameId, name, token: name });
    }
    const join = (token: string) =>
      t.mutation(api.call.joinCall, { gameId, token, cameraOff: false });
    const call = (token: string) =>
      t.query(api.call.getCall, { gameId, token });

    await expect(join("stranger")).rejects.toThrow("not in this game");
    const [ann, bob] = [await join("ann"), await join("bob")];
    await join("cat");
    const send = (token: string, from: typeof ann, description: string) =>
      t.mutation(api.call.sendSignal, {
        gameId,
        token,
        from,
        to: bob,
        description,
      });
    await send("ann", ann, "first");
    await send("ann", ann, "second");
    // Cat can see Ann's id, but can't speak for her.
    await send("cat", ann, "forged");

    expect((await call("bob"))?.signals).toEqual([
      { from: ann, description: "second" },
    ]);
    expect((await call("cat"))?.signals).toEqual([]);
    expect(await call("stranger")).toBeNull();

    await t.mutation(api.call.setCameraOff, {
      gameId,
      token: "ann",
      cameraOff: true,
    });
    expect(
      (await call("bob"))?.callers.filter((c) => c.camera_off),
    ).toMatchObject([{ id: ann }]);

    // Joining from a second tab takes over from the first.
    const moved = await join("ann");
    await t.mutation(api.call.leaveCall, { gameId, token: "ann", id: ann });
    expect((await call("bob"))?.callers.map((c) => c.id)).toContain(moved);
    expect((await call("bob"))?.signals).toEqual([]);

    const bobId = (await lobby())?.players.find((p) => p.name === "bob")?.id;
    await t.mutation(api.game.removePlayer, {
      gameId,
      token: "ann",
      playerId: bobId as Id<"gamePlayers">,
    });
    expect((await call("ann"))?.callers).toHaveLength(2);
  });

  it("stays out of games in one room", async () => {
    const { t, addPack, create } = setup();
    const gameId = await create([await addPack(1, [1])], []);
    await expect(
      t.mutation(api.call.joinCall, {
        gameId,
        token: "ann",
        cameraOff: false,
      }),
    ).rejects.toThrow("no video call");
  });
});

describe("a round between people", () => {
  it("keeps answers anonymous, enforces roles, and ends at the target", async () => {
    const { t, addPack, create, page, play, reveal, status } = setup();
    // Exactly enough cards, so round 2 only works if played cards recycle.
    const gameId = await create(
      [await addPack(30, [2, 2, 2])],
      ["bob", "cat"],
      1,
    );
    await t.mutation(api.game.startGame, { gameId, token: "ann" });

    const { round } = await page("ann");
    const bobPlayed = await play("bob");
    // Seeing an answer land would tie it to the name that just got ticked.
    expect((await page("ann")).submissions).toHaveLength(0);
    expect((await page("ann")).submittedPlayerIds).toHaveLength(1);
    await expect(play("bob")).rejects.toThrow("already played");
    await expect(play("ann")).rejects.toThrow("Card Czar doesn't play");
    await expect(
      t.mutation(api.game.pickWinner, {
        roundId: round.id,
        token: "ann",
        submissionId: (await page("bob")).submissions[0].id,
      }),
    ).rejects.toThrow("isn't ready");
    await play("cat");

    // Nothing about hidden answers reaches the client.
    for (const entry of (await page("ann")).submissions) {
      expect(entry).toMatchObject({ cards: null, author: null });
    }
    await expect(
      t.mutation(api.game.revealNextSubmission, {
        roundId: round.id,
        token: "bob",
        revealed: 0,
      }),
    ).rejects.toThrow("Only the Card Czar");
    await reveal("ann");
    const revealed = (await page("ann")).submissions;
    expect(revealed.every((s) => s.cards?.length === 2)).toBe(true);
    expect(revealed.every((s) => s.author === null)).toBe(true);

    // Two-card answers keep the order the player chose.
    const bobs = (await page("bob")).submissions.find((s) => s.is_mine);
    expect(bobs?.cards?.map((c) => c.id)).toEqual(bobPlayed);

    await t.mutation(api.game.pickWinner, {
      roundId: round.id,
      token: "ann",
      submissionId: bobs?.id as Id<"submissions">,
    });
    const over = await page("cat");
    expect(over.submissions.find((s) => s.is_winner)?.author).toBe("bob");
    expect(over.players.find((p) => p.name === "bob")?.score).toBe(1);

    await expect(
      t.mutation(api.game.advanceRound, { roundId: round.id, token: "cat" }),
    ).rejects.toThrow("Only the host");
    await t.mutation(api.game.advanceRound, {
      roundId: round.id,
      token: "ann",
    });
    expect((await status())?.status).toBe("FINISHED");
    // A double click must be harmless.
    await t.mutation(api.game.advanceRound, {
      roundId: round.id,
      token: "ann",
    });
  });

  it("refills hands from a pack with no spare cards and rotates the judge", async () => {
    const { t, addPack, create, page, play, reveal } = setup();
    const gameId = await create([await addPack(30, [1, 1, 1])], ["bob", "cat"]);
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    const { round } = await page("ann");
    await play("bob");
    await play("cat");
    await reveal("ann");
    await t.mutation(api.game.pickWinner, {
      roundId: round.id,
      token: "ann",
      submissionId: (await page("ann")).submissions[0].id,
    });
    await t.mutation(api.game.advanceRound, {
      roundId: round.id,
      token: "ann",
    });

    expect((await page("bob", 2)).round.judge_name).toBe("bob");
    for (const token of ["ann", "bob", "cat"]) {
      expect((await page(token, 2)).me?.hand).toHaveLength(10);
    }
  });
});

describe("leaving and joining", () => {
  it("never strands the table when a player or the judge leaves", async () => {
    const { t, addPack, create, page, play, status } = setup();
    const gameId = await create(
      [await addPack(80, [1, 1, 1, 1])],
      ["bob", "cat", "dan"],
    );
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    await play("bob");
    await play("cat");

    const dan = (await page("dan")).me?.id as Id<"gamePlayers">;
    await expect(
      t.mutation(api.game.removePlayer, {
        gameId,
        token: "bob",
        playerId: dan,
      }),
    ).rejects.toThrow("Only the host");
    await t.mutation(api.game.removePlayer, {
      gameId,
      token: "ann",
      playerId: dan,
    });
    expect((await page("bob")).round.phase).toBe("REVEALING_SUBMISSIONS");

    // Ann is host and judge. The host role and the judging both move on.
    const ann = (await page("ann")).me?.id as Id<"gamePlayers">;
    await t.mutation(api.game.removePlayer, {
      gameId,
      token: "ann",
      playerId: ann,
    });
    const next = await page("bob", 2);
    expect(next.round.judge_name).toBe("bob");
    expect(next.game.created_by).toBe(next.me?.id);
    expect(next.me?.hand).toHaveLength(10);

    // Ann comes back to the same seat with a fresh hand.
    await t.mutation(api.game.joinGame, { gameId, name: "x", token: "ann" });
    expect((await page("ann", 2)).me).toMatchObject({ id: ann });
    expect((await page("ann", 2)).me?.hand).toHaveLength(10);
    expect((await status())?.status).toBe("IN_PROGRESS");
  });

  it("lets anyone run the table once the host goes quiet", async () => {
    const { t, addPack, create, status } = setup();
    const gameId = await create([await addPack(40, [1])], ["bob", "cat"]);
    await expect(
      t.mutation(api.game.startGame, { gameId, token: "bob" }),
    ).rejects.toThrow("Only the host");
    vi.advanceTimersByTime(60_000);
    await t.mutation(api.game.startGame, { gameId, token: "bob" });
    expect((await status())?.status).toBe("IN_PROGRESS");
  });

  it("rejects outsiders, duplicate names, and packs that are too small", async () => {
    const { t, addPack, create } = setup();
    const gameId = await create([await addPack(29, [1])], ["bob", "cat"]);
    await expect(
      t.mutation(api.game.joinGame, { gameId, name: "BOB", token: "zed" }),
    ).rejects.toThrow("already has that name");
    await expect(
      t.mutation(api.game.startGame, { gameId, token: "zed" }),
    ).rejects.toThrow("not in this game");
    await expect(
      t.mutation(api.game.startGame, { gameId, token: "ann" }),
    ).rejects.toThrow("only have 29 white cards");
  });
});

describe("bots", () => {
  it("play and judge entirely on the server", async () => {
    const { t, addPack, create, page, play, reveal, status } = setup();
    const gameId = await create(
      // The 10-pick card must be dropped: scoring it would take 10! tries.
      [await addPack(80, [1, 1, 3, 10])],
      [],
    );
    for (let i = 0; i < 2; i++) {
      await t.mutation(api.game.addBotPlayer, { gameId, token: "ann" });
    }
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    const settle = () => t.finishAllScheduledFunctions(vi.runAllTimers);

    await settle();
    const first = await page("ann");
    expect(first.round.phase).toBe("REVEALING_SUBMISSIONS");
    await reveal("ann");
    await t.mutation(api.game.pickWinner, {
      roundId: first.round.id,
      token: "ann",
      submissionId: first.submissions[0].id,
    });
    await t.mutation(api.game.advanceRound, {
      roundId: first.round.id,
      token: "ann",
    });

    for (const roundNumber of [2, 3]) {
      await play("ann", roundNumber);
      await settle();
      const { round } = await page("ann", roundNumber);
      expect(round.judge_is_bot).toBe(true);
      expect(round.phase).toBe("ROUND_COMPLETE");
      await t.mutation(api.game.advanceRound, {
        roundId: round.id,
        token: "ann",
      });
    }
    // Three playable black cards, so the fourth advance has nothing to deal.
    expect((await status())?.status).toBe("FINISHED");
  });

  it("learn from people's verdicts, never from each other's", async () => {
    const { t, addPack, create, page, play, reveal, next } = setup();
    const gameId = await create([await addPack(80, [1, 1, 1])], []);
    for (let i = 0; i < 2; i++) {
      await t.mutation(api.game.addBotPlayer, { gameId, token: "ann" });
    }
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    const settle = () => t.finishAllScheduledFunctions(vi.runAllTimers);

    // People have loved one card in the first bot's hand.
    const loved = await t.run(async (ctx) => {
      const players = await ctx.db.query("gamePlayers").collect();
      const bot = players.find((player) => player.isBot);
      const hands = await ctx.db.query("playerHands").collect();
      const card = hands.filter((row) => row.playerId === bot?._id)[7].cardId;
      await ctx.db.insert("cardStats", {
        cardId: card,
        timesPlayed: 4,
        timesWon: 4,
        taste: { plays: 4, surplus: 3 },
      });
      return card;
    });
    await settle();
    const answers = await reveal("ann");
    const answer = answers.find((entry) => entry.cards?.[0].id === loved);
    expect(answer).toBeDefined();

    await t.mutation(api.game.pickWinner, {
      roundId: (await page("ann")).round.id,
      token: "ann",
      submissionId: answer?.id as Id<"submissions">,
    });
    const tastes = () =>
      t.run(async (ctx) =>
        (await ctx.db.query("cardStats").collect()).flatMap(
          (stat) => stat.taste ?? [],
        ),
      );
    // Two answers, so a win is worth half a point over luck.
    const learned = await tastes();
    expect(learned).toEqual([
      { plays: 5, surplus: 3.5 },
      { plays: 1, surplus: -0.5 },
    ]);

    await next("ann");
    await play("ann", 2);
    await settle();
    expect((await page("ann", 2)).round.phase).toBe("ROUND_COMPLETE");
    expect(await tastes()).toEqual(learned);
  });

  it("use AI when it answers, and carry on when it doesn't", async () => {
    // The judge pauses between comments, so let the clock run by itself too.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubEnv("AI_JUDGE_ENABLED", "true");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test");
    vi.stubEnv("CLOUDFLARE_AI_TOKEN", "test");
    let isDown = false;
    const askedFor: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      if (isDown) return new Response("", { status: 500 });
      const prompt = JSON.parse(JSON.parse(init.body).messages[1].content);
      const answer = prompt.hand
        ? { cardIds: [prompt.hand[9].id] }
        : { submissionId: prompt.submissions[1].id, thoughts: ["Oh no."] };
      askedFor.push(answer.cardIds?.[0] ?? answer.submissionId);
      return Response.json({
        choices: [{ message: { content: JSON.stringify(answer) } }],
      });
    });

    const { t, addPack, create, page, play, reveal } = setup();
    const gameId = await create([await addPack(80, [1, 1, 1])], []);
    for (const name of ["Rex", "Tex"]) {
      await t.mutation(api.game.addCustomAiBot, {
        gameId,
        token: "ann",
        name,
        prompt: "Loves chaos and noise",
      });
    }
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    // Small steps: jumping ahead would fire the fallback before the AI replies.
    const settle = () =>
      t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1000));
    await settle();

    const { round } = await page("ann");
    await reveal("ann");
    const { submissions } = await page("ann");
    expect(submissions.map((s) => s.cards?.[0].id).sort()).toEqual(
      [...askedFor].sort(),
    );
    await t.mutation(api.game.pickWinner, {
      roundId: round.id,
      token: "ann",
      submissionId: submissions[0].id,
    });
    await t.mutation(api.game.advanceRound, {
      roundId: round.id,
      token: "ann",
    });

    await play("ann", 2);
    await settle();
    const judged = await page("ann", 2);
    expect(judged.thoughts.map((thought) => thought.text)).toEqual(["Oh no."]);
    expect(judged.submissions.find((s) => s.is_winner)?.id).toBe(
      askedFor.at(-1),
    );

    isDown = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    await t.mutation(api.game.advanceRound, {
      roundId: judged.round.id,
      token: "ann",
    });
    await play("ann", 3);
    await settle();
    expect((await page("ann", 3)).round.phase).toBe("ROUND_COMPLETE");
  });
});

describe("the real rules", () => {
  async function start(rules: HouseRule[], picks = [1, 1, 1], target = 0) {
    const game = setup();
    const gameId = await game.create(
      [await game.addPack(60, picks)],
      ["bob", "cat"],
      target || null,
      rules,
    );
    const go = () =>
      game.t.mutation(api.game.startGame, { gameId, token: "ann" });
    return { ...game, gameId, go };
  }

  it("lets whoever pooped last be the first Card Czar", async () => {
    const { t, gameId, go, page } = await start([]);
    await t.mutation(api.game.claimFirstCzar, { gameId, token: "cat" });
    await go();
    expect((await page("ann")).round.judge_name).toBe("cat");

    // The official rules make one exception.
    const film = await start([]);
    await film.t.mutation(api.game.joinGame, {
      gameId: film.gameId,
      name: "Hugh Jackman",
      token: "hugh",
    });
    await film.go();
    expect((await film.page("ann")).round.judge_name).toBe("Hugh Jackman");
  });

  it("pays gambled points to the winner, or back if the round is void", async () => {
    const { go, page, play, crown, next, scores } = await start([]);
    await go();
    await expect(play("bob", 1, true)).rejects.toThrow("need a point");
    await play("bob");
    await play("cat");
    await crown("ann", "bob");
    await next("ann");

    // Bob is Czar in round 2, so he gambles in round 3.
    await play("ann", 2);
    await play("cat", 2);
    await crown("bob", "ann", 2);
    await next("ann", 2);

    await play("bob", 3, true);
    expect(await scores(3)).toEqual({ ann: 1, bob: 0, cat: 0 });
    await play("ann", 3, true);
    expect((await page("cat", 3)).submissions).toHaveLength(4);
    await crown("cat", "bob", 3);
    // Bob keeps his point, takes Ann's, and scores one for the round.
    expect(await scores(3)).toEqual({ ann: 0, bob: 3, cat: 0 });
    expect(
      (await page("cat", 3)).submissions.filter((s) => s.is_winner),
    ).toHaveLength(1);

    const voided = await start([]);
    await voided.t.run(async (ctx) => {
      for (const p of await ctx.db.query("gamePlayers").collect())
        await ctx.db.patch(p._id, { score: 2 });
    });
    await voided.t.mutation(api.game.joinGame, {
      gameId: voided.gameId,
      name: "dan",
      token: "dan",
    });
    await voided.go();
    await voided.play("bob", 1, true);
    await voided.t.mutation(api.game.removePlayer, {
      gameId: voided.gameId,
      token: "ann",
      playerId: (await voided.page("ann")).me?.id as Id<"gamePlayers">,
    });
    expect(await voided.scores(2)).toEqual({ bob: 2, cat: 2, dan: 0 });
  });

  it("ends on the haiku", async () => {
    const game = setup();
    const packId = await game.addPack(60, [1, 1]);
    await game.t.run(async (ctx) => {
      await ctx.db.insert("cards", {
        packId,
        text: "Make a haiku.",
        type: "BLACK",
        pick: 3,
      });
    });
    const gameId = await game.create([packId], ["bob", "cat"], 1, [
      "happyEnding",
    ]);
    await game.t.mutation(api.game.startGame, { gameId, token: "ann" });
    await game.play("bob");
    await game.play("cat");
    await game.crown("ann", "bob");
    await game.next("ann");
    expect((await game.page("ann", 2)).blackCard.text).toBe("Make a haiku.");

    // Its Czar walks out. The haiku is played again with the next one.
    await game.t.mutation(api.game.joinGame, {
      gameId,
      name: "dan",
      token: "dan",
    });
    await game.t.mutation(api.game.removePlayer, {
      gameId,
      token: "bob",
      playerId: (await game.page("bob", 2)).me?.id as Id<"gamePlayers">,
    });
    expect((await game.page("ann", 3)).blackCard.text).toBe("Make a haiku.");
    expect((await game.page("ann", 3)).round.judge_name).toBe("cat");
    await game.play("ann", 3);
    await game.play("dan", 3);
    await game.crown("cat", "dan", 3);
    await game.next("ann", 3);
    expect((await game.status())?.status).toBe("FINISHED");
  });

  it("swaps cards for a confession or a point", async () => {
    const { t, gameId, go, page, play, scores } = await start([
      "neverHaveIEver",
      "rebooting",
    ]);
    await go();
    const hand = (await page("bob")).me?.hand ?? [];
    const swap = (rule: "neverHaveIEver" | "rebooting", count: number) =>
      t.mutation(api.game.swapCards, {
        gameId,
        token: "bob",
        rule,
        cardIds: hand.slice(0, count).map((card) => card.id),
      });

    await expect(swap("neverHaveIEver", 2)).rejects.toThrow("one card");
    await swap("neverHaveIEver", 1);
    const after = await page("cat");
    expect(after.announcement?.text).toContain(hand[0].text);
    expect((await page("bob")).me?.hand).toHaveLength(10);
    expect((await page("bob")).me?.hand.map((c) => c.id)).not.toContain(
      hand[0].id,
    );
    await expect(swap("neverHaveIEver", 1)).rejects.toThrow("your hand");

    await expect(swap("rebooting", 1)).rejects.toThrow("need a point");
    const bob = (await page("bob")).me?.id as Id<"gamePlayers">;
    await t.run((ctx) => ctx.db.patch(bob, { score: 1 }));
    const cardIds = ((await page("bob")).me?.hand ?? []).map((c) => c.id);
    await play("bob");
    const reboot = (ids: Id<"cards">[]) =>
      t.mutation(api.game.swapCards, {
        gameId,
        token: "bob",
        rule: "rebooting",
        cardIds: ids,
      });
    // The card on the table isn't theirs to trade any more.
    await expect(reboot(cardIds)).rejects.toThrow("your hand");
    await reboot(cardIds.slice(1));
    const fresh = ((await page("bob")).me?.hand ?? []).map((c) => c.id);
    expect(fresh).toHaveLength(9);
    expect(fresh.some((id) => cardIds.includes(id))).toBe(false);
    expect((await scores()).bob).toBe(0);
  });

  it("drops repeats between packs, in any alphabet", async () => {
    const { t, addPack, create, page } = setup();
    const packs = [await addPack(40, [1]), await addPack(40, [1])];
    await t.run(async (ctx) => {
      for (const text of ["Борщ", "Водка", "водка!"])
        await ctx.db.insert("cards", {
          packId: packs[0],
          text,
          type: "WHITE",
          pick: 1,
        });
    });
    const gameId = await create(packs, ["bob", "cat"]);
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    expect((await page("bob")).me?.hand).toHaveLength(10);
    const deck = await t.run((ctx) => ctx.db.query("decks").first());
    expect(deck?.white).toHaveLength(42 - 30);
  });

  it("deals an extra card before a Pick 2", async () => {
    const { go, page } = await start(["packingHeat"], [2]);
    await go();
    expect((await page("bob")).me?.hand).toHaveLength(11);
    expect((await page("ann")).me?.hand).toHaveLength(10);
  });

  it("gives Rando a random card every round and never waits for him", async () => {
    const { t, gameId, go, page, play, reveal, next, status } = await start(
      ["rando"],
      [1, 1, 1],
      1,
    );
    await go();
    await play("bob");
    await play("cat");
    const answers = await reveal("ann");
    expect(answers).toHaveLength(3);
    const people = (
      await Promise.all(["bob", "cat"].map((name) => page(name)))
    ).map((p) => p.submissions.find((s) => s.is_mine)?.id);
    const randos = answers.find((s) => !people.includes(s.id));
    await t.mutation(api.game.pickWinner, {
      roundId: (await page("ann")).round.id,
      token: "ann",
      submissionId: randos?.id as Id<"submissions">,
    });
    await next("ann");
    expect((await status())?.status).toBe("FINISHED");
    const results = await t.query(api.game.getFinalResults, {
      slug: "test",
      token: "ann",
    });
    expect(results?.players[0]).toMatchObject({ is_rando: true, score: 1 });

    // The rematch keeps the people and leaves Rando to deal himself in.
    const again = (token: string, slug: string) =>
      t.mutation(api.game.playAgain, { gameId, token, slug });
    await expect(again("zed", "nope")).rejects.toThrow("not in this game");
    expect(await again("cat", "rematch")).toBe("rematch");
    expect(await again("bob", "other")).toBe("rematch");
    const lobby = await t.query(api.game.getLobby, {
      slug: "rematch",
      token: "cat",
    });
    expect(lobby?.players.map((p) => [p.name, p.score])).toEqual([
      ["ann", 0],
      ["bob", 0],
      ["cat", 0],
    ]);
    expect(lobby?.game.created_by).toBe(lobby?.me_id);
    expect(lobby?.game.house_rules).toEqual(["rando"]);
  });

  it("keeps every card in the game when rounds are voided", async () => {
    const { t, gameId, go, page, play } = await start(["rando"]);
    await t.mutation(api.game.joinGame, { gameId, name: "dan", token: "dan" });
    await go();
    await play("bob");
    await t.mutation(api.game.removePlayer, {
      gameId,
      token: "ann",
      playerId: (await page("ann")).me?.id as Id<"gamePlayers">,
    });
    const { round } = await page("bob", 2);
    const cards = await t.run(async (ctx) => {
      const deck = await ctx.db.query("decks").first();
      const hands = await ctx.db.query("playerHands").collect();
      const rows = await ctx.db.query("submissions").collect();
      return [
        ...(deck?.white ?? []),
        ...hands.map((row) => row.cardId),
        ...rows.filter((r) => r.roundId === round.id).map((r) => r.cardId),
      ];
    });
    expect(cards).toHaveLength(60);
    expect(new Set(cards).size).toBe(60);
  });

  it("puts it to a vote when God Is Dead", async () => {
    const { t, gameId, go, page, play, reveal, next, scores } = await start([
      "godIsDead",
    ]);
    await t.mutation(api.game.addBotPlayer, { gameId, token: "ann" });
    await go();
    const { round } = await page("ann");
    expect(round.judge_id).toBeNull();
    for (const name of ["ann", "bob", "cat"]) await play(name);
    const settle = () => t.finishAllScheduledFunctions(vi.runAllTimers);
    await settle();
    expect(await reveal("cat")).toHaveLength(4);

    // Joining now gets you a hand, not a vote, and nobody waits for you.
    await t.mutation(api.game.joinGame, { gameId, name: "eve", token: "eve" });

    const anns = (await page("ann")).submissions.find((s) => s.is_mine)?.id;
    const vote = (token: string) =>
      t.mutation(api.game.voteForAnswer, {
        roundId: round.id,
        token,
        submissionId: anns as Id<"submissions">,
      });
    await expect(vote("ann")).rejects.toThrow("vote for yourself");
    await expect(vote("eve")).rejects.toThrow("once you've played");
    await vote("bob");
    await expect(vote("bob")).rejects.toThrow("already voted");
    await vote("cat");
    await settle();
    expect((await page("ann")).round.phase).toBe("PICKING_WINNER");

    // Ann never votes, but her leaving can't hold the others up.
    await t.mutation(api.game.removePlayer, {
      gameId,
      token: "ann",
      playerId: (await page("ann")).me?.id as Id<"gamePlayers">,
    });
    const over = await page("bob");
    expect(over.round.phase).toBe("ROUND_COMPLETE");
    expect(over.submissions.find((s) => s.is_winner)).toMatchObject({
      id: anns,
      author: "ann",
    });
    expect(over.submissions.reduce((sum, s) => sum + s.votes, 0)).toBe(3);
    await next("bob");
    expect((await scores(2)).bob).toBe(0);
  });

  it("stops paying for AI once the day's budget is gone", async () => {
    vi.stubEnv("AI_JUDGE_ENABLED", "true");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test");
    vi.stubEnv("CLOUDFLARE_AI_TOKEN", "test");
    vi.stubEnv("AI_DAILY_LIMIT", "1");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ask = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", ask);
    const { t, gameId, go, page } = await start([]);
    for (const name of ["Rex", "Tex"]) {
      await t.mutation(api.game.addCustomAiBot, {
        gameId,
        token: "ann",
        name,
        prompt: "Loves chaos and noise",
      });
    }
    await go();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(ask).toHaveBeenCalledTimes(1);
    expect((await page("ann")).submittedPlayerIds).toHaveLength(2);
  });
});
