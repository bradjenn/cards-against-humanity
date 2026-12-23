import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const getMode = () => document.documentElement.dataset.mode;

/** Switches between dark and light. index.html applies it, and picks the first
    one from the device. */
export function ModeButton({ className }: { className?: string }) {
  const [mode, setMode] = useState(getMode);
  const isLight = mode === "light";

  return (
    <button
      type="button"
      className={cn("btn", className)}
      onClick={() => {
        window.localStorage.setItem("cah_mode", isLight ? "dark" : "light");
        window.dispatchEvent(new Event("cah-mode"));
        setMode(getMode());
      }}
    >
      {isLight ? <Moon size={18} /> : <Sun size={18} />}
      {isLight ? "Dark mode" : "Light mode"}
    </button>
  );
}
