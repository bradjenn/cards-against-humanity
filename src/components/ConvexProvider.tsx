import { ConvexProvider as BaseConvexProvider } from "convex/react";
import { useEffect, useState } from "react";
import { ConnectionNotice } from "@/components/ConnectionNotice";
import { convex } from "@/lib/convex";

export function ConvexProvider({ children }: { children: React.ReactNode }) {
  // Reading the connection state opens it, which the server shouldn't do.
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  return (
    <BaseConvexProvider client={convex}>
      {children}
      {isMounted && <ConnectionNotice />}
    </BaseConvexProvider>
  );
}
