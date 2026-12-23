import { whiteCardClass } from "@/components/cards";
import { cn } from "@/lib/utils";
import type { Submission } from "@/types/db";

export function Submissions({
  submissions,
  pick,
  selectedId,
  onSelect,
}: {
  submissions: Submission[];
  pick: number;
  selectedId: string | null;
  /** Set only while this player may choose the winner. */
  onSelect?: (id: Submission["id"]) => void;
}) {
  return (
    <ul
      aria-label="Answers"
      className={cn(
        "grid gap-x-3 gap-y-6",
        pick > 1
          ? "sm:grid-cols-2"
          : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4",
      )}
    >
      {submissions.map((submission) => {
        const cards = (
          <div
            className={cn(
              "grid h-full gap-2",
              pick === 2 && "grid-cols-2",
              pick === 3 && "grid-cols-3",
            )}
          >
            {Array.from({ length: pick }, (_, index) => (
              <FlipCard
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed slots
                key={index}
                text={submission.cards?.[index]?.text ?? null}
              />
            ))}
          </div>
        );

        return (
          <li key={submission.id} className="flex flex-col gap-2">
            {onSelect ? (
              <button
                type="button"
                aria-pressed={selectedId === submission.id}
                onClick={() => onSelect(submission.id)}
                className={cn(
                  "flex-1 cursor-pointer rounded-2xl text-left outline-offset-3 transition-transform duration-150 hover:-translate-y-1 active:scale-95 motion-reduce:transform-none",
                  selectedId === submission.id &&
                    "-translate-y-1 -rotate-1 ring-5 ring-black",
                )}
              >
                {cards}
              </button>
            ) : (
              <div className="relative flex-1">
                {cards}
                {submission.is_winner && (
                  <span className="absolute -right-1 -bottom-2 z-10 -rotate-6 rounded-full bg-sticker px-4 py-1.5 text-lg font-black text-white">
                    Winner
                  </span>
                )}
              </div>
            )}
            {(submission.author || submission.is_mine) && (
              <p className="px-1 text-sm font-bold">
                {submission.is_mine ? "Yours" : submission.author}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FlipCard({ text }: { text: string | null }) {
  return (
    <div className="flip-card" data-revealed={text !== null}>
      <div className="flip-face grid min-h-36 place-items-center rounded-2xl border-6 border-white bg-black p-3 text-center text-sm leading-tight font-black text-white sm:min-h-44">
        <span className={cn(text !== null && "invisible")}>
          Cards Against Humanity
        </span>
      </div>
      <div
        className={cn(whiteCardClass(text ?? ""), "flip-face flip-front")}
        data-testid="answer"
      >
        {text}
      </div>
    </div>
  );
}
