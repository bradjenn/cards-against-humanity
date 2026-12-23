import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ConvexProvider } from "convex/react";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConnectionNotice } from "@/components/ConnectionNotice";
import { convex } from "@/lib/convex";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultViewTransition: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <ConvexProvider client={convex}>
        <RouterProvider router={router} />
        <ConnectionNotice />
      </ConvexProvider>
    </MotionConfig>
  </StrictMode>,
);
