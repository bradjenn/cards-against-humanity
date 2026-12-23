import { Fragment } from "react";
import { cn } from "@/lib/utils";

function textSize(length: number) {
  if (length > 420) return "text-base leading-normal lg:text-xl";
  if (length > 240) return "text-xl leading-normal lg:text-2xl";
  if (length > 130) return "text-2xl leading-[1.35] lg:text-3xl roomy:text-4xl";
  if (length > 70) return "text-3xl leading-[1.3] lg:text-4xl roomy:text-5xl";
  return "text-4xl leading-[1.25] lg:text-5xl roomy:text-6xl";
}

/** The black card. Answers drop into its blanks, or follow it if it has none. */
export function Prompt({
  text,
  answers = [],
  onTakeBack,
}: {
  text: string;
  answers?: string[];
  /** Set while the answers are still yours to change. */
  onTakeBack?: (index: number) => void;
}) {
  const parts = text.split(/_+/);
  const blanks = parts.length - 1;

  function answer(index: number) {
    const words = (
      <span className="rounded-md bg-white box-decoration-clone px-1.5 py-px text-black">
        {answers[index].replace(/\.$/, "")}
      </span>
    );
    if (!onTakeBack) return words;
    return (
      // biome-ignore lint/a11y/useSemanticElements: a button can't wrap mid-line
      <span
        role="button"
        tabIndex={0}
        aria-label={`Take back: ${answers[index]}`}
        className="cursor-pointer"
        onClick={() => onTakeBack(index)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onTakeBack(index);
        }}
      >
        {words}
      </span>
    );
  }

  return (
    <div
      data-testid="black-card"
      className={cn(
        "max-w-5xl font-bold whitespace-pre-line",
        // Answers that follow the text each start a new line, so count for more.
        textSize(
          text.length +
            answers.join("").length +
            Math.max(answers.length - blanks, 0) * 25,
        ),
      )}
    >
      <p>
        {parts.map((part, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
          <Fragment key={index}>
            {part}
            {index < blanks &&
              (answers[index] ? (
                answer(index)
              ) : (
                <span className="inline-block w-24 border-b-3 border-white">
                  <span className="sr-only">blank</span>
                </span>
              ))}
          </Fragment>
        ))}
      </p>
      {answers.slice(blanks).map((_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed order
        <p key={index} className="mt-3">
          {answer(blanks + index)}
        </p>
      ))}
    </div>
  );
}
