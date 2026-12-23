import { useMutation } from "convex/react";
import { useState } from "react";
import { InviteLink } from "@/components/game/InviteLink";
import { ModeButton } from "@/components/ModeButton";
import { ErrorNote } from "@/components/Notice";
import { Sheet } from "@/components/Sheet";
import { HOUSE_RULES } from "@/domain/rules";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";
import type { GamePlayer, RoundPage } from "@/types/db";

type Question = {
  text: string;
  label: string;
  task: () => Promise<unknown>;
};

export function GameMenu({
  open,
  onClose,
  page: { game, round, players, me },
  token,
  canHost,
  isOnline,
}: {
  open: boolean;
  onClose: () => void;
  page: RoundPage;
  token: string;
  canHost: boolean;
  isOnline: (player: GamePlayer) => boolean;
}) {
  const removePlayer = useMutation(api.game.removePlayer);
  const callHaiku = useMutation(api.game.callHaiku);
  const endGame = useMutation(api.game.endGame);
  const { run, pending, error } = useRun();
  const [question, setQuestion] = useState<Question | null>(null);
  const ranked = [...players].sort((a, b) => b.score - a.score);
  const rules = HOUSE_RULES.filter(({ key }) => game.house_rules.includes(key));

  function close() {
    setQuestion(null);
    onClose();
  }

  function askToRemove(player: GamePlayer) {
    const isMe = player.id === me?.id;
    setQuestion({
      text: isMe
        ? "Leave this game? You can come back with the same link."
        : `Remove ${player.name} from the game?`,
      label: isMe ? "Leave game" : "Remove player",
      task: () => removePlayer({ gameId: game.id, token, playerId: player.id }),
    });
  }

  return (
    <Sheet open={open} onClose={close} title={`Round ${round.round_number}`}>
      {question ? (
        <div className="space-y-4">
          <p className="text-lg font-bold">{question.text}</p>
          <ErrorNote>{error}</ErrorNote>
          <button
            type="button"
            className="btn btn-primary btn-block btn-lg"
            disabled={pending}
            onClick={async () => {
              if (await run(question.task)) close();
            }}
          >
            {question.label}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block btn-lg"
            onClick={() => setQuestion(null)}
          >
            Cancel
          </button>
        </div>
      ) : (
        <>
          <p className="text-muted">
            {game.target_score
              ? `First to ${game.target_score} points.`
              : "Playing until the host stops."}
            {rules.length > 0 &&
              ` House rules: ${rules.map((rule) => rule.name).join(", ")}.`}
          </p>
          <ul className="divide-y divide-white/15 rounded-2xl bg-base-200">
            {ranked.map((player) => (
              <li
                key={player.id}
                className="flex min-h-14 items-center gap-3 px-4 py-2"
              >
                <span className="w-7 text-xl font-bold tabular-nums">
                  {player.score}
                </span>
                <span className="flex-1 leading-tight">
                  <span className="font-bold">{player.name}</span>
                  {player.is_bot && !player.is_rando && " (bot)"}
                  {!isOnline(player) && " (offline)"}
                </span>
                {(canHost || player.id === me?.id) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    aria-label={
                      player.id === me?.id ? undefined : `Remove ${player.name}`
                    }
                    onClick={() => askToRemove(player)}
                  >
                    {player.id === me?.id ? "Leave" : "Remove"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <InviteLink game={game} />
          <ModeButton className="btn-secondary btn-block" />
          <ErrorNote>{error}</ErrorNote>
          {canHost && (
            <div className="grid gap-2">
              {game.finale === "ready" && (
                <button
                  type="button"
                  className="btn btn-secondary btn-block"
                  disabled={pending}
                  onClick={async () => {
                    const task = () => callHaiku({ gameId: game.id, token });
                    if (await run(task)) close();
                  }}
                >
                  Finish with the haiku
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() =>
                  setQuestion({
                    text: "End the game for everyone now?",
                    label: "End for everyone",
                    task: () => endGame({ gameId: game.id, token }),
                  })
                }
              >
                End game now
              </button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
