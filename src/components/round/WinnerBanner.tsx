import confetti from "canvas-confetti";
import { useEffect, useState } from "react";
import { buzz } from "@/lib/haptics";

const CELEBRATION_GIFS = [
  "https://media.giphy.com/media/g9582DNuQppxC/giphy.gif", // Chappelle celebration
  "https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif", // Party celebration
  "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif", // Office celebration
  "https://media.giphy.com/media/kyLYXonQYYfwYDIeZl/giphy.gif", // Finger guns celebration
  "https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif", // Leslie Knope celebration
  "https://media.giphy.com/media/3ohzdIuqJoo8QdKlnW/giphy.gif", // The Office yes
  "https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif", // Steve Carell yes
  "https://media.giphy.com/media/Is1O1TWV0LEJi/giphy.gif", // Napoleon Dynamite yes
  "https://media.giphy.com/media/3oz8xAFtqoOUUrsh7W/giphy.gif", // Minion celebration
];

/** Mounted when you win a round. Goes away by itself, or on any click. */
export function WinnerBanner() {
  const [open, setOpen] = useState(true);
  const [gif, setGif] = useState(
    () => CELEBRATION_GIFS[Math.floor(Math.random() * CELEBRATION_GIFS.length)],
  );

  useEffect(() => {
    buzz([40, 60, 40, 60, 120]);
    confetti({
      particleCount: 250,
      spread: 100,
      origin: { y: 0.6 },
      zIndex: 260,
      colors: ["#ffffff", "#d4d4d4", "#737373"],
      disableForReducedMotion: true,
    });
    const timer = window.setTimeout(() => setOpen(false), 4500);
    return () => window.clearTimeout(timer);
  }, []);

  if (!open) return null;

  return (
    <button
      type="button"
      aria-label="You won this round. Close"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[250] grid cursor-pointer place-items-center bg-black/80 p-4"
    >
      <span className="block w-full max-w-sm -rotate-2 space-y-4 rounded-2xl bg-white p-6 text-left text-black">
        <span className="block text-4xl leading-none font-bold">
          You won this round
        </span>
        {gif && (
          <img
            src={gif}
            alt=""
            className="h-48 w-full rounded-lg bg-black object-cover"
            onError={() => setGif("")}
          />
        )}
      </span>
    </button>
  );
}
