import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

export async function getSeat(
  ctx: QueryCtx,
  gameId: Id<"games">,
  token: string | null,
) {
  // Rows without a token (bots, old games) must never match a missing one.
  if (!token) return null;
  return await ctx.db
    .query("gamePlayers")
    .withIndex("by_game_token", (q) =>
      q.eq("gameId", gameId).eq("token", token),
    )
    .unique();
}

export async function requirePlayer(
  ctx: QueryCtx,
  gameId: Id<"games">,
  token: string,
) {
  const player = await getSeat(ctx, gameId, token);
  if (!player || player.removed) {
    throw new ConvexError("You're not in this game");
  }
  return player;
}
