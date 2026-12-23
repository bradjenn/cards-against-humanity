import { v } from "convex/values";
import { query } from "./_generated/server";

export const getHomeStats = query({
  args: { playerName: v.union(v.string(), v.null()) },
  handler: async (ctx, { playerName }) => {
    // shortcut: reads whole tables on every visit to the stats page. Fine for hundreds of
    // games; move to running totals before it's thousands.
    const [games, players, cardStats, botProfiles, botProfileStats] =
      await Promise.all([
        ctx.db.query("games").collect(),
        ctx.db.query("gamePlayers").collect(),
        ctx.db.query("cardStats").collect(),
        ctx.db.query("botProfiles").collect(),
        ctx.db.query("botProfileStats").collect(),
      ]);

    const playedGames = games.filter((game) => game.status !== "LOBBY");
    const playedGameIds = new Set(playedGames.map((game) => game._id));

    // Names are the only identity across games, so stats group by name.
    const byName = new Map<
      string,
      { name: string; totalScore: number; gamesPlayed: number }
    >();
    for (const player of players) {
      if (player.isBot || !playedGameIds.has(player.gameId)) continue;
      const key = player.name.toLowerCase();
      const entry = byName.get(key) ?? {
        name: player.name,
        totalScore: 0,
        gamesPlayed: 0,
      };
      entry.totalScore += player.score;
      entry.gamesPlayed += 1;
      byName.set(key, entry);
    }
    const ranking = [...byName.values()].sort(
      (a, b) => b.totalScore - a.totalScore,
    );
    const myRank = ranking.findIndex(
      (entry) => entry.name.toLowerCase() === playerName?.trim().toLowerCase(),
    );

    const topCardStats = cardStats
      .filter((stat) => stat.timesWon > 0)
      .sort((a, b) => b.timesWon - a.timesWon)
      .slice(0, 6);
    const topCards = await Promise.all(
      topCardStats.map(async (stat) => ({
        id: stat.cardId,
        text: (await ctx.db.get(stat.cardId))?.text ?? "A card since removed",
        timesWon: stat.timesWon,
        timesPlayed: stat.timesPlayed,
      })),
    );

    const profiles = new Map(botProfiles.map((p) => [p._id, p]));
    const topBots = botProfileStats
      .flatMap((stat) => {
        const profile = profiles.get(stat.botProfileId);
        if (profile?.isReusable !== true || stat.wins === 0) return [];
        return {
          id: stat.botProfileId,
          name: profile.name,
          personality: profile.personality,
          submissions: stat.submissions,
          wins: stat.wins,
        };
      })
      .sort(
        (a, b) =>
          b.wins - a.wins || b.wins / b.submissions - a.wins / a.submissions,
      )
      .slice(0, 5);

    return {
      totalGames: playedGames.length,
      totalRounds: playedGames.reduce((sum, game) => sum + game.roundNumber, 0),
      topPlayers: ranking.filter((p) => p.totalScore > 0).slice(0, 5),
      topBots,
      topCards,
      me: myRank < 0 ? null : { ...ranking[myRank], rank: myRank + 1 },
    };
  },
});
