import {
  AnimatePresence,
  animate,
  type MotionValue,
  motion,
  type PanInfo,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/Card";
import { buzz } from "@/lib/haptics";

export type FanCard = {
  key: string;
  /** Empty when face down. */
  texts: string[];
  label: string;
  badge?: string;
};

const SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;
/** How far a thumb travels to move along by one card. */
const PX_PER_CARD = 44;
const THROW_DISTANCE = 80;
const THROW_SPEED = 450;

/**
 * A hand of cards. Thumb sideways to look through it, and swipe the raised
 * card up to use it. Tapping, arrow keys and Enter do the same.
 */
export function Fan({
  cards,
  label,
  focusKey,
  onFocus,
  onThrow,
  flies = false,
  tapThrows = true,
}: {
  cards: FanCard[];
  label: string;
  /** Raises this card whenever it changes. */
  focusKey?: string;
  onFocus?: (key: string) => void;
  /** Leave out when there's nothing to do with a card right now. */
  onThrow?: (key: string) => void;
  /** The card leaves the hand, instead of settling back into it. */
  flies?: boolean;
  /** Turn off when a throw is too final for a stray tap. */
  tapThrows?: boolean;
}) {
  const root = useRef<HTMLUListElement>(null);
  const last = Math.max(cards.length - 1, 0);
  const [focus, setFocus] = useState(() => {
    const wanted = cards.findIndex((card) => card.key === focusKey);
    return wanted < 0 ? Math.floor(last / 2) : wanted;
  });
  /** Which card is raised, as a fraction while the hand is moving. */
  const progress = useMotionValue(focus);
  const lift = useMotionValue(0);
  const width = useMotionValue(390);
  const pan = useRef({ axis: "x", from: 0, active: false, moved: false });
  const pressed = useRef(-1);
  const isThrowing = useRef(false);
  const [isDealt, setIsDealt] = useState(false);

  useEffect(() => {
    setIsDealt(true);
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(() => width.set(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);

  const wanted = cards.findIndex((card) => card.key === focusKey);
  useEffect(() => {
    if (wanted >= 0) animate(progress, wanted, SPRING);
  }, [wanted, progress]);
  useEffect(() => {
    if (progress.get() > last) animate(progress, last, SPRING);
  }, [last, progress]);

  useMotionValueEvent(progress, "change", (value) => {
    const next = Math.min(Math.max(Math.round(value), 0), last);
    if (next === focus) return;
    setFocus(next);
    if (pan.current.active) buzz(4);
  });

  const raised = Math.min(focus, last);
  const raisedKey = cards[raised]?.key;
  const notify = useRef(onFocus);
  notify.current = onFocus;
  useEffect(() => {
    if (raisedKey) notify.current?.(raisedKey);
  }, [raisedKey]);

  async function throwCard() {
    if (!onThrow || !raisedKey || isThrowing.current) return;
    isThrowing.current = true;
    buzz(15);
    if (flies) {
      await animate(lift, -520, { duration: 0.2, ease: "easeIn" });
    }
    onThrow(raisedKey);
    if (flies) lift.set(0);
    else animate(lift, 0, SPRING);
    isThrowing.current = false;
  }

  function onPanStart(_: PointerEvent, { offset }: PanInfo) {
    progress.stop();
    pan.current = {
      axis: Math.abs(offset.y) > Math.abs(offset.x) ? "y" : "x",
      from: progress.get(),
      active: true,
      moved: true,
    };
  }

  function onPan(_: PointerEvent, { offset }: PanInfo) {
    const { axis, from } = pan.current;
    if (isThrowing.current) return;
    if (axis === "x") {
      const next = from - offset.x / PX_PER_CARD;
      progress.set(Math.min(Math.max(next, -0.4), last + 0.4));
    } else {
      // Resists when there's nothing to throw at, so it still feels alive.
      lift.set(offset.y * (onThrow && offset.y < 0 ? 1 : 0.2));
    }
  }

  function onPanEnd(_: PointerEvent, { offset, velocity }: PanInfo) {
    pan.current.active = false;
    if (isThrowing.current) return;
    if (pan.current.axis === "x") {
      const glide = progress.get() - (velocity.x * 0.12) / PX_PER_CARD;
      animate(progress, Math.min(Math.max(Math.round(glide), 0), last), SPRING);
    } else if (
      onThrow &&
      (offset.y < -THROW_DISTANCE ||
        (offset.y < -20 && velocity.y < -THROW_SPEED))
    ) {
      void throwCard();
    } else {
      animate(lift, 0, SPRING);
    }
  }

  return (
    <motion.ul
      ref={root}
      aria-label={label}
      className="fan relative w-full shrink-0"
      // With nothing to swipe up, let an upward swipe scroll the page.
      style={{ touchAction: onThrow ? "none" : "pan-y" }}
      onPanStart={onPanStart}
      onPan={onPan}
      onPanEnd={onPanEnd}
      onPointerDownCapture={() => {
        pan.current.moved = false;
      }}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        // From the focused card: the raised one lags while the hand moves.
        const buttons = [...event.currentTarget.querySelectorAll("button")];
        const from = buttons.indexOf(event.target as HTMLButtonElement);
        const next = Math.min(Math.max(from + step, 0), last);
        buttons[next]?.focus();
        animate(progress, next, SPRING);
      }}
    >
      <AnimatePresence>
        {cards.map((card, index) => (
          <HeldCard
            key={card.key}
            card={card}
            index={index}
            count={cards.length}
            progress={progress}
            lift={lift}
            width={width}
            isRaised={index === raised}
            isDealt={isDealt}
            onPointerDown={() => {
              pressed.current = raised;
            }}
            onFocus={() => animate(progress, index, SPRING)}
            onClick={(event) => {
              if (pan.current.moved && event.detail > 0) return;
              // A click by keyboard has no pointer press before it.
              const was = event.detail > 0 ? pressed.current : raised;
              if (was !== index) animate(progress, index, SPRING);
              else if (tapThrows) void throwCard();
            }}
          />
        ))}
      </AnimatePresence>
    </motion.ul>
  );
}

function HeldCard({
  card,
  index,
  count,
  progress,
  lift,
  width,
  isRaised,
  isDealt,
  onPointerDown,
  onFocus,
  onClick,
}: {
  card: FanCard;
  index: number;
  count: number;
  progress: MotionValue<number>;
  lift: MotionValue<number>;
  width: MotionValue<number>;
  isRaised: boolean;
  isDealt: boolean;
  onPointerDown: () => void;
  onFocus: () => void;
  onClick: (event: React.MouseEvent) => void;
}) {
  // Its own value, so the hand closes up smoothly when a card leaves.
  const place = useMotionValue(index);
  useEffect(() => {
    const controls = animate(place, index, SPRING);
    return () => controls.stop();
  }, [index, place]);

  const away = useTransform(() => place.get() - progress.get());
  const x = useTransform(() => {
    const total = Math.min(width.get(), 760);
    const near = total * 0.18;
    const far = (total / 2 - near - 48) / Math.max(count - 1, 6);
    return near * Math.tanh(away.get() * 0.9) + far * away.get();
  });
  const y = useTransform(() => {
    const d = Math.abs(away.get());
    const rise = 34 * Math.exp(-((d * 1.7) ** 2));
    return 40 + 4 * d ** 1.35 - rise + (isRaised ? lift.get() : 0);
  });
  const rotate = useTransform(() => 17 * Math.tanh(away.get() * 0.28));
  const scale = useTransform(() => 0.92 + 0.08 * Math.exp(-(away.get() ** 2)));
  const zIndex = useTransform(() => 100 - Math.round(Math.abs(away.get()) * 4));

  return (
    <motion.li
      className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
      style={{ zIndex }}
      // The first hand is dealt from below; later cards land from the table.
      initial={{ y: isDealt ? -260 : 320, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0 } }}
      transition={{ ...SPRING, delay: isDealt ? 0 : index * 0.04 }}
    >
      <motion.button
        type="button"
        aria-label={card.label}
        aria-current={isRaised}
        className="card-size pointer-events-auto origin-bottom cursor-grab rounded-xl active:cursor-grabbing"
        style={{ x, y, rotate, scale }}
        onPointerDown={onPointerDown}
        onFocus={(event) => {
          // Pressing also focuses; only follow the keyboard.
          if (event.currentTarget.matches(":focus-visible")) onFocus();
        }}
        onClick={onClick}
      >
        <Card texts={card.texts} badge={card.badge} />
      </motion.button>
    </motion.li>
  );
}
