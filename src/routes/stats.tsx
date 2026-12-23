import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { BackLink } from "@/components/BackLink";
import { Fan } from "@/components/Fan";
import { Loading } from "@/components/Notice";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";

export const Route = createFileRoute("/stats")({
  component: StatsPage,
});

function StatsPage() {
  const { name } = useSession();
  const stats = useQuery(api.stats.getHomeStats, { playerName: name || null });

  if (!stats) return <Loading>Counting points…</Loading>;

  return (
    <div className="mx-auto max-w-lg space-y-12 pt-3 pb-12 lg:max-w-7xl lg:px-8 lg:pt-6">
      <div className="px-5">
        <BackLink />
        <h1 className="mt-1 text-4xl font-bold lg:text-6xl">Stats</h1>
        {stats.topPlayers.length + stats.topBots.length === 0 && (
          <p className="mt-4 text-lg text-muted">
            Nobody has won a round yet. Go and be horrible.
          </p>
        )}
      </div>

      {stats.me && (
        <p className="px-5 text-2xl leading-snug font-bold">
          {stats.me.name}, you've won {stats.me.totalScore}{" "}
          {stats.me.totalScore === 1 ? "point" : "points"} in{" "}
          {stats.me.gamesPlayed} {stats.me.gamesPlayed === 1 ? "game" : "games"}
          . That makes you number {stats.me.rank}.
        </p>
      )}

      {stats.topCards.length > 0 && (
        <section className="space-y-4 overflow-hidden">
          <h2 className="px-5 text-2xl font-bold">Cards that keep winning</h2>
          <Fan
            label="Cards that keep winning"
            cards={stats.topCards.map((card) => ({
              key: card.id,
              texts: [card.text],
              label: card.text,
              badge: `${card.timesWon} ${card.timesWon === 1 ? "win" : "wins"}`,
            }))}
          />
        </section>
      )}

      <div className="space-y-12 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:space-y-0">
        {stats.topPlayers.length > 0 && (
          <Ranking
            title="Funniest people"
            rows={stats.topPlayers.map((player) => ({
              id: player.name,
              name: player.name,
              detail: `${player.gamesPlayed} ${player.gamesPlayed === 1 ? "game" : "games"}`,
              score: player.totalScore,
            }))}
          />
        )}
        {stats.topBots.length > 0 && (
          <Ranking
            title="Funniest bots"
            rows={stats.topBots.map((bot) => ({
              id: bot.id,
              name: bot.name,
              detail: `${bot.personality}, wins ${Math.round((bot.wins / bot.submissions) * 100)}%`,
              score: bot.wins,
            }))}
          />
        )}
      </div>
    </div>
  );
}

function Ranking({
  title,
  rows,
}: {
  title: string;
  rows: { id: string; name: string; detail: string; score: number }[];
}) {
  return (
    <section className="space-y-3 px-5">
      <h2 className="text-2xl font-bold">{title}</h2>
      <ol className="divide-y divide-white/15 rounded-2xl bg-surface">
        {rows.map((row) => (
          <li key={row.id} className="flex items-baseline gap-3 px-4 py-3">
            <span className="w-9 text-xl font-bold tabular-nums">
              {row.score}
            </span>
            <span className="flex-1 font-bold">{row.name}</span>
            <span className="text-sm text-muted">{row.detail}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
