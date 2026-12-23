import { describe, expect, it } from "vitest";
import {
  chooseBotSubmission,
  chooseBotWinner,
  getBotPersonality,
  scoreCard,
} from "@/domain/botStrategy";

describe("botStrategy", () => {
  it("chooses the same card for the same round state", () => {
    const hand = [
      { id: "a", text: "A responsible spreadsheet." },
      { id: "b", text: "A mysterious villain origin story." },
      { id: "c", text: "A tiny sandwich." },
    ];

    const first = chooseBotSubmission({
      botId: "bot-1",
      blackCardText: "My villain origin story began with ____.",
      hand,
      pick: 1,
      personality: "edgy",
      roundId: "round-1",
    });
    const second = chooseBotSubmission({
      botId: "bot-1",
      blackCardText: "My villain origin story began with ____.",
      hand,
      pick: 1,
      personality: "edgy",
      roundId: "round-1",
    });

    expect(first).toEqual(second);
    expect(first).toEqual(["b"]);
  });

  it("weights cards by personality", () => {
    const edgyScore = scoreCard({
      cardText: "A forbidden villain curse.",
      blackCardText: "The judge laughed at ____.",
      personality: "edgy",
      seed: "same",
    });
    const wholesomeScore = scoreCard({
      cardText: "A forbidden villain curse.",
      blackCardText: "The judge laughed at ____.",
      personality: "wholesome",
      seed: "same",
    });

    expect(edgyScore).toBeGreaterThan(wholesomeScore);
  });

  it("avoids determiner collisions when filling prompts", () => {
    const selected = chooseBotSubmission({
      botId: "bot-1",
      blackCardText: "My ____ ruined game night.",
      hand: [
        { id: "article", text: "A suspiciously specific spreadsheet." },
        { id: "plain", text: "suspiciously specific spreadsheet." },
      ],
      pick: 1,
      personality: "deadpan",
      roundId: "round-2",
    });

    expect(selected).toEqual(["plain"]);
  });

  it("scores pick-two answers as an ordered filled prompt", () => {
    const selected = chooseBotSubmission({
      botId: "bot-1",
      blackCardText: "My ____ became ____.",
      hand: [
        { id: "bad-first", text: "A suspicious spreadsheet." },
        { id: "first", text: "suspicious spreadsheet" },
        { id: "second", text: "a surprisingly confident intern" },
      ],
      pick: 2,
      personality: "literal",
      roundId: "round-3",
    });

    expect(selected).toEqual(["first", "second"]);
  });

  it("recognizes single underscore blanks and avoids full-sentence cards after modal verbs", () => {
    const selected = chooseBotSubmission({
      botId: "bot-1",
      blackCardText: "If I saw Justin Beiber in the streets I would _.",
      hand: [
        { id: "sentence", text: "I'm not racist. My girlfriend is black." },
        { id: "verb", text: "start a deeply uncomfortable singalong" },
      ],
      pick: 1,
      personality: "chaotic",
      roundId: "round-4",
    });

    expect(selected).toEqual(["verb"]);
  });

  it("chooses a winning candidate deterministically", () => {
    const winner = chooseBotWinner({
      blackCardText: "My villain origin story began with ____.",
      candidates: [
        { id: "player-a", cards: [{ id: "a", text: "A cozy hug." }] },
        {
          id: "player-b",
          cards: [{ id: "b", text: "A forbidden villain curse." }],
        },
      ],
      judgeId: "judge",
      personality: "edgy",
      roundId: "round-1",
    });

    expect(winner).toBe("player-b");
  });

  it("prefers cards people have crowned, but not over grammar", () => {
    const taste = { plays: 4, surplus: 3 };
    const choose = (blackCardText: string, crowned: string, other: string) =>
      chooseBotSubmission({
        botId: "bot-1",
        blackCardText,
        hand: [
          { id: "crowned", text: crowned, taste },
          { id: "other", text: other },
          { id: "flop", text: other, taste: { plays: 4, surplus: -1 } },
        ],
        pick: 1,
        personality: "deadpan",
        roundId: "round-5",
      });

    expect(choose("I love ____.", "Tiny hats.", "Tiny cats.")).toEqual([
      "crowned",
    ]);
    expect(choose("My ____ broke.", "A tiny hat.", "tiny cat")).toEqual([
      "other",
    ]);
  });

  it("assigns seeded personalities", () => {
    expect(getBotPersonality("bot-1")).toBe(getBotPersonality("bot-1"));
  });
});
