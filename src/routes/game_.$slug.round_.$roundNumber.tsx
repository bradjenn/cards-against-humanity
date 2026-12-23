import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { BlackCard } from "@/components/cards";
import { ErrorNote, Loading, NotFound } from "@/components/Notice";
import { GameMenu } from "@/components/round/GameMenu";
import { Hand } from "@/components/round/Hand";
import { Scoreboard } from "@/components/round/Scoreboard";
import { Submissions } from "@/components/round/Submissions";
import { WinnerBanner } from "@/components/round/WinnerBanner";
import { useJudgeTheme, useWakeLock } from "@/hooks/useAppShell";
import { usePresence } from "@/hooks/usePresence";
import { useRun } from "@/hooks/useRun";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import { cn } from "@/lib/utils";
import type { RoundPage as RoundPageData, Submission } from "@/types/db";

export const Route = createFileRoute("/game_/$slug/round_/$roundNumber")({
  component: RoundPage,
});

function RoundPage() {
  const { slug, roundNumber } = Route.useParams();
  const session = useSession();
  const loaded = useQuery(
    api.game.getRoundPage,
    session
      ? {
          slug,
          roundNumber: Number(roundNumber) || 0,
          token: session.token,
        }
      : "skip",
  );

  // Leave the last round on the table until the next one has arrived.
  const [previous, setPrevious] = useState(loaded);
  if (loaded !== undefined && loaded !== previous) setPrevious(loaded);
  const page = loaded === undefined ? previous : loaded;

  if (!session || page === undefined) return <Loading>Dealing…</Loading>;
  if (page === null) return <NotFound>There's no round here</NotFound>;
  // The lobby page has the join form, and sends players back here.
  if (!page.me) return <Navigate to="/game/$slug" params={{ slug }} replace />;

  return <Round key={page.round.id} page={page} token={session.token} />;
}

function Round({ page, token }: { page: RoundPageData; token: string }) {
  const { game, round, blackCard, players, submissions, me } = page;
  const navigate = Route.useNavigate();
  const { isOnline, canHost } = usePresence(game, token, me?.id ?? null);
  const menu = useRef<HTMLDialogElement>(null);

  const isCurrent = game.round_number === round.round_number;
  // Opened from a link to the past, not just about to follow the table on.
  const [isLookingBack] = useState(!isCurrent);
  const isJudge = me?.id === round.judge_id;
  useJudgeTheme(isJudge);
  useWakeLock();
  const isOver = round.phase === "ROUND_COMPLETE";
  const hasPlayed = submissions.some((submission) => submission.is_mine);
  const isChoosing =
    isCurrent &&
    round.phase === "WAITING_FOR_SUBMISSIONS" &&
    !isJudge &&
    !hasPlayed;
  const isPicking = isCurrent && isJudge && round.phase === "PICKING_WINNER";

  const [selectedCards, setSelectedCards] = useState<
    (typeof page.blackCard.id)[]
  >([]);
  const [favouriteId, setFavouriteId] = useState<Submission["id"] | null>(null);

  // Follow the table to the next round, but let people look back at old ones.
  const seenRound = useRef(game.round_number);
  useEffect(() => {
    if (game.round_number > seenRound.current) {
      navigate({
        to: "/game/$slug/round/$roundNumber",
        params: { slug: game.slug, roundNumber: String(game.round_number) },
        replace: true,
      });
    }
    seenRound.current = game.round_number;
  }, [game.round_number, game.slug, navigate]);

  if (game.status === "FINISHED" && isCurrent) {
    return (
      <Navigate
        to="/game/$slug/game-over"
        params={{ slug: game.slug }}
        replace
      />
    );
  }

  // What the black card reads right now: your pick, or the answer in play.
  const inPlay = isOver
    ? submissions.find((submission) => submission.is_winner)
    : isPicking
      ? submissions.find((submission) => submission.id === favouriteId)
      : round.phase === "REVEALING_SUBMISSIONS"
        ? submissions.filter((submission) => submission.cards).at(-1)
        : undefined;
  const answers = isChoosing
    ? selectedCards.map(
        (id) => me?.hand.find((card) => card.id === id)?.text ?? "",
      )
    : (inPlay?.cards?.map((card) => card.text) ?? []);

  return (
    <div
      className={cn(
        "min-h-dvh pb-32 transition-colors",
        isJudge ? "bg-judge" : "bg-table",
      )}
    >
      {isCurrent &&
        submissions.some((entry) => entry.is_mine && entry.is_winner) && (
          <WinnerBanner />
        )}
      <Scoreboard
        page={page}
        isOnline={isOnline}
        onOpenMenu={() => menu.current?.showModal()}
      />

      <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 lg:grid-cols-[20rem_1fr] lg:gap-10">
        <div className="sticky top-2 z-20 space-y-4 lg:top-6">
          <BlackCard
            text={blackCard.text}
            answers={answers}
            className="max-h-[38dvh] overflow-y-auto lg:max-h-none lg:min-h-96 lg:p-7 lg:text-2xl lg:leading-tight"
          />
          {page.thoughts.length > 0 && (
            <div className="space-y-1 rounded-2xl border-2 border-black p-4">
              <p className="font-black">{round.judge_name}</p>
              {page.thoughts.map((thought) => (
                <p key={thought.id}>{thought.text}</p>
              ))}
            </div>
          )}
        </div>

        {isChoosing ? (
          <Hand
            cards={me?.hand ?? []}
            selectedIds={selectedCards}
            pick={blackCard.pick}
            onChange={setSelectedCards}
          />
        ) : submissions.length > 0 ? (
          <Submissions
            submissions={submissions}
            pick={blackCard.pick}
            selectedId={favouriteId}
            onSelect={isPicking ? setFavouriteId : undefined}
          />
        ) : (
          <p className="max-w-md text-3xl leading-tight font-black">
            {!isLookingBack
              ? "You're the judge. Read the black card out loud while they pick."
              : "Nobody played a card this round."}
          </p>
        )}
      </main>

      <ActionBar
        page={page}
        token={token}
        canHost={canHost}
        isJudge={isJudge}
        isLookingBack={isLookingBack}
        isChoosing={isChoosing}
        selectedCards={selectedCards}
        favouriteId={favouriteId}
      />
      <GameMenu
        ref={menu}
        page={page}
        token={token}
        canHost={canHost}
        isOnline={isOnline}
      />
      <p className="sr-only" aria-live="polite">
        {players.length} players, {submissions.length} answers in
      </p>
    </div>
  );
}

function ActionBar({
  page: { game, round, blackCard, players, submittedPlayerIds, submissions },
  token,
  canHost,
  isJudge,
  isLookingBack,
  isChoosing,
  selectedCards,
  favouriteId,
}: {
  page: RoundPageData;
  token: string;
  canHost: boolean;
  isJudge: boolean;
  isLookingBack: boolean;
  isChoosing: boolean;
  selectedCards: RoundPageData["blackCard"]["id"][];
  favouriteId: Submission["id"] | null;
}) {
  const submitCards = useMutation(api.game.submitCards);
  const revealNext = useMutation(api.game.revealNextSubmission);
  const pickWinner = useMutation(api.game.pickWinner);
  const advanceRound = useMutation(api.game.advanceRound);
  const { run, pending, error } = useRun();

  const seat = { roundId: round.id, token };
  const { pick } = blackCard;
  const hidden = submissions.filter((submission) => !submission.cards).length;

  let message = "";
  let action: { label: string; run?: () => Promise<unknown> } | null = null;

  if (isLookingBack) {
    message = `This is an old round. The game is on round ${game.round_number}.`;
  } else if (isChoosing) {
    message = pick > 1 ? `Pick ${pick} cards, in order` : "Pick a card";
    action = {
      label: pick > 1 ? `Play ${pick} cards` : "Play card",
      run:
        selectedCards.length === pick
          ? () => submitCards({ ...seat, cardIds: selectedCards })
          : undefined,
    };
  } else if (round.phase === "WAITING_FOR_SUBMISSIONS") {
    const slow = players.filter(
      (player) =>
        player.id !== round.judge_id && !submittedPlayerIds.includes(player.id),
    );
    message =
      slow.length > 2
        ? `Waiting for ${slow.length} players`
        : `Waiting for ${slow.map((player) => player.name).join(" and ")}`;
  } else if (round.phase === "REVEALING_SUBMISSIONS") {
    message = isJudge
      ? `${hidden} face down`
      : `${round.judge_name} is turning cards over`;
    if (isJudge) {
      action = { label: "Turn over a card", run: () => revealNext(seat) };
    }
  } else if (round.phase === "PICKING_WINNER") {
    message = isJudge
      ? favouriteId
        ? "Happy with that one?"
        : "Tap an answer to read it in"
      : `${round.judge_name} is choosing`;
    if (isJudge) {
      action = {
        label: "Pick as winner",
        run: favouriteId
          ? () => pickWinner({ ...seat, submissionId: favouriteId })
          : undefined,
      };
    }
  } else {
    const winner = submissions.find((submission) => submission.is_winner);
    const isLast =
      !!game.target_score &&
      players.some((player) => player.score >= (game.target_score ?? 0));
    message = winner?.is_mine
      ? "You win the round"
      : `${winner?.author} wins the round`;
    if (isJudge || canHost) {
      action = {
        label: isLast ? "See final scores" : "Next round",
        run: () => advanceRound(seat),
      };
    } else {
      message += `. ${round.judge_is_bot ? "The host" : round.judge_name} deals next.`;
    }
  }

  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t-2 border-black",
        isJudge ? "bg-judge" : "bg-table",
      )}
    >
      <div className="mx-auto max-w-6xl space-y-2 px-4 pt-3 pb-safe">
        <ErrorNote>{error}</ErrorNote>
        <div className="flex min-h-14 items-center justify-between gap-4">
          <output className="text-lg leading-tight font-bold">{message}</output>
          {action && (
            <button
              type="button"
              className="btn btn-primary btn-lg shrink-0"
              disabled={!action.run || pending}
              onClick={() => action.run && run(action.run)}
            >
              {action.label}
            </button>
          )}
          {isLookingBack && (
            <Link
              to="/game/$slug/round/$roundNumber"
              params={{
                slug: game.slug,
                roundNumber: String(game.round_number),
              }}
              className="btn btn-primary shrink-0"
            >
              Current round
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
