import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";
import { cn } from "@/lib/utils";
import type { Game, GamePlayer } from "@/types/db";

export function LobbyPlayers({
  game,
  players,
  token,
  meId,
  canHost,
  isOnline,
}: {
  game: Game;
  players: GamePlayer[];
  token: string;
  meId: string | null;
  canHost: boolean;
  isOnline: (player: GamePlayer) => boolean;
}) {
  const removePlayer = useMutation(api.game.removePlayer);
  const { run, error } = useRun();

  function describe(player: GamePlayer) {
    if (player.is_bot) return `Bot, ${player.bot_personality}`;
    if (!isOnline(player)) return "Offline";
    if (player.id === game.created_by) return "Host";
    return player.id === meId ? "You" : "Ready";
  }

  return (
    <section className="space-y-3">
      <h2 className="text-2xl font-black">
        {players.length} {players.length === 1 ? "player" : "players"}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {players.map((player) => (
          <li
            key={player.id}
            className={cn(
              "flex min-h-28 flex-col justify-between rounded-2xl bg-white p-4",
              !isOnline(player) && "opacity-60",
            )}
          >
            <div className="flex items-start justify-between gap-1">
              <span className="min-w-0 text-lg leading-tight font-extrabold break-words">
                {player.name}
              </span>
              {canHost && player.id !== meId && (
                <button
                  type="button"
                  className="btn btn-ghost btn-square btn-sm -mt-1.5 -mr-2"
                  aria-label={`Remove ${player.name}`}
                  onClick={() =>
                    run(() =>
                      removePlayer({
                        gameId: game.id,
                        token,
                        playerId: player.id,
                      }),
                    )
                  }
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <span className="text-sm">{describe(player)}</span>
          </li>
        ))}
      </ul>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
