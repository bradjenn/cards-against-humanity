import { Check, Gavel, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GamePlayer, RoundPage } from "@/types/db";

export function Scoreboard({
  page: { game, round, players, submittedPlayerIds, me },
  isOnline,
  onOpenMenu,
}: {
  page: RoundPage;
  isOnline: (player: GamePlayer) => boolean;
  onOpenMenu: () => void;
}) {
  return (
    <header className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
      <div className="shrink-0 leading-tight">
        <h1 className="text-lg font-black">Round {round.round_number}</h1>
        {game.target_score && (
          <p className="text-sm">First to {game.target_score}</p>
        )}
      </div>

      <ul className="relative flex flex-1 gap-2 overflow-x-auto overscroll-x-contain py-1 scrollbar-none">
        {players.map((player) => {
          const isJudge = player.id === round.judge_id;
          const hasPlayed = submittedPlayerIds.includes(player.id);
          return (
            <li
              key={player.id}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border-2 border-black py-1 pr-1 pl-3 text-sm",
                isJudge && "bg-black text-white",
                !isOnline(player) && "border-dashed opacity-60",
              )}
            >
              {isJudge && <Gavel size={14} aria-label="Judge" />}
              {hasPlayed && (
                <Check size={14} strokeWidth={4} aria-label="Has played" />
              )}
              <span className="font-bold">
                {player.id === me?.id ? "You" : player.name}
              </span>
              <span
                className={cn(
                  "min-w-6 rounded-full px-1.5 text-center font-black tabular-nums",
                  isJudge ? "bg-white text-black" : "bg-black text-white",
                )}
              >
                <span className="sr-only">Score </span>
                {player.score}
              </span>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        className="btn btn-ghost btn-square shrink-0"
        aria-label="Game menu"
        onClick={onOpenMenu}
      >
        <Menu />
      </button>
    </header>
  );
}
