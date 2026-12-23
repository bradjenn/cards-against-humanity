import { Check, Copy, Crown, Ellipsis } from "lucide-react";
import { ModeButton } from "@/components/ModeButton";
import { useCopyLink } from "@/hooks/useCopyLink";
import { cn } from "@/lib/utils";
import type { GamePlayer, RoundPage } from "@/types/db";

export function PlayerStrip({
  page: { game, round, players, submittedPlayerIds, votedPlayerIds, me },
  isOnline,
  onOpenMenu,
}: {
  page: RoundPage;
  isOnline: (player: GamePlayer) => boolean;
  onOpenMenu: () => void;
}) {
  const { copied, copy } = useCopyLink(game);
  // During a vote the tick means voted, not played.
  const isVoting = round.phase === "PICKING_WINNER" && !round.judge_id;
  const done = isVoting ? votedPlayerIds : submittedPlayerIds;

  return (
    <header className="flex shrink-0 items-center gap-2 pt-2 pl-4 lg:row-span-3 lg:grid lg:grid-cols-[1fr_auto] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-y-4 lg:border-r lg:border-line lg:p-5">
      <h1 className="sr-only lg:not-sr-only lg:text-2xl lg:font-bold">
        Round {round.round_number}
      </h1>
      <ul className="relative flex flex-1 gap-4 overflow-x-auto overscroll-x-contain py-1 scrollbar-none lg:col-span-2 lg:row-start-2 lg:self-stretch lg:flex-col lg:gap-0 lg:divide-y lg:divide-line lg:overflow-x-hidden lg:overflow-y-auto">
        {players.map((player) => (
          <li
            key={player.id}
            className={cn(
              "flex shrink-0 items-center gap-1.5 text-sm lg:gap-3 lg:py-3 lg:text-base",
              !isOnline(player) && "opacity-50",
            )}
          >
            <span className="min-w-6 rounded-md bg-white px-1.5 py-0.5 text-center font-bold text-black tabular-nums lg:min-w-9 lg:text-lg">
              <span className="sr-only">Score </span>
              {player.score}
            </span>
            <span className="font-bold lg:min-w-0 lg:flex-1 lg:break-words">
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
      <div className="flex shrink-0 lg:col-start-2 lg:row-start-1 lg:-mr-2">
        <ModeButton />
        <button
          type="button"
          className="btn btn-ghost btn-square"
          aria-label="Game menu"
          onClick={onOpenMenu}
        >
          <Ellipsis />
        </button>
      </div>
      <div className="hidden text-sm text-muted lg:col-span-2 lg:block">
        {game.target_score
          ? `First to ${game.target_score} points`
          : "Playing until the host stops"}
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 py-1"
          aria-label={`${game.join_code}, copy the link`}
          onClick={copy}
        >
          <span aria-live="polite">{copied ? "Link copied" : "Game code"}</span>
          <strong className="text-white">{game.join_code}</strong>
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
    </header>
  );
}
