import { createFileRoute, Link } from "@tanstack/react-router";
import { useConvex, useQuery } from "convex/react";
import { useState } from "react";
import { BlackCard, whiteCardClass } from "@/components/cards";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const session = useSession();
  const stats = useQuery(
    api.stats.getHomeStats,
    session ? { playerName: session.name || null } : "skip",
  );
  const favourite = stats?.topCards[0]?.text;

  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 py-8 sm:py-14">
      <main className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <div className="space-y-8">
          <h1 className="text-6xl leading-[0.88] font-black sm:text-8xl">
            Cards Against Humanity
          </h1>
          <p className="max-w-md text-xl">
            The party game for horrible people. Everyone plays from their own
            phone, and bots fill the empty seats.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            <Link to="/new-game" className="btn btn-primary btn-lg">
              Start a new game
            </Link>
            <JoinByCode />
          </div>
        </div>

        <BlackCard
          text="Nothing ruins a dinner party like _."
          answers={[favourite ?? "Reading the rules out loud."]}
          className="min-h-80 -rotate-2 p-8 text-3xl leading-tight sm:min-h-96 sm:text-4xl sm:leading-tight"
        />
      </main>

      {stats?.me && (
        <p className="max-w-2xl text-2xl leading-snug font-bold">
          {stats.me.name}, you've won {stats.me.totalScore}{" "}
          {stats.me.totalScore === 1 ? "round" : "rounds"} in{" "}
          {stats.me.gamesPlayed} {stats.me.gamesPlayed === 1 ? "game" : "games"}
          . That puts you at number {stats.me.rank}.
        </p>
      )}

      {stats && stats.topCards.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-3xl font-black">Cards that keep winning</h2>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {stats.topCards.map((card) => (
              <li
                key={card.id}
                className={`${whiteCardClass(card.text)} flex min-h-44 flex-col justify-between gap-4`}
              >
                {card.text}
                <span className="text-sm font-medium">
                  Won {card.timesWon} of {card.timesPlayed}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stats && stats.topPlayers.length > 0 && (
        <div className="grid gap-10 md:grid-cols-2">
          <Ranking
            title="Funniest people"
            rows={stats.topPlayers.map((player) => ({
              id: player.name,
              name: player.name,
              detail: `${player.gamesPlayed} ${player.gamesPlayed === 1 ? "game" : "games"}`,
              score: player.totalScore,
            }))}
          />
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
      )}

      {stats && stats.totalGames > 0 && (
        <p>
          {stats.totalRounds.toLocaleString()} rounds played over{" "}
          {stats.totalGames.toLocaleString()} games so far.
        </p>
      )}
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
      <div className="join">
        <input
          className="input input-lg join-item w-40 uppercase placeholder:normal-case"
          aria-label="Game code"
          placeholder="Game code"
          value={code}
          maxLength={6}
          required
          autoComplete="off"
          onChange={(event) => setCode(event.target.value)}
        />
        <button
          type="submit"
          className="btn btn-lg join-item border-black bg-white"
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
    <section className="space-y-3">
      <h2 className="text-3xl font-black">{title}</h2>
      <ol className="divide-y-2 divide-black border-y-2 border-black">
        {rows.map((row) => (
          <li key={row.id} className="flex items-baseline gap-4 py-3">
            <span className="w-10 text-2xl font-black tabular-nums">
              {row.score}
            </span>
            <span className="flex-1 text-lg font-bold">{row.name}</span>
            <span className="text-sm">{row.detail}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
