import { Fragment } from "react";
import { cn } from "@/lib/utils";

function textSize(text: string) {
  if (text.length > 220) return "text-sm leading-snug";
  if (text.length > 110) return "text-base leading-snug";
  return "text-lg leading-tight sm:text-xl sm:leading-tight";
}

/** A black card. Answers drop into its blanks, or follow it if it has none. */
export function BlackCard({
  text,
  answers = [],
  className,
}: {
  text: string;
  answers?: string[];
  className?: string;
}) {
  const parts = text.split(/_+/);
  const hasBlanks = parts.length > 1;

  return (
    <div
      data-testid="black-card"
      className={cn(
        "rounded-2xl bg-black p-5 font-extrabold whitespace-pre-line text-white",
        textSize(text),
        className,
      )}
    >
      <p>
        {parts.map((part, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
          <Fragment key={index}>
            {part}
            {index < parts.length - 1 &&
              (answers[index] ? (
                <Answer>{answers[index].replace(/\.$/, "")}</Answer>
              ) : (
                <span className="inline-block w-20 border-b-3 border-white">
                  <span className="sr-only">blank</span>
                </span>
              ))}
          </Fragment>
        ))}
      </p>
      {!hasBlanks &&
        answers.map((answer) => (
          <p key={answer} className="mt-3">
            <Answer>{answer}</Answer>
          </p>
        ))}
    </div>
  );
}

function Answer({ children }: { children: string }) {
  return (
    <span className="box-decoration-clone rounded-sm bg-white px-1.5 text-black">
      {children}
    </span>
  );
}

export function whiteCardClass(text: string) {
  return cn(
    "rounded-2xl bg-white p-4 text-left font-extrabold whitespace-pre-line text-black",
    text.length > 90 ? "text-sm leading-snug" : "text-base leading-tight",
  );
}
