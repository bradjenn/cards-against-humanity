import { useMutation } from "convex/react";
import { useState } from "react";
import { ErrorNote } from "@/components/Notice";
import { Sheet } from "@/components/Sheet";
import { useRun } from "@/hooks/useRun";
import { api } from "@/lib/convexApi";
import type { HandCard, RoundPage } from "@/types/db";

/** Never Have I Ever and Rebooting the Universe: ways to change your hand. */
export function HandSheet({
  open,
  onClose,
  page: { game, me },
  token,
  raised,
  hand,
}: {
  open: boolean;
  onClose: () => void;
  page: RoundPage;
  token: string;
  /** The card you were looking at when you opened this. */
  raised: HandCard | undefined;
  hand: HandCard[];
}) {
  const swapCards = useMutation(api.game.swapCards);
  const { run, pending, error } = useRun();
  const [chosen, setChosen] = useState<HandCard["id"][]>([]);
  const [unknownId, setUnknownId] = useState<string>();
  const unknown = hand.find((card) => card.id === unknownId) ?? raised;
  const trading = chosen.filter((id) => hand.some((card) => card.id === id));
  const canTrade = (me?.score ?? 0) > 0;

  function close() {
    setChosen([]);
    setUnknownId(undefined);
    onClose();
  }

  async function swap(
    rule: "neverHaveIEver" | "rebooting",
    cardIds: HandCard["id"][],
  ) {
    const swapped = await run(() =>
      swapCards({ gameId: game.id, token, rule, cardIds }),
    );
    if (swapped) close();
  }

  return (
    <Sheet open={open} onClose={close} title="Change your hand">
      {unknown && game.house_rules.includes("neverHaveIEver") && (
        <section className="space-y-3">
          <p>
            Don't get "{unknown.text}"? You can swap it, but everyone will be
            told what you don't know.
          </p>
          <select
            className="select w-full"
            aria-label="The card you don't get"
            value={unknown.id}
            onChange={(event) => setUnknownId(event.target.value)}
          >
            {hand.map((card) => (
              <option key={card.id} value={card.id}>
                {card.text.length > 34
                  ? `${card.text.slice(0, 32)}…`
                  : card.text}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={pending}
            onClick={() => swap("neverHaveIEver", [unknown.id])}
          >
            Confess and swap it
          </button>
        </section>
      )}

      {game.house_rules.includes("rebooting") && (
        <section className="space-y-3">
          <h3 className="text-lg font-bold">Reboot the universe</h3>
          <p>
            {canTrade
              ? "Trade a point for new cards. Choose the ones to throw away."
              : "Trade a point for new cards, once you've won a point."}
          </p>
          {canTrade && (
            <>
              <ul className="divide-y divide-white/15 rounded-2xl bg-base-200">
                {hand.map((card) => (
                  <li key={card.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-sm"
                        checked={trading.includes(card.id)}
                        onChange={() =>
                          setChosen(
                            trading.includes(card.id)
                              ? trading.filter((id) => id !== card.id)
                              : [...trading, card.id],
                          )
                        }
                      />
                      <span className="leading-tight">{card.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={pending || trading.length === 0}
                onClick={() => swap("rebooting", trading)}
              >
                Trade a point for {trading.length || "new"}{" "}
                {trading.length === 1 ? "card" : "cards"}
              </button>
            </>
          )}
        </section>
      )}
      <ErrorNote>{error}</ErrorNote>
    </Sheet>
  );
}
