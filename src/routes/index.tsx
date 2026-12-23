import { createFileRoute, Link } from "@tanstack/react-router";
import { useConvex } from "convex/react";
import { ChartNoAxesColumn } from "lucide-react";
import { useState } from "react";
import { ModeButton } from "@/components/ModeButton";
import { ErrorNote } from "@/components/Notice";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] max-w-lg flex-col pb-safe lg:max-w-7xl lg:px-8">
      <main className="flex flex-1 flex-col gap-6 px-5 pt-8 pb-4 lg:grid lg:grid-cols-[1fr_24rem] lg:content-center lg:gap-x-12">
        <h1 className="text-[min(18vw,5.5rem)] leading-[0.92] font-bold lg:row-span-2 lg:text-[min(11.5vw,24dvh,11rem)]">
          Cards
          <br />
          Against
          <br />
          Humanity
        </h1>
        <p className="text-lg text-muted lg:self-end lg:text-xl">
          A party game for horrible people. Everyone gets in a room, and your
          phone is your hand of cards.
        </p>
        <div className="mt-auto space-y-3 lg:mt-0">
          <Link to="/new-game" className="btn btn-primary btn-lg btn-block">
            Start a new game
          </Link>
          <JoinByCode />
          <div className="grid grid-cols-2 gap-2">
            <Link to="/stats" className="btn btn-ghost">
              <ChartNoAxesColumn size={18} />
              Stats
            </Link>
            <ModeButton className="btn-ghost" />
          </div>
        </div>
      </main>

      <p className="px-5 text-xs text-muted">
        Card text by Cards Against Humanity, used under{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
        >
          CC BY-NC-SA 4.0
        </a>
        . An unofficial fan project, not made or endorsed by them.
      </p>
    </div>
  );
}

function JoinByCode() {
  const convex = useConvex();
  const navigate = Route.useNavigate();
  const [code, setCode] = useState("");
  const [notFound, setNotFound] = useState(false);
  const { run, pending, error } = useRun();

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const slug = await convex.query(api.game.findGameByCode, { code });
          setNotFound(!slug);
          if (slug) navigate({ to: "/game/$slug", params: { slug } });
        });
      }}
    >
      <div className="flex gap-2">
        <input
          className="input min-w-0 flex-1 uppercase placeholder:normal-case"
          aria-label="Game code"
          placeholder="Game code"
          value={code}
          maxLength={6}
          required
          autoComplete="off"
          autoCapitalize="characters"
          onChange={(event) => setCode(event.target.value)}
        />
        <button
          type="submit"
          className="btn btn-secondary btn-lg"
          disabled={pending}
        >
          Join
        </button>
      </div>
      <ErrorNote>
        {error ?? (notFound ? "No game has that code. Check it again." : null)}
      </ErrorNote>
    </form>
  );
}
