import { useConvexConnectionState } from "convex/react";
import { useEffect, useState } from "react";

const GRACE_MS = 2500;

export function ConnectionNotice() {
  const { isWebSocketConnected } = useConvexConnectionState();
  const [isLost, setIsLost] = useState(false);

  useEffect(() => {
    if (isWebSocketConnected) {
      setIsLost(false);
      return;
    }
    // Waking a phone drops the connection for a moment; don't mention that.
    const timer = window.setTimeout(() => setIsLost(true), GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [isWebSocketConnected]);

  if (!isLost) return null;
  return (
    <p
      role="alert"
      className="fixed inset-x-0 top-0 z-[300] bg-white px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-center font-bold text-black"
    >
      No connection. Trying again…
    </p>
  );
}
