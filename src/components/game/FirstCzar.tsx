import { useMutation } from "convex/react";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";
import type { Game, GamePlayer } from "@/types/db";

/** The official way to decide who judges first. */
export function FirstCzar({
  game,
  players,
  token,
  meId,
}: {
  game: Game;
  players: GamePlayer[];
  token: string;
  meId: string;
}) {
  const claimFirstCzar = useMutation(api.game.claimFirstCzar);
  const { run, pending, error } = useRun();
  const czar = players.find((player) => player.id === game.first_czar_id);
  const isMe = czar?.id === meId;

  return (
    <section className="space-y-4 rounded-2xl border border-white/40 light:border-2 light:border-white p-5">
      <h2 className="text-2xl leading-tight font-bold">
        Who pooped most recently?
      </h2>
      <p>
        {czar
          ? `${isMe ? "You" : czar.name}, apparently. ${isMe ? "You're" : "They're"} the first Card Czar.`
          : "They're the first Card Czar. If nobody owns up, it's the host."}
      </p>
      <ErrorNote>{error}</ErrorNote>
      {!isMe && (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={pending}
          onClick={() => run(() => claimFirstCzar({ gameId: game.id, token }))}
        >
          {czar ? "No, it was me" : "It was me"}
        </button>
      )}
    </section>
  );
}
