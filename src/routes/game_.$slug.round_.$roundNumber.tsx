import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Fan, type FanCard } from "@/components/Fan";
import { ErrorNote, Loading, NotFound } from "@/components/Notice";
import { Prompt } from "@/components/Prompt";
import { GameMenu } from "@/components/round/GameMenu";
import { HandSheet } from "@/components/round/HandSheet";
import { PlayerStrip } from "@/components/round/PlayerStrip";
import { WinnerBanner } from "@/components/round/WinnerBanner";
import { Toast } from "@/components/Toast";
import { useWakeLock } from "@/hooks/useAppShell";
import { usePresence } from "@/hooks/usePresence";
import { useRun } from "@/hooks/useRun";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import { isTouch } from "@/lib/utils";
import type { HandCard, RoundPage as RoundPageData } from "@/types/db";

export const Route = createFileRoute("/game_/$slug/round_/$roundNumber")({
  component: RoundPage,
});

function RoundPage() {
  const { slug, roundNumber } = Route.useParams();
  const { token } = useSession();
  const loaded = useQuery(api.game.getRoundPage, {
    slug,
    roundNumber: Number(roundNumber) || 0,
    token,
  });

  // Leave the last round on the table until the next one has arrived.
  const [previous, setPrevious] = useState(loaded);
  if (loaded !== undefined && loaded !== previous) setPrevious(loaded);
  const page = loaded === undefined ? previous : loaded;

  if (page === undefined) return <Loading>Dealing…</Loading>;
  if (page === null) return <NotFound>There's no round here</NotFound>;
  // The lobby page has the join form, and sends players back here.
  if (!page.me) return <Navigate to="/game/$slug" params={{ slug }} replace />;

  return (
    <>
      <Toast news={page.announcement} />
      <Round key={page.round.id} page={page} token={token} />
    </>
  );
}

function listNames(names: string[]) {
  return names.length > 2 ? `${names.length} players` : names.join(" and ");
}

type Action = {
  label: string;
  task: () => Promise<unknown>;
};

function Round({ page, token }: { page: RoundPageData; token: string }) {
  const { game, round, blackCard, players, submissions, me } = page;
  const navigate = Route.useNavigate();
  const { isOnline, canHost } = usePresence(game, token, me?.id ?? null);
  const submitCards = useMutation(api.game.submitCards);
  const revealNext = useMutation(api.game.revealNextSubmission);
  const pickWinner = useMutation(api.game.pickWinner);
  const voteForAnswer = useMutation(api.game.voteForAnswer);
  const advanceRound = useMutation(api.game.advanceRound);
  const { run, pending, error } = useRun();
  const [menuIsOpen, setMenuIsOpen] = useState(false);
  const [handIsOpen, setHandIsOpen] = useState(false);
  useWakeLock();

  const [placedIds, setPlacedIds] = useState<HandCard["id"][]>([]);
  const [isGambling, setIsGambling] = useState(false);
  const [raisedKey, setRaisedKey] = useState<string>();

  const isCurrent = game.round_number === round.round_number;
  // Opened from a link to the past, not just about to follow the table on.
  const [isLookingBack] = useState(!isCurrent);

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

  const seat = { roundId: round.id, token };
  const { phase } = round;
  const isCzar = !!me && me.id === round.judge_id;
  const isVote = !round.judge_id;
  const isWaiting = isCurrent && phase === "WAITING_FOR_SUBMISSIONS";
  const hasPlayed = submissions.some((submission) => submission.is_mine);
  const isChoosing = isWaiting && !isCzar && !hasPlayed;
  const showsHand = isWaiting && !isCzar;

  // --- Your hand
  const hand = me?.hand ?? [];
  // Swapping a card you'd placed takes it off the table too.
  const placed = placedIds.flatMap(
    (id) => hand.find((card) => card.id === id) ?? [],
  );
  const held = hand.filter((card) => !placed.includes(card));
  const wanted = isGambling ? 2 : blackCard.pick;
  const canGamble = blackCard.pick === 1 && (me?.score ?? 0) > 0;
  const canSwap =
    game.house_rules.includes("neverHaveIEver") ||
    game.house_rules.includes("rebooting");

  function takeBack(index: number) {
    setPlacedIds(placed.filter((_, i) => i !== index).map((card) => card.id));
    if (index === 1) setIsGambling(false);
  }

  // --- The answers on the table
  const faceUp = submissions.filter((submission) => submission.cards).length;
  const nextDown = submissions.findIndex((submission) => !submission.cards);
  const winnerIndex = submissions.findIndex((entry) => entry.is_winner);
  const answers: FanCard[] = isWaiting
    ? // Only how many have landed. The server doesn't say more than that yet.
      page.submittedPlayerIds.map((_, index) => ({
        key: `answer-${index}`,
        texts: [],
        label: "Face-down answer",
      }))
    : submissions.map((submission, index) => ({
        key: `answer-${index}`,
        texts: submission.cards?.map((card) => card.text) ?? [],
        label: submission.cards
          ? submission.cards.map((card) => card.text).join(" / ")
          : "Face-down answer",
        badge: submission.is_winner
          ? "Winner"
          : submission.is_mine
            ? "Yours"
            : undefined,
      }));
  const raisedAnswer = submissions[Number(raisedKey?.split("-")[1])];
  const focusKey =
    phase === "ROUND_COMPLETE"
      ? `answer-${winnerIndex}`
      : isWaiting
        ? `answer-${answers.length - 1}`
        : // Whoever turns cards needs the next one; everyone else, the latest.
          (isCzar || isVote) && nextDown >= 0
          ? `answer-${nextDown}`
          : `answer-${Math.max(faceUp - 1, 0)}`;

  const canReveal =
    isCurrent && phase === "REVEALING_SUBMISSIONS" && (isCzar || isVote);
  const isDeciding =
    isCurrent &&
    phase === "PICKING_WINNER" &&
    (isCzar ||
      (isVote && hasPlayed && !!me && !page.votedPlayerIds.includes(me.id)));

  const reveal = () => run(() => revealNext({ ...seat, revealed: faceUp }));
  const decide = () => {
    if (!raisedAnswer) return;
    const args = { ...seat, submissionId: raisedAnswer.id };
    return run(() => (isCzar ? pickWinner(args) : voteForAnswer(args)));
  };

  // --- What to say, and the one thing to press
  let message = "";
  let action: Action | null = null;
  const isSwiping = isTouch();
  if (isLookingBack) {
    message = `An old round. The game is on round ${game.round_number}.`;
  } else if (isChoosing) {
    const left = wanted - placed.length;
    message =
      left === 0
        ? `${isSwiping ? "Tap" : "Click"} an answer to take it back`
        : wanted > 1
          ? `${isSwiping ? "Swipe up" : "Click"} ${left} more ${left === 1 ? "card" : "cards"}`
          : `${isSwiping ? "Swipe up" : "Click"} a card to play it`;
    if (left === 0) {
      action = {
        label: isGambling ? "Gamble both" : isVote ? "Play" : "Hand it over",
        task: () =>
          submitCards({
            ...seat,
            cardIds: placed.map((card) => card.id),
            gamble: isGambling,
          }),
      };
    }
  } else if (isWaiting) {
    const slow = players.filter(
      (player) =>
        !player.is_rando &&
        player.id !== round.judge_id &&
        !page.submittedPlayerIds.includes(player.id),
    );
    message = `Waiting for ${listNames(slow.map((player) => player.name))}`;
  } else if (phase === "REVEALING_SUBMISSIONS") {
    message = canReveal
      ? `${isSwiping ? "Swipe up" : "Click"} to turn it over`
      : `${round.judge_name} is reading them out`;
    if (canReveal) {
      action = {
        label: "Turn over",
        task: () => revealNext({ ...seat, revealed: faceUp }),
      };
    }
  } else if (phase === "PICKING_WINNER") {
    if (isDeciding) {
      const isOwn = !isCzar && raisedAnswer?.is_mine;
      message = isOwn
        ? "You can't vote for yourself"
        : isCzar
          ? `${isSwiping ? "Swipe up" : "Choose"} the funniest`
          : `${isSwiping ? "Swipe up" : "Choose"} your favorite`;
      if (raisedAnswer && !isOwn) {
        action = {
          label: isCzar ? "Pick this one" : "Vote for this",
          task: async () => {
            const args = { ...seat, submissionId: raisedAnswer.id };
            await (isCzar ? pickWinner(args) : voteForAnswer(args));
          },
        };
      }
    } else if (isVote) {
      const slow = players.filter(
        (player) =>
          !player.is_rando &&
          page.submittedPlayerIds.includes(player.id) &&
          !page.votedPlayerIds.includes(player.id),
      );
      message = `Waiting for ${listNames(slow.map((p) => p.name))} to vote`;
    } else {
      message = `${round.judge_name} is choosing`;
    }
  } else {
    const winner = submissions[winnerIndex];
    message = winner?.is_mine
      ? "You win the round"
      : `${winner?.author} wins the round`;
    if (winner?.votes) {
      message += ` with ${winner.votes} ${winner.votes === 1 ? "vote" : "votes"}`;
    }
    const isAtTarget =
      !!game.target_score &&
      players.some((player) => player.score >= (game.target_score ?? 0));
    const isHaikuNext =
      game.finale === "next" || (game.finale === "ready" && isAtTarget);
    if (isCzar || canHost) {
      action = {
        label: isHaikuNext
          ? "The last round"
          : game.finale === "playing" || isAtTarget
            ? "Final scores"
            : "Next round",
        task: () => advanceRound(seat),
      };
    }
  }

  const reading = isWaiting
    ? placed.map((card) => card.text)
    : (raisedAnswer?.cards?.map((card) => card.text) ?? []);

  return (
    <div className="mx-auto flex h-[calc(100dvh-env(safe-area-inset-top)-var(--call-height,0px))] max-w-3xl flex-col overflow-hidden lg:grid lg:max-w-none lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_auto_auto]">
      {isCurrent &&
        submissions.some((entry) => entry.is_mine && entry.is_winner) && (
          <WinnerBanner />
        )}
      <PlayerStrip
        page={page}
        isOnline={isOnline}
        onOpenMenu={() => setMenuIsOpen(true)}
      />

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pt-5 lg:px-12 lg:pt-10">
        <Prompt
          text={blackCard.text}
          answers={reading}
          onTakeBack={isChoosing ? takeBack : undefined}
        />
        {page.thoughts.length > 0 && (
          <div className="mt-5 space-y-1 border-l-2 border-white pl-3">
            <p className="font-bold">{round.judge_name}</p>
            {page.thoughts.map((thought) => (
              <p key={thought.id}>{thought.text}</p>
            ))}
          </div>
        )}
        <div className="mt-auto flex items-end justify-between gap-4 pt-5 pb-3 text-sm lg:text-base">
          <p className="text-muted">
            {game.finale === "playing" && isCurrent && "Last round. "}
            {isVote
              ? "God is dead. Everyone votes."
              : isCzar
                ? isWaiting
                  ? "You're the Card Czar. Read this out loud."
                  : "You're the Card Czar."
                : `${round.judge_name} is the Card Czar.`}
          </p>
          {blackCard.pick > 1 && (
            <p className="flex shrink-0 items-center gap-1.5 font-bold">
              PICK
              <span className="grid size-6 place-items-center rounded-full bg-white text-black">
                {blackCard.pick}
              </span>
            </p>
          )}
        </div>
      </main>

      <div className="relative z-10 shrink-0 space-y-2 px-5 lg:px-12">
        <ErrorNote>{error}</ErrorNote>
        <div className="flex min-h-13 items-center gap-2">
          <output className="flex-1 leading-tight font-bold lg:text-xl">
            {message}
          </output>
          {showsHand && canSwap && (
            <button
              type="button"
              className="btn btn-secondary btn-square"
              aria-label="Change your hand"
              onClick={() => setHandIsOpen(true)}
            >
              <RefreshCw size={18} />
            </button>
          )}
          {isChoosing && canGamble && placed.length === 1 && !isGambling && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsGambling(true)}
            >
              Gamble a point
            </button>
          )}
          {isGambling && isChoosing && placed.length < 2 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsGambling(false)}
            >
              Don't gamble
            </button>
          )}
          {action && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending}
              onClick={() => action && run(action.task)}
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
              className="btn btn-primary"
            >
              Current round
            </Link>
          )}
        </div>
      </div>

      <div className="relative z-20 shrink-0 pb-[env(safe-area-inset-bottom)]">
        {showsHand ? (
          <Fan
            key="hand"
            label="Your hand"
            cards={held.map((card) => ({
              key: card.id,
              texts: [card.text],
              label: card.text,
            }))}
            onFocus={setRaisedKey}
            flies
            onThrow={
              isChoosing
                ? (key) =>
                    // With every blank filled, a new card replaces the last.
                    setPlacedIds([
                      ...placed.slice(0, wanted - 1).map((card) => card.id),
                      key as HandCard["id"],
                    ])
                : undefined
            }
          />
        ) : (
          <Fan
            key="answers"
            label="Answers"
            cards={answers}
            focusKey={focusKey}
            onFocus={setRaisedKey}
            tapThrows={canReveal}
            onThrow={
              canReveal
                ? reveal
                : isDeciding && (isCzar || !raisedAnswer?.is_mine)
                  ? decide
                  : undefined
            }
          />
        )}
      </div>

      <GameMenu
        open={menuIsOpen}
        onClose={() => setMenuIsOpen(false)}
        page={page}
        token={token}
        canHost={canHost}
        isOnline={isOnline}
      />
      <HandSheet
        open={handIsOpen}
        onClose={() => setHandIsOpen(false)}
        page={page}
        token={token}
        raised={held.find((card) => card.id === raisedKey)}
        hand={held}
      />
      <p className="sr-only" aria-live="polite">
        {players.length} players, {page.submittedPlayerIds.length} have played
      </p>
    </div>
  );
}
