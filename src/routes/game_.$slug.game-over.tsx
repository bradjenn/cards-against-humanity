import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import confetti from "canvas-confetti";
import { useQuery } from "convex/react";
import { useEffect } from "react";
import { Loading } from "@/components/Notice";
import { api } from "@/lib/convexApi";

export const Route = createFileRoute("/game_/$slug/game-over")({
  component: GameOverPage,
});

function GameOverPage() {
  const { slug } = Route.useParams();
  const players = useQuery(api.game.getFinalResults, { slug });
  const isReady = !!players;

  useEffect(() => {
    if (!isReady) return;
    confetti({
      particleCount: 200,
      spread: 100,
      origin: { y: 0.6 },
      disableForReducedMotion: true,
    });
  }, [isReady]);

  if (players === undefined) return <Loading>Counting points…</Loading>;
  // Not finished yet, so the game page knows where to go.
  if (players === null) {
    return <Navigate to="/game/$slug" params={{ slug }} replace />;
  }

  const topScore = players[0]?.score ?? 0;
  const winners = players.filter((player) => player.score === topScore);
  const headline =
    topScore === 0
      ? "Nobody won a thing"
      : `${winners.map((player) => player.name).join(" and ")} ${winners.length > 1 ? "tie it" : "wins"}`;

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-12">
      <div className="-rotate-1 space-y-3 rounded-2xl bg-black p-8 text-white">
        <h1 className="text-5xl leading-none font-black break-words sm:text-7xl">
          {headline}
        </h1>
        <p className="text-xl font-bold">
          {topScore > 0
            ? `The most horrible ${winners.length > 1 ? "people" : "person"} at this table.`
            : "The game ended before anyone scored."}
        </p>
      </div>

      <ol className="divide-y-2 divide-black border-y-2 border-black">
        {players.map((player) => (
          <li key={player.id} className="flex items-baseline gap-4 py-3">
            <span className="w-12 text-3xl font-black tabular-nums">
              {player.score}
            </span>
            <span className="text-xl font-bold">{player.name}</span>
            {player.is_bot && <span className="text-sm">Bot</span>}
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-3">
        <Link to="/new-game" className="btn btn-primary btn-lg">
          Start a new game
        </Link>
        <Link to="/" className="btn btn-outline btn-lg">
          Home
        </Link>
      </div>
    </div>
  );
}
