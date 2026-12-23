import { useMutation } from "convex/react";
import { Bot, WandSparkles } from "lucide-react";
import { useState } from "react";
import { ErrorNote } from "@/components/Notice";
import { Sheet } from "@/components/Sheet";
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
  const [isInventing, setIsInventing] = useState(false);
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");

  const seat = { gameId: game.id, token };
  const missing = MIN_PLAYERS - players.length;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={table.pending}
          onClick={() => table.run(() => addBotPlayer(seat))}
        >
          <Bot size={18} />
          Add a bot
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setIsInventing(true)}
        >
          <WandSparkles size={18} />
          Invent a bot
        </button>
      </div>

      {ai_available && players.some((player) => player.is_bot) && (
        <label className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
          <input
            type="checkbox"
            role="switch"
            aria-label="Bots think with AI"
            className="checkbox checkbox-sm checkbox-primary"
            aria-checked={game.ai_judging_enabled}
            checked={game.ai_judging_enabled}
            onChange={(event) => {
              const enabled = event.target.checked;
              void table.run(() => updateAiSettings({ ...seat, enabled }));
            }}
          />
          <span className="flex-1 text-sm leading-snug text-muted">
            <span className="block text-base font-bold text-white">
              Bots think with AI
            </span>
            Funnier picks and live commentary, for up to {game.ai_call_limit}{" "}
            turns a game. After that they use their built-in taste.
          </span>
        </label>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-black">
        <div className="mx-auto max-w-lg space-y-2 px-5 pt-3 pb-safe lg:max-w-6xl lg:px-12">
          <ErrorNote>{table.error}</ErrorNote>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm leading-tight text-muted">
              {missing > 0
                ? `${missing} more ${missing === 1 ? "player" : "players"} needed. Bots count.`
                : "Everyone here?"}
            </p>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={!canStartGame(players) || table.pending}
              onClick={() => table.run(() => startGame(seat))}
            >
              Start game
            </button>
          </div>
        </div>
      </div>

      <Sheet
        open={isInventing}
        onClose={() => setIsInventing(false)}
        title="Invent a bot"
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const added = await custom.run(() =>
              addCustomAiBot({ ...seat, name, prompt }),
            );
            if (!added) return;
            setName("");
            setPrompt("");
            setIsInventing(false);
          }}
        >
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
          <button
            type="submit"
            className="btn btn-primary btn-lg btn-block"
            disabled={custom.pending}
          >
            Add bot
          </button>
        </form>
      </Sheet>
    </section>
  );
}
