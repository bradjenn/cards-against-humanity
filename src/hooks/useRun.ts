import { ConvexError } from "convex/values";
import { useCallback, useState } from "react";

/** Runs a mutation while tracking its pending state and readable error. */
export function useRun() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (task: () => Promise<unknown>) => {
    setPending(true);
    setError(null);
    try {
      await task();
      return true;
    } catch (err) {
      console.error(err);
      setError(
        err instanceof ConvexError
          ? String(err.data)
          : "That didn't work. Check your connection and try again.",
      );
      return false;
    } finally {
      setPending(false);
    }
  }, []);

  return { run, pending, error };
}
