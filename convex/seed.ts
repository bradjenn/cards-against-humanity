import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

const cardType = v.union(v.literal("WHITE"), v.literal("BLACK"));

const importCardValidator = v.object({
  text: v.string(),
  type: cardType,
  pick: v.optional(v.number()),
});

const sampleWhiteCards = [
  "A suspiciously specific spreadsheet.",
  "Explaining the joke until everyone leaves.",
  "A group chat named after a disaster.",
  "Three consultants in a productivity trench coat.",
  "A deeply cursed PowerPoint transition.",
  "Pretending this was always the plan.",
  "A surprisingly confident intern.",
  "The tiny violin of enterprise software.",
  "A calendar invite with no agenda.",
  "An app that works only on the founder's laptop.",
  "The emotional support branch named final-final-v2.",
  "Saying 'quick sync' and meaning forty minutes.",
  "A bug report written like a ransom note.",
  "Accidentally becoming the process.",
  "A whiteboard diagram nobody can erase.",
  "The production database, somehow.",
  "One weird trick the linter hates.",
  "A launch party held in a spreadsheet.",
  "The forbidden checkbox.",
  "An AI judge with impeccable bad taste.",
  "A CSS class called please-work.",
  "The phrase 'temporary workaround'.",
  "An onboarding doc from 2019.",
  "The last slice of office pizza.",
  "A keyboard shortcut no one remembers.",
  "Legal's gentle but devastating feedback.",
  "The meeting after the meeting.",
  "A deploy button with trust issues.",
  "The vibes-based roadmap.",
  "A heroic amount of caffeine.",
];

const sampleBlackCards = [
  { text: "I knew the party had gone wrong when ____ arrived.", pick: 1 },
  { text: "The real reason we missed the deadline was ____.", pick: 1 },
  { text: "Tonight's team-building exercise: ____.", pick: 1 },
  { text: "My villain origin story began with ____.", pick: 1 },
  { text: "Nothing says romance like ____.", pick: 1 },
  { text: "The board rejected our plan after seeing ____.", pick: 1 },
  { text: "For my next trick, I will turn ____ into ____.", pick: 2 },
  { text: "Our product strategy is simple: ____ plus ____.", pick: 2 },
  { text: "The judge could not stop laughing at ____.", pick: 1 },
  { text: "In hindsight, ____ was not a personality.", pick: 1 },
];

const botNames = [
  "Hugh Mungus",
  "Anita Bath",
  "Barry McCockiner",
  "Ben Dover",
  "Eileen Dover",
  "Mike Rotch",
  "Dixie Normus",
  "Seymour Butts",
  "Amanda Huggenkiss",
  "Phil McCracken",
  "Al Beback",
  "Justin Case",
  "Paige Turner",
  "Stan Still",
  "Terry Bull",
  "Sue Flay",
  "Art Vandelay",
  "Pat Myback",
  "Warren Peace",
  "Chris P. Bacon",
  "Barb Dwyer",
  "Neil Down",
  "Minnie Van Driver",
  "Russell Sprout",
];

export const seedSamplePack = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("packs")
      .withIndex("by_name", (q) => q.eq("name", "Starter Pack"))
      .unique();

    if (existing) {
      const cards = await ctx.db
        .query("cards")
        .withIndex("by_pack", (q) => q.eq("packId", existing._id))
        .collect();
      await ctx.db.patch(existing._id, {
        whiteCardCount: cards.filter((card) => card.type === "WHITE").length,
        blackCardCount: cards.filter((card) => card.type === "BLACK").length,
      });
      return existing._id;
    }

    const packId = await ctx.db.insert("packs", {
      name: "Starter Pack",
      whiteCardCount: sampleWhiteCards.length,
      blackCardCount: sampleBlackCards.length,
    });

    for (const text of sampleWhiteCards) {
      await ctx.db.insert("cards", {
        packId,
        text,
        type: "WHITE",
        pick: 1,
      });
    }

    for (const card of sampleBlackCards) {
      await ctx.db.insert("cards", {
        packId,
        text: card.text,
        type: "BLACK",
        pick: card.pick,
      });
    }

    return packId;
  },
});

export const renameExistingBots = internalMutation({
  args: {},
  handler: async (ctx) => {
    const players = await ctx.db.query("gamePlayers").collect();
    const bots = players.filter((player) => player.isBot === true);
    const botsByGame = new Map<string, typeof bots>();

    for (const bot of bots) {
      const existing = botsByGame.get(bot.gameId) ?? [];
      existing.push(bot);
      botsByGame.set(bot.gameId, existing);
    }

    let renamed = 0;
    for (const gameBots of botsByGame.values()) {
      const sorted = [...gameBots].sort((a, b) =>
        a.joinedAt.localeCompare(b.joinedAt),
      );

      for (let index = 0; index < sorted.length; index += 1) {
        const bot = sorted[index];
        const baseName = botNames[index % botNames.length] ?? "Bot";
        const name = `${baseName} (${bot.botPersonality ?? "chaotic"})`;

        if (bot.name !== name) {
          await ctx.db.patch(bot._id, { name });
          renamed += 1;
        }
      }
    }

    return { scanned: bots.length, renamed };
  },
});

export const importCardBatch = internalMutation({
  args: {
    packName: v.string(),
    cards: v.array(importCardValidator),
  },
  handler: async (ctx, { packName, cards }) => {
    const trimmedPackName = packName.trim();
    if (!trimmedPackName) throw new Error("Pack name is required");

    const existingPack = await ctx.db
      .query("packs")
      .withIndex("by_name", (q) => q.eq("name", trimmedPackName))
      .unique();
    const packId =
      existingPack?._id ??
      (await ctx.db.insert("packs", { name: trimmedPackName }));

    const existingCards = await ctx.db
      .query("cards")
      .withIndex("by_pack", (q) => q.eq("packId", packId))
      .collect();
    const seen = new Set(
      existingCards.map((card) => `${card.type}:${card.pick}:${card.text}`),
    );

    let inserted = 0;
    let skipped = 0;
    let insertedWhite = 0;
    let insertedBlack = 0;

    for (const card of cards) {
      const text = card.text.trim();
      const pick = card.type === "WHITE" ? 1 : Math.max(card.pick ?? 1, 1);
      const key = `${card.type}:${pick}:${text}`;

      if (!text || seen.has(key)) {
        skipped += 1;
        continue;
      }

      await ctx.db.insert("cards", {
        packId,
        text,
        type: card.type,
        pick,
      });
      seen.add(key);
      inserted += 1;
      if (card.type === "WHITE") {
        insertedWhite += 1;
      } else {
        insertedBlack += 1;
      }
    }

    if (insertedWhite > 0 || insertedBlack > 0) {
      const latestPack = await ctx.db.get(packId);
      await ctx.db.patch(packId, {
        whiteCardCount: (latestPack?.whiteCardCount ?? 0) + insertedWhite,
        blackCardCount: (latestPack?.blackCardCount ?? 0) + insertedBlack,
      });
    }

    return {
      packId,
      packName: trimmedPackName,
      inserted,
      skipped,
      total: cards.length,
    };
  },
});

export const refreshPackCardCounts = internalMutation({
  args: { packName: v.string() },
  handler: async (ctx, { packName }) => {
    const trimmedPackName = packName.trim();
    if (!trimmedPackName) throw new Error("Pack name is required");

    const pack = await ctx.db
      .query("packs")
      .withIndex("by_name", (q) => q.eq("name", trimmedPackName))
      .unique();
    if (!pack) throw new Error(`Pack not found: ${trimmedPackName}`);

    const cards = await ctx.db
      .query("cards")
      .withIndex("by_pack", (q) => q.eq("packId", pack._id))
      .collect();
    const whiteCardCount = cards.filter((card) => card.type === "WHITE").length;
    const blackCardCount = cards.filter((card) => card.type === "BLACK").length;

    await ctx.db.patch(pack._id, { whiteCardCount, blackCardCount });

    return {
      packId: pack._id,
      packName: trimmedPackName,
      whiteCardCount,
      blackCardCount,
    };
  },
});

/** Marks which packs Cards Against Humanity printed. Fan packs are the rest. */
export const setOfficialPacks = internalMutation({
  args: { names: v.array(v.string()) },
  handler: async (ctx, { names }) => {
    const official = new Set(names.map((name) => name.trim()));
    for (const pack of await ctx.db.query("packs").collect()) {
      await ctx.db.patch(pack._id, { official: official.has(pack.name) });
    }
  },
});
