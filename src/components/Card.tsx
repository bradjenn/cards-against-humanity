import { useRef } from "react";
import { cn } from "@/lib/utils";

function textSize(length: number) {
  if (length > 180) return "text-[7cqw] leading-[1.15]";
  if (length > 110) return "text-[8.2cqw] leading-[1.15]";
  if (length > 60) return "text-[9.6cqw] leading-[1.15]";
  return "text-[11.5cqw] leading-[1.12]";
}

const FACE =
  "card-face rounded-xl bg-white text-left font-bold text-black ring-1 ring-black/25";

/** A white card. No texts means it's face down. Several share one card. */
export function Card({ texts, badge }: { texts: string[]; badge?: string }) {
  const isDown = texts.length === 0;
  const startedDown = useRef(isDown);

  // Type is sized inside: cqw on the card itself would measure the screen.
  if (isDown) {
    return (
      <span className={cn(FACE, "block")}>
        <span className="block p-[9cqw] text-[15.5cqw] leading-[1.02] tracking-tight">
          Cards Against Humanity
        </span>
      </span>
    );
  }
  return (
    <span
      key="front"
      data-testid="answer"
      className={cn(
        FACE,
        "flex flex-col",
        startedDown.current && "card-turned",
      )}
    >
      <span
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-[4cqw] overflow-hidden p-[8cqw] pb-0",
          textSize(texts.join(" ").length),
        )}
      >
        {texts.map((text, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed order
            key={index}
            className={cn(
              "block whitespace-pre-line",
              index > 0 && "border-t border-black/30 pt-[4cqw]",
            )}
          >
            {text}
          </span>
        ))}
      </span>
      <span className="flex items-center justify-between gap-2 p-[8cqw] pt-[3cqw] text-[5.2cqw] leading-none">
        Cards Against Humanity
        {badge && (
          <span className="rounded-full bg-black px-[4cqw] py-[2cqw] whitespace-nowrap text-white">
            {badge}
          </span>
        )}
      </span>
    </span>
  );
}
