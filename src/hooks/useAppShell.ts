import { useEffect } from "react";

/** Keeps the screen on, since most of a round is waiting for other people. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let isDone = false;

    async function request() {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock?.request("screen");
        if (isDone) await next?.release();
        else lock = next ?? null;
      } catch {
        // Refused in low power mode. The game works the same without it.
      }
    }

    void request();
    // The browser drops the lock whenever the app goes to the background.
    document.addEventListener("visibilitychange", request);
    return () => {
      isDone = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}
