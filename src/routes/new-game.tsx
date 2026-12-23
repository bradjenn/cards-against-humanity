import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { useRef, useState } from "react";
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

const PLACES = [
  {
    videoCall: false,
    label: "In one room",
    detail: "Your phones are your hands. The rest happens out loud.",
  },
  {
    videoCall: true,
    label: "On a video call",
    detail: "Best with up to 8 people, all wearing headphones.",
  },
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
  const [videoCall, setVideoCall] = useState(false);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("Official");
  const packList = useRef<HTMLFieldSetElement>(null);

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
  const tabs = [
    { title: "Official", packs: matches.filter((pack) => pack.official) },
    { title: "Made by fans", packs: matches.filter((pack) => !pack.official) },
  ];
  const shown = hasOfficial
    ? (tabs.find(({ title }) => title === tab)?.packs ?? [])
    : matches;
  const shownIds = shown.map((pack) => pack.id as string);
  const chosenCount = shownIds.filter((id) => selectedIds.includes(id)).length;
  const hasAll = chosenCount === shown.length;
  const white = selected.reduce((sum, pack) => sum + pack.white_card_count, 0);
  const black = selected.reduce((sum, pack) => sum + pack.black_card_count, 0);

  function toggleAll(ids: string[], isOn: boolean) {
    setChosenPacks(
      isOn
        ? [...new Set([...selectedIds, ...ids])]
        : selectedIds.filter((id) => !ids.includes(id)),
    );
  }

  /** A different list starts from its top, not from where the last one was. */
  function showTop() {
    const list = packList.current;
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView();
  }

  return (
    <form
      className="mx-auto max-w-lg space-y-8 px-5 pt-3 pb-40 lg:grid lg:max-w-7xl lg:grid-cols-[25rem_minmax(0,1fr)] lg:items-start lg:gap-x-12 lg:space-y-0 lg:px-12 lg:pt-0 lg:pb-[4.9rem]"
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
            videoCall,
          });
          saveName(name);
          await navigate({ to: "/game/$slug", params: { slug } });
        });
      }}
    >
      {/* Stays beside the packs. The rules stretch to fill it, and it only scrolls in a low window. */}
      <div className="space-y-8 lg:sticky lg:top-0 lg:-mx-4 lg:flex lg:h-[calc(100dvh-4.9rem)] lg:flex-col lg:space-y-[clamp(0.75rem,10dvh-4.125rem,2rem)] lg:overflow-y-auto lg:px-4 lg:pb-4">
        <div className="lg:sticky lg:top-0 lg:z-10 lg:-mx-4 lg:bg-black lg:px-4 lg:pt-4">
          <BackLink />
          <h1 className="mt-1 text-4xl font-bold">New game</h1>
        </div>

        <label className="block space-y-2 lg:flex lg:items-center lg:space-y-0">
          <span className="block font-bold lg:w-24 lg:shrink-0">Your name</span>
          <input
            className="input w-full"
            value={name}
            maxLength={30}
            autoComplete="nickname"
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <fieldset>
          <legend className="mb-2 font-bold lg:float-left lg:mt-1 lg:mb-0 lg:w-24 lg:leading-snug">
            Where is everyone?
          </legend>
          <div className="field grid grid-cols-2 p-1 lg:ml-24">
            {PLACES.map((place) => (
              <label
                key={place.label}
                className={cn(
                  "grid cursor-pointer place-items-center rounded-xl text-sm font-bold has-focus-visible:outline-3",
                  videoCall === place.videoCall && "bg-white text-black",
                )}
              >
                <input
                  type="radio"
                  name="place"
                  className="sr-only"
                  checked={videoCall === place.videoCall}
                  onChange={() => setVideoCall(place.videoCall)}
                />
                {place.label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted lg:mt-1">
            {PLACES.find((place) => place.videoCall === videoCall)?.detail}
          </p>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-bold lg:float-left lg:mb-0 lg:leading-12">
            Play to
          </legend>
          <div className="field grid grid-cols-4 p-1 lg:ml-24">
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

        <fieldset className="lg:flex lg:flex-1 lg:flex-col">
          <legend className="mb-2 font-bold">House rules</legend>
          <ul className="divide-y divide-line rounded-2xl bg-surface lg:flex lg:max-h-120 lg:flex-1 lg:flex-col">
            {HOUSE_RULES.map((rule) => (
              <li key={rule.key} className="lg:flex-1">
                <label className="flex h-full cursor-pointer items-center gap-3 px-4 py-3 lg:py-1">
                  <input
                    type="checkbox"
                    role="switch"
                    className="checkbox checkbox-sm checkbox-primary"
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
                  <span className="flex-1 leading-snug">
                    <span className="block font-bold">{rule.name}</span>
                    <span className="block text-sm leading-snug text-muted">
                      {rule.detail}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      </div>

      <fieldset ref={packList} className="lg:pb-6">
        <legend className="sr-only">Card packs</legend>
        <div className="sticky top-0 z-10 bg-black pt-[max(0.75rem,env(safe-area-inset-top))] lg:pt-6">
          <input
            type="search"
            className="input w-full"
            aria-label="Search packs"
            placeholder={`Search ${packs.length} packs`}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              showTop();
            }}
          />
          {hasOfficial && (
            <div
              role="radiogroup"
              aria-label="Kind of pack"
              className="mt-4 flex gap-1"
            >
              {tabs.map(({ title, packs }) => (
                <label
                  key={title}
                  className={cn(
                    "flex h-11 cursor-pointer items-center gap-2 rounded-t-2xl px-4 font-bold -outline-offset-3 has-focus-visible:outline-3",
                    title === tab
                      ? "bg-surface light:bg-white light:text-black"
                      : "bg-surface/60 text-muted hover:text-white light:border-2 light:border-b-0",
                  )}
                >
                  <input
                    type="radio"
                    name="tab"
                    className="sr-only"
                    checked={title === tab}
                    onChange={() => {
                      setTab(title);
                      showTop();
                    }}
                  />
                  {title}
                  <span className="text-sm font-normal text-muted tabular-nums light:text-current">
                    {packs.length}
                  </span>
                </label>
              ))}
            </div>
          )}
          {/* The top of the sheet the tabs belong to. The list is the rest. */}
          <div
            className={cn(
              "flex min-h-12 items-center justify-between gap-4 bg-surface px-4",
              hasOfficial ? "rounded-tr-2xl" : "mt-4 rounded-t-2xl",
              shown.length > 0
                ? "border-b border-b-line light:border-b"
                : "rounded-b-2xl py-3",
            )}
          >
            {shown.length > 0 ? (
              <>
                <p className="text-sm text-muted">{chosenCount} chosen</p>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm -mr-3"
                  onClick={() => toggleAll(shownIds, !hasAll)}
                >
                  {hasAll ? "Clear" : "Select"} all {shown.length}
                </button>
              </>
            ) : (
              <p className="font-bold">
                {packs.length === 0
                  ? "There are no packs yet. Run npm run convex:seed to add the starter pack."
                  : matches.length > 0
                    ? `Nothing here matches "${search}". Try the other tab.`
                    : `No pack matches "${search}".`}
              </p>
            )}
          </div>
        </div>
        {shown.length > 0 && (
          <ul className="divide-y divide-line rounded-b-2xl bg-surface light:border-t-0 xl:grid xl:grid-cols-2">
            {shown.map((pack) => (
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
        )}
      </fieldset>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-black">
        <div className="mx-auto max-w-lg space-y-2 px-5 pt-3 pb-safe lg:max-w-7xl lg:px-12">
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm leading-tight text-muted">
              {selected.length} {selected.length === 1 ? "pack" : "packs"}:{" "}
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
