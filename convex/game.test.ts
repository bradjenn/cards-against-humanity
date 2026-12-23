/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
      for (const pick of blackPicks) {
        await ctx.db.insert("cards", {
          packId,
          text: "Black _",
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
  ) => {
    await t.mutation(api.game.createGame, {
      slug: "test",
      packs,
      hostName: "ann",
      token: "ann",
      targetScore,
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

  const play = async (token: string, roundNumber = 1) => {
    const { me, round, blackCard } = await page(token, roundNumber);
    await t.mutation(api.game.submitCards, {
      roundId: round.id,
      token,
      cardIds: (me?.hand ?? []).slice(0, blackCard.pick).map((c) => c.id),
    });
  };

  const status = async () =>
    (await t.query(api.game.getLobby, { slug: "test", token: null }))?.game;

  return { t, addPack, create, page, play, status };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a round between people", () => {
  it("keeps answers anonymous, enforces roles, and ends at the target", async () => {
    const { t, addPack, create, page, play, status } = setup();
    // Exactly enough cards, so round 2 only works if played cards recycle.
    const gameId = await create(
      [await addPack(30, [2, 2, 2])],
      ["bob", "cat"],
      1,
    );
    await t.mutation(api.game.startGame, { gameId, token: "ann" });

    const { round } = await page("ann");
    await play("bob");
    await expect(play("bob")).rejects.toThrow("already played");
    await expect(play("ann")).rejects.toThrow("judge doesn't play");
    await expect(
      t.mutation(api.game.pickWinner, {
        roundId: round.id,
        token: "ann",
        submissionId: (await page("ann")).submissions[0].id,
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
      }),
    ).rejects.toThrow("Only the judge");
    for (let i = 0; i < 2; i++) {
      await t.mutation(api.game.revealNextSubmission, {
        roundId: round.id,
        token: "ann",
      });
    }
    const revealed = (await page("ann")).submissions;
    expect(revealed.every((s) => s.cards?.length === 2)).toBe(true);
    expect(revealed.every((s) => s.author === null)).toBe(true);

    // Two-card answers keep the order the player chose.
    const bobs = (await page("bob")).submissions.find((s) => s.is_mine);
    expect(bobs?.cards?.map((c) => c.id)).toEqual(
      (await page("bob")).me?.submittedCardIds,
    );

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
    const { t, addPack, create, page, play } = setup();
    const gameId = await create([await addPack(30, [1, 1, 1])], ["bob", "cat"]);
    await t.mutation(api.game.startGame, { gameId, token: "ann" });
    const { round } = await page("ann");
    await play("bob");
    await play("cat");
    for (let i = 0; i < 2; i++) {
      await t.mutation(api.game.revealNextSubmission, {
        roundId: round.id,
        token: "ann",
      });
    }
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
    const { t, addPack, create, page, play, status } = setup();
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
    for (let i = 0; i < 2; i++) {
      await t.mutation(api.game.revealNextSubmission, {
        roundId: first.round.id,
        token: "ann",
      });
    }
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

  it("use AI when it answers, and carry on when it doesn't", async () => {
    // The judge pauses between comments, so let the clock run by itself too.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubEnv("AI_JUDGE_ENABLED", "true");
    vi.stubEnv("OPENAI_API_KEY", "test");
    let isDown = false;
    const askedFor: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      if (isDown) return new Response("", { status: 500 });
      const prompt = JSON.parse(JSON.parse(init.body).input[1].content);
      const answer = prompt.hand
        ? { cardIds: [prompt.hand[9].id] }
        : { submissionId: prompt.submissions[1].id, thoughts: ["Oh no."] };
      askedFor.push(answer.cardIds?.[0] ?? answer.submissionId);
      return Response.json({ output_text: JSON.stringify(answer) });
    });

    const { t, addPack, create, page, play } = setup();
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
    for (let i = 0; i < 2; i++) {
      await t.mutation(api.game.revealNextSubmission, {
        roundId: round.id,
        token: "ann",
      });
    }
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
