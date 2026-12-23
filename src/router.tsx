import { createRouter } from "@tanstack/react-router";
import type { RouterContext } from "./routerContext";
// Import the generated route tree
import { routeTree } from "./routeTree.gen";

// Create a new router instance
export const getRouter = () => {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    defaultViewTransition: true,
    defaultPreloadStaleTime: 0,
    context: {} satisfies RouterContext,
  });

  return router;
};
