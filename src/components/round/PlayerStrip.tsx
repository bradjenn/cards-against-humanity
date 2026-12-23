import { Check, Crown, Ellipsis } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GamePlayer, RoundPage } from "@/types/db";

export function PlayerStrip({
  page: { round, players, submittedPlayerIds, votedPlayerIds, me },
  isOnline,
  onOpenMenu,
}: {
  page: RoundPage;
  isOnline: (player: GamePlayer) => boolean;
  onOpenMenu: () => void;
}) {
  // During a vote the tick means voted, not played.
  const isVoting = round.phase === "PICKING_WINNER" && !round.judge_id;
  const done = isVoting ? votedPlayerIds : submittedPlayerIds;

  return (
    <header className="flex shrink-0 items-center gap-2 pt-2 pl-4">
      <h1 className="sr-only">Round {round.round_number}</h1>
      <ul className="relative flex flex-1 gap-4 overflow-x-auto overscroll-x-contain py-1 scrollbar-none">
        {players.map((player) => (
          <li
            key={player.id}
            className={cn(
              "flex shrink-0 items-center gap-1.5 text-sm",
              !isOnline(player) && "opacity-50",
            )}
          >
            <span className="min-w-6 rounded-md bg-white px-1.5 py-0.5 text-center font-bold text-black tabular-nums">
              <span className="sr-only">Score </span>
              {player.score}
            </span>
            <span className="font-bold">
              {player.id === me?.id ? "You" : player.name}
            </span>
            {player.id === round.judge_id && (
              <Crown size={14} aria-label="Card Czar" />
            )}
            {done.includes(player.id) && (
              <Check
                size={14}
                strokeWidth={4}
                aria-label={isVoting ? "Has voted" : "Has played"}
              />
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn btn-ghost btn-square shrink-0"
        aria-label="Game menu"
        onClick={onOpenMenu}
      >
        <Ellipsis />
      </button>
    </header>
  );
}
