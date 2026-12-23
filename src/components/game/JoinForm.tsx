import { useMutation } from "convex/react";
import { useState } from "react";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { saveName } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import type { Game } from "@/types/db";

export function JoinForm({
  game,
  token,
  savedName,
}: {
  game: Game;
  token: string;
  savedName: string;
}) {
  const joinGame = useMutation(api.game.joinGame);
  const [name, setName] = useState(savedName);
  const { run, pending, error } = useRun();

  return (
    <form
      className="space-y-4 rounded-2xl bg-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await joinGame({ gameId: game.id, name, token });
          saveName(name);
        });
      }}
    >
      <h2 className="text-2xl font-bold">Join this game</h2>
      {game.status === "IN_PROGRESS" && (
        <p>They've already started. You'll be dealt in straight away.</p>
      )}
      <label className="block space-y-1">
        <span className="font-bold">Your name</span>
        <input
          className="input input-lg w-full"
          value={name}
          maxLength={30}
          autoComplete="nickname"
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button
        type="submit"
        className="btn btn-primary btn-lg btn-block"
        disabled={pending}
      >
        {pending ? "Joining…" : "Join game"}
      </button>
    </form>
  );
}
