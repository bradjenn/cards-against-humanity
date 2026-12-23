import type { FunctionReturnType } from "convex/server";
import type { api } from "@/lib/convexApi";

// Derived from the Convex queries, so the UI can't drift from the backend.
export type Lobby = NonNullable<FunctionReturnType<typeof api.game.getLobby>>;
export type RoundPage = NonNullable<
  FunctionReturnType<typeof api.game.getRoundPage>
>;
export type Game = Lobby["game"];
export type GamePlayer = Lobby["players"][number];
export type Submission = RoundPage["submissions"][number];
export type HandCard = NonNullable<RoundPage["me"]>["hand"][number];
