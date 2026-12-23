import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import confetti from "canvas-confetti";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { ModeButton } from "@/components/ModeButton";
import { ErrorNote, Loading } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import { newSlug } from "@/lib/utils";

export const Route = createFileRoute("/game_/$slug/game-over")({
  component: GameOverPage,
});

function GameOverPage() {
  const { slug } = Route.useParams();
  const navigate = Route.useNavigate();
  const { token } = useSession();
  const results = useQuery(api.game.getFinalResults, { slug, token });
  const playAgain = useMutation(api.game.playAgain);
  const { run, pending, error } = useRun();

  const topScore = results?.players[0]?.score ?? 0;
  const winners =
    results?.players.filter((player) => player.score === topScore) ?? [];
  const isShameful = topScore > 0 && winners.some((player) => player.is_rando);
  const isReady = !!results;

  useEffect(() => {
    if (!isReady || isShameful) return;
    confetti({
      particleCount: 200,
      spread: 100,
      origin: { y: 0.6 },
      colors: ["#ffffff", "#d4d4d4", "#737373"],
      disableForReducedMotion: true,
    });
  }, [isReady, isShameful]);

  // Someone tapped "Play again" while we were all looking at the scores.
  const nextSlug = results?.next_slug;
  const [wasOver, setWasOver] = useState(false);
  if (results && !nextSlug && !wasOver) setWasOver(true);
  useEffect(() => {
    if (nextSlug && wasOver && results?.is_playing) {
      void navigate({ to: "/game/$slug", params: { slug: nextSlug } });
    }
  }, [nextSlug, wasOver, results?.is_playing, navigate]);

  if (results === undefined) return <Loading>Counting points…</Loading>;
  // Not finished yet, so the game page knows where to go.
  if (results === null) {
    return <Navigate to="/game/$slug" params={{ slug }} replace />;
  }

  const names = winners.map((player) => player.name).join(" and ");
  return (
    <div className="relative mx-auto flex min-h-[calc(100dvh-var(--call-height,0px))] max-w-lg flex-col gap-8 px-5 pt-16 pb-safe lg:grid lg:max-w-7xl lg:grid-cols-[1fr_26rem] lg:content-center lg:gap-x-16 lg:px-12">
      <ModeButton className="absolute top-3 right-3" />
      <div className="space-y-3 lg:row-span-2 lg:self-center">
        <h1 className="text-6xl leading-[0.95] font-bold break-words lg:text-8xl">
          {topScore === 0
            ? "Nobody won a thing"
            : `${names} ${winners.length > 1 ? "tie it" : "wins"}`}
        </h1>
        <p className="text-xl">
          {isShameful
            ? "He isn't even real. Go home in a state of everlasting shame."
            : topScore > 0
              ? `The most horrible ${winners.length > 1 ? "people" : "person"} at this table.`
              : "The game ended before anyone scored."}
        </p>
      </div>

      <ol className="divide-y divide-line border-y border-line">
        {results.players.map((player) => (
          <li key={player.id} className="flex items-baseline gap-4 py-3">
            <span className="w-10 text-3xl font-bold tabular-nums">
              {player.score}
            </span>
            <span className="text-xl font-bold">{player.name}</span>
            {player.is_bot && !player.is_rando && (
              <span className="text-sm text-muted">Bot</span>
            )}
          </li>
        ))}
      </ol>

      <div className="mt-auto grid gap-3 lg:mt-0">
        <ErrorNote>{error}</ErrorNote>
        {results.is_playing && (
          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const next = await playAgain({
                  gameId: results.game_id,
                  token,
                  slug: newSlug(),
                });
                await navigate({ to: "/game/$slug", params: { slug: next } });
              })
            }
          >
            {nextSlug ? "Join the rematch" : "Play again"}
          </button>
        )}
        <Link to="/" className="btn btn-secondary btn-lg btn-block">
          Home
        </Link>
      </div>
    </div>
  );
}
