import { createFileRoute, Link } from "@tanstack/react-router";
import { useConvex, useQuery } from "convex/react";
import { useState } from "react";
import { Fan } from "@/components/Fan";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const { name } = useSession();
  const stats = useQuery(api.stats.getHomeStats, { playerName: name || null });

  return (
    <div className="mx-auto max-w-lg space-y-12 pb-safe lg:max-w-7xl lg:px-8">
      <main className="flex min-h-[calc(100dvh-env(safe-area-inset-top))] flex-col gap-6 px-5 pt-10 pb-8 lg:grid lg:min-h-[88dvh] lg:grid-cols-[1fr_24rem] lg:content-center lg:gap-x-12">
        <h1 className="text-[min(18vw,5.5rem)] leading-[0.92] font-bold lg:row-span-2 lg:text-[min(11.5vw,24dvh,11rem)]">
          Cards
          <br />
          Against
          <br />
          Humanity
        </h1>
        <p className="text-lg text-muted lg:self-end lg:text-xl">
          A party game for horrible people. Everyone gets in a room, and your
          phone is your hand of cards.
        </p>
        <div className="mt-auto space-y-3 lg:mt-0">
          <Link to="/new-game" className="btn btn-primary btn-lg btn-block">
            Start a new game
          </Link>
          <JoinByCode />
        </div>
      </main>

      {stats?.me && (
        <p className="px-5 text-2xl leading-snug font-bold">
          {stats.me.name}, you've won {stats.me.totalScore}{" "}
          {stats.me.totalScore === 1 ? "point" : "points"} in{" "}
          {stats.me.gamesPlayed} {stats.me.gamesPlayed === 1 ? "game" : "games"}
          . That makes you number {stats.me.rank}.
        </p>
      )}

      {stats && stats.topCards.length > 0 && (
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
        {stats && stats.topPlayers.length > 0 && (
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
        {stats && stats.topBots.length > 0 && (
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
      <p className="px-5 text-sm text-muted">
        Card text by Cards Against Humanity, used under{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
        >
          CC BY-NC-SA 4.0
        </a>
        . An unofficial fan project, not made or endorsed by them.
      </p>
    </div>
  );
}

function JoinByCode() {
  const convex = useConvex();
  const navigate = Route.useNavigate();
  const [code, setCode] = useState("");
  const [notFound, setNotFound] = useState(false);
  const { run, pending, error } = useRun();

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const slug = await convex.query(api.game.findGameByCode, { code });
          setNotFound(!slug);
          if (slug) navigate({ to: "/game/$slug", params: { slug } });
        });
      }}
    >
      <div className="flex gap-2">
        <input
          className="input min-w-0 flex-1 uppercase placeholder:normal-case"
          aria-label="Game code"
          placeholder="Game code"
          value={code}
          maxLength={6}
          required
          autoComplete="off"
          autoCapitalize="characters"
          onChange={(event) => setCode(event.target.value)}
        />
        <button
          type="submit"
          className="btn btn-secondary btn-lg"
          disabled={pending}
        >
          Join
        </button>
      </div>
      <ErrorNote>
        {error ?? (notFound ? "No game has that code. Check it again." : null)}
      </ErrorNote>
    </form>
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
