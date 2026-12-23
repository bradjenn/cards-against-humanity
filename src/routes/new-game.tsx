import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import {
  adjectives,
  animals,
  colors,
  uniqueNamesGenerator,
} from "unique-names-generator";
import { ErrorNote, Loading } from "@/components/Notice";
import { Wordmark } from "@/components/Wordmark";
import { DEFAULT_TARGET_SCORE } from "@/domain/rules";
import { useRun } from "@/hooks/useRun";
import { saveName, useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import { cn } from "@/lib/utils";

const DEFAULT_PACK = "CAH Base Set";
const LENGTHS = [
  { score: 5, label: "First to 5" },
  { score: DEFAULT_TARGET_SCORE, label: `First to ${DEFAULT_TARGET_SCORE}` },
  { score: 10, label: "First to 10" },
  { score: null, label: "Until we stop" },
];

export const Route = createFileRoute("/new-game")({
  component: NewGamePage,
});

function NewGamePage() {
  const navigate = useNavigate();
  const session = useSession();
  const createGame = useMutation(api.game.createGame);
  const packs = useQuery(api.game.getPacks, {});
  const { run, pending, error } = useRun();

  // Null until edited, so the saved name and default pack can show first.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [chosenPacks, setChosenPacks] = useState<string[] | null>(null);
  const [targetScore, setTargetScore] = useState<number | null>(
    DEFAULT_TARGET_SCORE,
  );
  const [search, setSearch] = useState("");

  if (!session || !packs) return <Loading>Fetching the packs…</Loading>;

  const name = typedName ?? session.name;
  const selectedIds =
    chosenPacks ??
    packs.filter((pack) => pack.name === DEFAULT_PACK).map((pack) => pack.id);
  const selected = packs.filter((pack) => selectedIds.includes(pack.id));
  const visible = packs
    .filter((pack) =>
      pack.name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.name === DEFAULT_PACK) - Number(a.name === DEFAULT_PACK),
    );
  const allVisible = visible.every((pack) => selectedIds.includes(pack.id));
  const white = selected.reduce((sum, pack) => sum + pack.white_card_count, 0);
  const black = selected.reduce((sum, pack) => sum + pack.black_card_count, 0);

  function toggleVisible() {
    const ids = visible.map((pack) => pack.id as string);
    setChosenPacks(
      allVisible
        ? selectedIds.filter((id) => !ids.includes(id))
        : [...new Set([...selectedIds, ...ids])],
    );
  }

  return (
    <form
      className="mx-auto max-w-4xl space-y-10 px-4 pt-6 pb-36"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const slug = uniqueNamesGenerator({
            dictionaries: [adjectives, colors, animals],
            separator: "-",
            style: "lowerCase",
          });
          await createGame({
            slug,
            packs: selected.map((pack) => pack.id),
            hostName: name,
            token: session.token,
            targetScore,
          });
          saveName(name);
          await navigate({ to: "/game/$slug", params: { slug } });
        });
      }}
    >
      <Wordmark />
      <h1 className="text-5xl font-black sm:text-6xl">New game</h1>

      <label className="block max-w-sm space-y-2">
        <span className="block text-xl font-black">Your name</span>
        <input
          className="input input-lg w-full"
          value={name}
          maxLength={30}
          autoComplete="nickname"
          onChange={(event) => setTypedName(event.target.value)}
        />
      </label>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-xl font-black">How long?</legend>
        <div className="flex flex-wrap gap-2">
          {LENGTHS.map(({ score, label }) => (
            <label
              key={label}
              className={cn(
                "btn has-focus-visible:outline-3",
                targetScore === score ? "btn-primary" : "btn-outline",
              )}
            >
              <input
                type="radio"
                name="target"
                className="sr-only"
                checked={targetScore === score}
                onChange={() => setTargetScore(score)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-xl font-black">Card packs</legend>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            className="input min-w-0 flex-1"
            aria-label="Search packs"
            placeholder={`Search ${packs.length} packs`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button
            type="button"
            className="btn btn-outline"
            disabled={visible.length === 0}
            onClick={toggleVisible}
          >
            {allVisible ? "Clear" : "Select"} all {visible.length}
          </button>
        </div>

        {packs.length === 0 && (
          <p className="font-bold">
            There are no packs yet. Run <code>npm run convex:seed</code> to add
            the starter pack.
          </p>
        )}
        {packs.length > 0 && visible.length === 0 && (
          <p className="font-bold">No pack matches "{search}".</p>
        )}
        <ul className="grid gap-2 sm:grid-cols-2">
          {visible.map((pack) => {
            const isSelected = selectedIds.includes(pack.id);
            return (
              <li key={pack.id}>
                <label
                  className={cn(
                    "flex h-full cursor-pointer items-center gap-3 rounded-xl p-3 has-focus-visible:outline-3",
                    isSelected ? "bg-black text-white" : "bg-white",
                  )}
                >
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm rounded-md border-current checked:bg-white checked:text-black"
                    checked={isSelected}
                    onChange={() =>
                      setChosenPacks(
                        isSelected
                          ? selectedIds.filter((id) => id !== pack.id)
                          : [...selectedIds, pack.id],
                      )
                    }
                  />
                  <span className="flex-1 leading-tight font-bold">
                    {pack.name}
                  </span>
                  <span className="text-sm whitespace-nowrap tabular-nums">
                    {pack.white_card_count + pack.black_card_count} cards
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-black bg-table">
        <div className="mx-auto max-w-4xl space-y-2 px-4 pt-3 pb-safe">
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center justify-between gap-4">
            <p className="leading-tight font-bold">
              {white.toLocaleString()} white and {black.toLocaleString()} black
              cards
            </p>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={pending}
            >
              {pending ? "Creating…" : "Create game"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
