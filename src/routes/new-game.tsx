import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { BackLink } from "@/components/BackLink";
import { ErrorNote, Loading } from "@/components/Notice";
import {
  DEFAULT_TARGET_SCORE,
  HOUSE_RULES,
  type HouseRule,
} from "@/domain/rules";
import { useRun } from "@/hooks/useRun";
import { saveName, useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import { cn, newSlug } from "@/lib/utils";

const DEFAULT_PACK = "CAH Base Set";
const LENGTHS = [
  { score: 5, label: "5 points" },
  { score: DEFAULT_TARGET_SCORE, label: `${DEFAULT_TARGET_SCORE} points` },
  { score: 10, label: "10 points" },
  { score: null, label: "Endless" },
];

export const Route = createFileRoute("/new-game")({
  component: NewGamePage,
});

function NewGamePage() {
  const navigate = Route.useNavigate();
  const session = useSession();
  const createGame = useMutation(api.game.createGame);
  const packs = useQuery(api.game.getPacks, {});
  const { run, pending, error } = useRun();

  const [name, setName] = useState(session.name);
  // Null until edited, so the default pack can be chosen once they load.
  const [chosenPacks, setChosenPacks] = useState<string[] | null>(null);
  const [targetScore, setTargetScore] = useState<number | null>(
    DEFAULT_TARGET_SCORE,
  );
  const [houseRules, setHouseRules] = useState<HouseRule[]>(
    HOUSE_RULES.filter((rule) => rule.isDefault).map((rule) => rule.key),
  );
  const [search, setSearch] = useState("");

  if (!packs) return <Loading>Fetching the packs…</Loading>;

  const selectedIds =
    chosenPacks ??
    packs.filter((pack) => pack.name === DEFAULT_PACK).map((pack) => pack.id);
  const selected = packs.filter((pack) => selectedIds.includes(pack.id));
  const matches = packs
    .filter((pack) =>
      pack.name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.name === DEFAULT_PACK) - Number(a.name === DEFAULT_PACK),
    );
  // Before the official packs are marked there's nothing to tell apart.
  const hasOfficial = packs.some((pack) => pack.official);
  const groups = [
    { title: "Official packs", packs: matches.filter((p) => p.official) },
    {
      title: hasOfficial ? "Made by fans" : "Card packs",
      packs: matches.filter((p) => !p.official),
    },
  ].filter((group) => group.packs.length > 0);
  const white = selected.reduce((sum, pack) => sum + pack.white_card_count, 0);
  const black = selected.reduce((sum, pack) => sum + pack.black_card_count, 0);

  function toggleAll(ids: string[], isOn: boolean) {
    setChosenPacks(
      isOn
        ? [...new Set([...selectedIds, ...ids])]
        : selectedIds.filter((id) => !ids.includes(id)),
    );
  }

  return (
    <form
      className="mx-auto max-w-lg space-y-8 px-5 pt-3 pb-40 lg:grid lg:max-w-7xl lg:grid-cols-[25rem_minmax(0,1fr)] lg:items-start lg:gap-x-12 lg:space-y-0 lg:px-12 lg:pt-6 lg:pb-32"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const slug = newSlug();
          await createGame({
            slug,
            packs: selected.map((pack) => pack.id),
            hostName: name,
            token: session.token,
            targetScore,
            houseRules,
          });
          saveName(name);
          await navigate({ to: "/game/$slug", params: { slug } });
        });
      }}
    >
      {/* Stays beside the long list of packs, and scrolls if it doesn't fit. */}
      <div className="space-y-8 lg:sticky lg:top-6 lg:-mx-4 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto lg:px-4 lg:pb-2">
        <div>
          <BackLink />
          <h1 className="mt-1 text-4xl font-bold">New game</h1>
        </div>

        <label className="block space-y-2">
          <span className="block font-bold">Your name</span>
          <input
            className="input w-full"
            value={name}
            maxLength={30}
            autoComplete="nickname"
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <fieldset>
          <legend className="mb-2 font-bold">Play to</legend>
          <div className="field grid grid-cols-4 p-1">
            {LENGTHS.map(({ score, label }) => (
              <label
                key={label}
                className={cn(
                  "grid cursor-pointer place-items-center rounded-xl text-sm font-bold has-focus-visible:outline-3",
                  targetScore === score && "bg-white text-black",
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

        <fieldset>
          <legend className="mb-2 font-bold">House rules</legend>
          <ul className="divide-y divide-white/15 rounded-2xl bg-surface">
            {HOUSE_RULES.map((rule) => (
              <li key={rule.key}>
                <label className="flex cursor-pointer items-center gap-4 px-4 py-3">
                  <span className="flex-1 leading-snug">
                    <span className="block font-bold">{rule.name}</span>
                    <span className="text-sm text-muted">{rule.detail}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="toggle toggle-lg shrink-0"
                    aria-label={rule.name}
                    aria-checked={houseRules.includes(rule.key)}
                    checked={houseRules.includes(rule.key)}
                    onChange={(event) =>
                      setHouseRules(
                        event.target.checked
                          ? [...houseRules, rule.key]
                          : houseRules.filter((key) => key !== rule.key),
                      )
                    }
                  />
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      </div>

      <div className="space-y-6 lg:pt-3">
        {packs.length === 0 ? (
          <p className="font-bold">
            There are no packs yet. Run <code>npm run convex:seed</code> to add
            the starter pack.
          </p>
        ) : (
          <input
            type="search"
            className="input w-full"
            aria-label="Search packs"
            placeholder={`Search ${packs.length} packs`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        )}
        {packs.length > 0 && groups.length === 0 && (
          <p className="font-bold">No pack matches "{search}".</p>
        )}
        {groups.map((group) => {
          const ids = group.packs.map((pack) => pack.id as string);
          const hasAll = ids.every((id) => selectedIds.includes(id));
          return (
            <fieldset key={group.title}>
              <legend className="sr-only">{group.title}</legend>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-bold tracking-normal">{group.title}</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm -mr-3"
                  onClick={() => toggleAll(ids, !hasAll)}
                >
                  {hasAll ? "Clear" : "Select"} all {ids.length}
                </button>
              </div>
              <ul className="divide-y divide-white/15 rounded-2xl bg-surface xl:grid xl:grid-cols-2">
                {group.packs.map((pack) => (
                  <li key={pack.id}>
                    <label className="flex h-full min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-sm checkbox-primary"
                        checked={selectedIds.includes(pack.id)}
                        onChange={(event) =>
                          toggleAll([pack.id], event.target.checked)
                        }
                      />
                      <span className="flex-1 leading-tight">{pack.name}</span>
                      <span className="text-sm text-muted tabular-nums">
                        {pack.white_card_count + pack.black_card_count}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          );
        })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-black">
        <div className="mx-auto max-w-lg space-y-2 px-5 pt-3 pb-safe lg:max-w-7xl lg:px-12">
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm leading-tight text-muted">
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
