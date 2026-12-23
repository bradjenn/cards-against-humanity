import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** Switches between dark and light, on every screen. index.html applies it, and
    picks the first one from the device. */
export function ModeButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Switch between light and dark"
      className={cn("btn btn-ghost btn-square shrink-0", className)}
      onClick={() => {
        const isLight = document.documentElement.dataset.mode === "light";
        window.localStorage.setItem("cah_mode", isLight ? "dark" : "light");
        window.dispatchEvent(new Event("cah-mode"));
      }}
    >
      <Sun className="light:hidden" />
      <Moon className="hidden light:block" />
    </button>
  );
}
