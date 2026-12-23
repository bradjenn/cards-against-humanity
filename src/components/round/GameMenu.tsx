import { useMutation } from "convex/react";
import { type RefObject, useState } from "react";
import { InviteLink } from "@/components/game/InviteLink";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";
import type { GamePlayer, RoundPage } from "@/types/db";

export function GameMenu({
  ref,
  page: { game, players, me },
  token,
  canHost,
  isOnline,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  page: RoundPage;
  token: string;
  canHost: boolean;
  isOnline: (player: GamePlayer) => boolean;
}) {
  const removePlayer = useMutation(api.game.removePlayer);
  const endGame = useMutation(api.game.endGame);
  const { run, pending, error } = useRun();
  const ranked = [...players].sort((a, b) => b.score - a.score);

  const [question, setQuestion] = useState<{
    text: string;
    label: string;
    task: () => Promise<unknown>;
  } | null>(null);

  function askToRemove(player: GamePlayer, text: string, label: string) {
    setQuestion({
      text,
      label,
      task: () => removePlayer({ gameId: game.id, token, playerId: player.id }),
    });
  }

  return (
    <dialog
      ref={ref}
      className="modal modal-bottom sm:modal-middle"
      onClose={() => setQuestion(null)}
    >
      <div className="modal-box space-y-5 overscroll-contain pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <h2 className="text-2xl font-black">Standings</h2>
        <ul className="divide-y divide-black/15">
          {ranked.map((player) => (
            <li key={player.id} className="flex items-center gap-3 py-2">
              <span className="w-8 text-xl font-black tabular-nums">
                {player.score}
              </span>
              <span className="flex-1">
                <span className="font-bold">{player.name}</span>
                {player.is_bot && " (bot)"}
                {!isOnline(player) && " (offline)"}
              </span>
              {player.id === me?.id ? (
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  disabled={pending}
                  onClick={() =>
                    askToRemove(
                      player,
                      "Leave this game? You can come back with the same link.",
                      "Leave game",
                    )
                  }
                >
                  Leave
                </button>
              ) : (
                canHost && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={pending}
                    aria-label={`Remove ${player.name}`}
                    onClick={() =>
                      askToRemove(
                        player,
                        `Remove ${player.name} from the game?`,
                        "Remove player",
                      )
                    }
                  >
                    Remove
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
        <ErrorNote>{error}</ErrorNote>
        {question ? (
          <div className="space-y-3">
            <p className="text-lg font-bold">{question.text}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setQuestion(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-error"
                disabled={pending}
                onClick={async () => {
                  if (await run(question.task)) setQuestion(null);
                }}
              >
                {question.label}
              </button>
            </div>
          </div>
        ) : (
          <>
            <InviteLink game={game} />
            <div className="flex justify-between gap-2">
              {canHost ? (
                <button
                  type="button"
                  className="btn btn-ghost text-sticker"
                  disabled={pending}
                  onClick={() =>
                    setQuestion({
                      text: "End the game for everyone now?",
                      label: "End for everyone",
                      task: () => endGame({ gameId: game.id, token }),
                    })
                  }
                >
                  End game
                </button>
              ) : (
                <span />
              )}
              <form method="dialog">
                <button type="submit" className="btn btn-primary">
                  Back to the game
                </button>
              </form>
            </div>
          </>
        )}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="submit">Close</button>
      </form>
    </dialog>
  );
}
