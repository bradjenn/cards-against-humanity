import { whiteCardClass } from "@/components/cards";
import { buzz } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { RoundPage } from "@/types/db";

type Card = NonNullable<RoundPage["me"]>["hand"][number];

export function Hand({
  cards,
  selectedIds,
  pick,
  onChange,
}: {
  cards: Card[];
  selectedIds: Card["id"][];
  pick: number;
  onChange: (ids: Card["id"][]) => void;
}) {
  function toggle(id: Card["id"]) {
    buzz();
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((selected) => selected !== id));
    } else {
      // With every blank filled, a new card replaces the last one.
      onChange([...selectedIds.slice(0, pick - 1), id]);
    }
  }

  return (
    <ul
      aria-label="Your hand"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
    >
      {cards.map((card, index) => {
        const position = selectedIds.indexOf(card.id);
        const isSelected = position >= 0;
        return (
          <li
            key={card.id}
            className="dealt"
            style={{ animationDelay: `${index * 35}ms` }}
          >
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => toggle(card.id)}
              className={cn(
                whiteCardClass(card.text),
                "relative flex h-full min-h-32 w-full cursor-pointer items-start sm:min-h-44",
                "outline-offset-3 transition-transform duration-150 hover:-translate-y-1 active:scale-95 motion-reduce:transform-none",
                isSelected && "-translate-y-1 -rotate-2 ring-5 ring-black",
              )}
            >
              {card.text}
              {isSelected && pick > 1 && (
                <span className="absolute right-3 bottom-3 grid size-7 place-items-center rounded-full bg-black text-sm text-white">
                  {position + 1}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
