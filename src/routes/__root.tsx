import { createRootRoute } from "@tanstack/react-router";
import { NotFound } from "@/components/Notice";

export const Route = createRootRoute({
  notFoundComponent: () => <NotFound>There's nothing here</NotFound>,
});
