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
      <h2 className="text-2xl font-bold">
        {players.length} {players.length === 1 ? "player" : "players"}
      </h2>
      <ul className="divide-y divide-white/15 rounded-2xl bg-surface">
        {players.map((player) => (
          <li
            key={player.id}
            className={cn(
              "flex min-h-14 items-center gap-3 px-4 py-2",
              !isOnline(player) && "opacity-50",
            )}
          >
            <span className="min-w-0 flex-1 leading-tight font-bold break-words">
              {player.name}
            </span>
            <span className="text-sm text-muted">{describe(player)}</span>
            {canHost && player.id !== meId && (
              <button
                type="button"
                className="btn btn-ghost btn-square btn-sm -mr-2"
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
          </li>
        ))}
      </ul>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
