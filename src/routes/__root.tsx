import { createRootRoute, Outlet } from "@tanstack/react-router";
import { VideoCall } from "@/components/call/VideoCall";
import { NotFound } from "@/components/Notice";

export const Route = createRootRoute({
  // Out here so changing page, round or game never cuts anyone off.
  component: () => (
    <>
      <VideoCall />
      <Outlet />
    </>
  ),
  notFoundComponent: () => <NotFound>There's nothing here</NotFound>,
});
