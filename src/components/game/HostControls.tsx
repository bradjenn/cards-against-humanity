import { useMutation } from "convex/react";
import { Bot, WandSparkles } from "lucide-react";
import { useRef, useState } from "react";
import { ErrorNote } from "@/components/Notice";
import { canStartGame, MIN_PLAYERS } from "@/domain/rules";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";
import type { Lobby } from "@/types/db";

export function HostControls({
  lobby: { game, players, ai_available },
  token,
}: {
  lobby: Lobby;
  token: string;
}) {
  const addBotPlayer = useMutation(api.game.addBotPlayer);
  const addCustomAiBot = useMutation(api.game.addCustomAiBot);
  const updateAiSettings = useMutation(api.game.updateAiSettings);
  const startGame = useMutation(api.game.startGame);
  const table = useRun();
  const custom = useRun();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");

  const seat = { gameId: game.id, token };
  const missing = MIN_PLAYERS - players.length;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-outline"
          disabled={table.pending}
          onClick={() => table.run(() => addBotPlayer(seat))}
        >
          <Bot size={18} />
          Add a bot
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => dialog.current?.showModal()}
        >
          <WandSparkles size={18} />
          Invent a bot
        </button>
      </div>

      {ai_available && players.some((player) => player.is_bot) && (
        <label className="flex max-w-lg items-start gap-3">
          <input
            type="checkbox"
            className="toggle mt-0.5"
            checked={game.ai_judging_enabled}
            onChange={(event) => {
              const enabled = event.target.checked;
              void table.run(() => updateAiSettings({ ...seat, enabled }));
            }}
          />
          <span>
            <span className="block font-bold">Bots think with AI</span>
            Funnier picks and live commentary, for up to {game.ai_call_limit}{" "}
            turns a game. After that they use their built-in taste.
          </span>
        </label>
      )}

      <ErrorNote>{table.error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!canStartGame(players) || table.pending}
          onClick={() => table.run(() => startGame(seat))}
        >
          Start game
        </button>
        {missing > 0 && (
          <p className="font-bold">
            {missing} more {missing === 1 ? "player" : "players"} needed. Bots
            count.
          </p>
        )}
      </div>

      <dialog ref={dialog} className="modal">
        <form
          className="modal-box space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const added = await custom.run(() =>
              addCustomAiBot({ ...seat, name, prompt }),
            );
            if (!added) return;
            setName("");
            setPrompt("");
            dialog.current?.close();
          }}
        >
          <h2 className="text-2xl font-black">Invent a bot</h2>
          <label className="block space-y-1">
            <span className="font-bold">Name</span>
            <input
              className="input w-full"
              value={name}
              maxLength={30}
              required
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span className="font-bold">What are they like?</span>
            <textarea
              className="textarea min-h-28 w-full"
              value={prompt}
              maxLength={600}
              required
              placeholder="Theatrical, unhinged, takes every card personally."
              onChange={(event) => setPrompt(event.target.value)}
            />
          </label>
          <ErrorNote>{custom.error}</ErrorNote>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={custom.pending}
            >
              Add bot
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
