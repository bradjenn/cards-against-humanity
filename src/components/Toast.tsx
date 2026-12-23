import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { buzz } from "@/lib/haptics";

/** Drops in from the top for news the whole table gets. Swipe it away. */
export function Toast({ news }: { news: { id: string; text: string } | null }) {
  const seen = useRef(news?.id);
  const [shown, setShown] = useState<typeof news>(null);

  useEffect(() => {
    if (!news || news.id === seen.current) return;
    seen.current = news.id;
    setShown(news);
    buzz([20, 40, 20]);
  }, [news]);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(null), 6000);
    return () => window.clearTimeout(timer);
  }, [shown]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <AnimatePresence>
        {shown && (
          <motion.p
            key={shown.id}
            className="pointer-events-auto w-full max-w-md cursor-grab touch-none rounded-2xl bg-white p-4 font-bold text-black"
            initial={{ y: -160 }}
            animate={{ y: 0 }}
            exit={{ y: -160 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 1, bottom: 0.1 }}
            onDragEnd={(_, { offset, velocity }) => {
              if (offset.y < -30 || velocity.y < -300) setShown(null);
            }}
          >
            {shown.text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
